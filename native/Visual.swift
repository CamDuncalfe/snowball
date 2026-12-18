import ScreenCaptureKit
import Vision
import AppKit
import CoreImage

final class FrameSampler {
    var previous=[UInt8]()
    var last = -20.0
    let context=CIContext(options:[.cacheIntermediates:false])
    func sample(_ input:CIImage,at:Double,force:Bool=false)->(Data,String)?{
        guard force || at-last>=3 else {return nil}
        let size=input.extent.size
        guard size.width>1,size.height>1 else{return nil}
        let tiny=input.transformed(by:.init(scaleX:32/size.width,y:18/size.height))
        var bytes=[UInt8](repeating:0,count:32*18)
        context.render(tiny,toBitmap:&bytes,rowBytes:32,bounds:CGRect(x:0,y:0,width:32,height:18),format:.L8,colorSpace:CGColorSpaceCreateDeviceGray())
        if !force && !previous.isEmpty {
            let diff=zip(bytes,previous).reduce(0){$0+abs(Int($1.0)-Int($1.1))}
            if diff < bytes.count*8 || at-last<7 {return nil}
        }
        guard let jpg=context.jpegRepresentation(of:input,colorSpace:CGColorSpaceCreateDeviceRGB(),options:[:]) else {return nil}
        previous=bytes;last=at
        let request=VNRecognizeTextRequest();request.recognitionLevel = .accurate
        try? VNImageRequestHandler(ciImage:input,options:[:]).perform([request])
        let text=(request.results ?? []).prefix(80).compactMap{$0.topCandidates(1).first?.string}.joined(separator:" ")
        return (jpg,text)
    }
}
final class Visual:NSObject,SCStreamOutput,SCStreamDelegate,SCRecordingOutputDelegate {
    let queue=DispatchQueue(label:"snowball.frames",qos:.utility)
    let sampler=FrameSampler()
    let began:Date
    var stream:SCStream?
    var recording:SCRecordingOutput?
    var stopped=false,force=false
    var image:(Data,String,Double)->Void={_,_,_ in}
    var notice:(String,String)->Void={_,_ in}
    var offset:(Double)->Void={_ in}
    init(_ began:Date){self.began=began}
    @MainActor func start(window:SCWindow,movie:URL?,audio:Bool,mic:Bool) async throws {
        guard !stopped else{return}
        let conf=SCStreamConfiguration()
        let scale=min(1600/max(window.frame.width,1),1000/max(window.frame.height,1),2)
        conf.width=max(2,Int(window.frame.width*scale)/2*2)
        conf.height=max(2,Int(window.frame.height*scale)/2*2)
        conf.minimumFrameInterval=CMTime(value:1,timescale:movie==nil ? 1:24)
        conf.showsCursor=true
        conf.capturesAudio=movie != nil && audio
        conf.captureMicrophone=movie != nil && mic
        let s=SCStream(filter:SCContentFilter(desktopIndependentWindow:window),configuration:conf,delegate:self)
        try s.addStreamOutput(self,type:.screen,sampleHandlerQueue:queue)
        if let movie {
            let config=SCRecordingOutputConfiguration();config.outputURL=movie
            let output=SCRecordingOutput(configuration:config,delegate:self)
            try s.addRecordingOutput(output);recording=output
        }
        stream=s
        try await s.startCapture()
        if stopped {try? await s.stopCapture()} else {notice("active","Window")}
    }
    func mark(){queue.async{self.force=true}}
    func stream(_ stream:SCStream,didOutputSampleBuffer sample:CMSampleBuffer,of type:SCStreamOutputType){
        guard type == .screen,let buffer=sample.imageBuffer,
            let meta=CMSampleBufferGetSampleAttachmentsArray(sample,createIfNecessary:false) as? [[SCStreamFrameInfo:Any]],
            let code=meta.first?[.status] as? Int,SCFrameStatus(rawValue:code) == .complete else {return}
        let at=Date().timeIntervalSince(began)
        if let (jpg,text)=sampler.sample(CIImage(cvPixelBuffer:buffer),at:at,force:force){
            force=false;image(jpg,text,at)
        }
    }
    func stream(_ stream:SCStream,didStopWithError error:Error){notice("lost","Window");notice("notice","Window capture stopped. Check the selected window.")}
    func recordingOutputDidStartRecording(_ output:SCRecordingOutput){offset(Date().timeIntervalSince(began));notice("active","Video")}
    func recordingOutput(_ output:SCRecordingOutput,didFailWithError error:Error){notice("lost","Video");notice("notice","Recording failed: "+error.localizedDescription)}
    @MainActor func finish() async {
        stopped=true
        if let s=stream {try? await s.stopCapture()}
        await withCheckedContinuation { (done: CheckedContinuation<Void,Never>) in
            queue.async {DispatchQueue.main.async {done.resume()}}
        }
        stream=nil
    }
    @MainActor func end(){stopped=true;Task{await finish()}}
}
@MainActor extension Snow {
    func chooseWindows(){
        Task {
            do {
                let all=try await SCShareableContent.excludingDesktopWindows(true,onScreenWindowsOnly:true)
                windows=all.windows.filter{$0.windowLayer==0 && $0.frame.width>160 && $0.frame.height>100 && $0.owningApplication?.processID != ProcessInfo.processInfo.processIdentifier}
                emit("windows",windows.map{["id":Int($0.windowID),"pid":Int($0.owningApplication?.processID ?? 0),"name":($0.owningApplication?.applicationName ?? "App")+" · "+($0.title ?? "Window")] as Record})
            }catch{emit("notice","Allow Screen Recording in Privacy & Security, then try again.")}
        }
    }
    func appendFrame(_ id:String,_ data:Data,_ text:String,_ at:Double)throws {
        var r=try archive.load(id)
        let key=UUID().uuidString
        try archive.seal(data,to:archive.dir(id).appendingPathComponent(key))
        var frames=r["frames"] as? [Record] ?? []
        frames.append(["key":key,"text":text,"at":at])
        r["frames"]=frames;try archive.save(r)
        emit("count",frames.count)
        emit("recentFrames",["id":id,"frames":Array(frames.suffix(2))] as Record)
    }
    func startVisual(_ d:Record) {
        guard let id=d["id"] as? String,validID(id),let wid=d["window"] as? Int,wid>0 else{return}
        guard let w=windows.first(where:{Int($0.windowID)==wid}) else {emit("notice","Select a window again.");return}
        let v=Visual(Date());visual=v
        v.notice={ [weak self,weak v] k,t in DispatchQueue.main.async{if let v,self?.visual === v {self?.emit(k,t)}}}
        v.offset={ [weak self] t in DispatchQueue.main.async {
            if let self,var row=try? self.archive.load(id) {row["offset"]=t;try? self.archive.save(row)}
        }}
        v.image={ [weak self] jpg,text,at in DispatchQueue.main.async {
            do {try self?.appendFrame(id,jpg,text,at)}catch{self?.emit("notice","Couldn’t save a highlight. Check storage.")}
        }}
        Task {
            do {
                let movie=d["mode"] as? String=="video" ? archive.dir(id).appendingPathComponent("call.mp4"):nil
                let audio=(d["app"] as? Int ?? 0)==Int(w.owningApplication?.processID ?? -1)
                try await v.start(window:w,movie:movie,audio:audio,mic:d["mic"] as? Bool==true)
            }catch{emit("notice","Window unavailable: "+error.localizedDescription)}
        }
    }
}
