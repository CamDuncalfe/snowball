import Foundation
import AVFoundation
import ScreenCaptureKit
import Speech

enum CaptureIssue: LocalizedError {
    case failed(String)
    var errorDescription: String? { if case .failed(let s) = self {return s};return nil }
}
final class Line {
    let feed = AsyncStream<AnalyzerInput>.makeStream(bufferingPolicy: .bufferingNewest(160))
    // fastResults: a finished sentence is reported while the person is still talking, and the last
    // one about a second after they stop.
    let transcriber = SpeechTranscriber(locale: Locale(identifier:"en_US"), transcriptionOptions:[], reportingOptions:[.fastResults], attributeOptions:[])
    var analyzer: SpeechAnalyzer!
    var target: AVAudioFormat!
    var converter: AVAudioConverter?
    var onSpeech:(()->Void)?
    private var voiced = false
    private var quietFrames = 0
    private var forced = true
    private let clock = NSLock()
    private var lastLoud = Date.distantPast, lastFinal = Date.distantPast
    private func stamp(loud:Bool) {clock.lock();if loud {lastLoud=Date()} else {lastFinal=Date()};clock.unlock()}
    private var owed:Bool {clock.lock();defer {clock.unlock()};return lastFinal<lastLoud}
    private var flush:Task<Void,Never>?
    var reader: Task<Void,Never>?
    func start(_ emit:@escaping (String)->Void, error:@escaping (String)->Void) async throws {
        guard let fmt = await SpeechAnalyzer.bestAvailableAudioFormat(compatibleWith:[transcriber]) else { throw CaptureIssue.failed("Install English speech recognition in System Settings.") }
        target = fmt
        analyzer = SpeechAnalyzer(modules:[transcriber])
        let t = transcriber
        reader = Task {
            do { for try await phrase in t.results where phrase.isFinal {
                self.stamp(loud:false)
                emit(String(phrase.text.characters).trimmingCharacters(in:.whitespacesAndNewlines))
            }} catch let err { if !Task.isCancelled { error(err.localizedDescription) } }
        }
        try await analyzer.start(inputSequence:feed.stream)
    }
    func push(_ input: AVAudioPCMBuffer) {
        guard input.frameLength > 0, let target else {return}
        if converter?.inputFormat != input.format {
            converter = AVAudioConverter(from: input.format,to:target)
            converter?.primeMethod = .none
        }
        guard let converter, let out = AVAudioPCMBuffer(pcmFormat:target, frameCapacity:AVAudioFrameCount(ceil(Double(input.frameLength)*target.sampleRate/input.format.sampleRate))+32) else {return}
        var once = false
        var err:NSError?
        converter.convert(to:out,error:&err){_,status in
            if once {status.pointee = .noDataNow;return nil}
            once = true;status.pointee = .haveData;return input
        }
        guard out.frameLength > 0 else {return}
        feed.continuation.yield(AnalyzerInput(buffer:out))
        let n=Int(out.frameLength)
        let loud:Bool
        if let p=out.int16ChannelData?[0] {
            loud=(0..<n).contains {abs(Int(p[$0])) > 260}
        } else if let p=out.floatChannelData?[0] {
            loud=(0..<n).contains {abs(p[$0]) > 0.008}
        } else {return}
        if loud {if !voiced {onSpeech?()};voiced=true;forced=false;quietFrames=0;stamp(loud:true)}
        else if !forced {
            quietFrames+=n
            // After a pause the next sound counts as a new turn starting.
            if quietFrames >= Int(target.sampleRate*0.72) {voiced=false}
            // The transcriber ends a sentence on its own within a second or two. Asking for a final
            // result at every pause made it lose a short phrase after the next silence ("Perfect."
            // came back as "."), so ask only when words are still owed after a long wait.
            if quietFrames >= Int(target.sampleRate*2.6), let a=analyzer {
                forced=true
                if owed {flush=Task {try? await a.finalize(through:nil)}}
            }
        }
    }
    func finish() async {
        feed.continuation.finish()
        await flush?.value
        try? await analyzer?.finalizeAndFinishThroughEndOfInput()
        await reader?.value
    }
}
final class Capture: NSObject, SCStreamOutput, SCStreamDelegate {
    let mine = Line(), theirs = Line(), engine = AVAudioEngine()
    var stream: SCStream?
    var stopped = false
    var report:(String,String)->Void = {_,_ in}
    func stream(_ stream: SCStream, didStopWithError error: Error) {
        report("lost","Call");report("notice","Call audio stopped. Check permissions.")
    }
    func stream(_ stream: SCStream, didOutputSampleBuffer sample: CMSampleBuffer, of type: SCStreamOutputType) {
        guard type == .audio else {return}
        receiveCall(sample)
    }
    func receiveCall(_ sample:CMSampleBuffer){
        guard sample.isValid, sample.numSamples>0, let desc = sample.formatDescription,
              let asbd = CMAudioFormatDescriptionGetStreamBasicDescription(desc),
              let format = AVAudioFormat(streamDescription:asbd),
              let pcm = AVAudioPCMBuffer(pcmFormat:format,frameCapacity:AVAudioFrameCount(sample.numSamples)) else {return}
        pcm.frameLength = pcm.frameCapacity
        if CMSampleBufferCopyPCMDataIntoAudioBufferList(sample,at:0,frameCount:Int32(sample.numSamples),into:pcm.mutableAudioBufferList) == noErr {theirs.push(pcm)}
    }
    @MainActor func start(app:Int, mic:Bool) async {
        guard SpeechTranscriber.isAvailable else {report("notice","On-device speech unavailable.");return}
        let error:(String)->Void = { [weak self] msg in self?.report("notice",msg) }
        mine.onSpeech={ [weak self] in self?.report("voice","You") }
        theirs.onSpeech={ [weak self] in self?.report("voice","Call") }
        if mic {
            if await AVCaptureDevice.requestAccess(for:.audio) {
                guard !stopped else {return}
                do {
                    try await mine.start({ [weak self] in self?.report("You",$0) },error:error)
                    guard !stopped else {return}
                    let node = engine.inputNode
                    let fmt = node.outputFormat(forBus:0)
                    guard fmt.channelCount > 0, fmt.sampleRate > 0 else { throw CaptureIssue.failed("No microphone input.") }
                    node.installTap(onBus:0,bufferSize:2048,format:fmt){ [weak self] buffer,_ in self?.mine.push(buffer) }
                    try engine.start()
                    report("active","Mic")
                } catch {report("notice",error.localizedDescription)}
            } else {report("notice","Mic access off. Check Privacy & Security.")}
        }
        if app > 0 && !stopped {
            do {
                let content = try await SCShareableContent.excludingDesktopWindows(true,onScreenWindowsOnly:false)
                guard let display = content.displays.first, let selected = content.applications.first(where: {Int($0.processID)==app}) else {throw CaptureIssue.failed("Reopen the call app and try again.")}
                let filter = SCContentFilter(display:display,including:[selected],exceptingWindows:[])
                let c = SCStreamConfiguration()
                c.capturesAudio = true; c.excludesCurrentProcessAudio = true
                c.sampleRate = 48000;c.channelCount = 2
                c.width = 2;c.height = 2;c.minimumFrameInterval = CMTime(seconds:1,preferredTimescale:1)
                try await theirs.start({[weak self] in self?.report("Call",$0)},error:error)
                guard !stopped else {return}
                let s = SCStream(filter:filter,configuration:c,delegate:self)
                try s.addStreamOutput(self,type:.audio,sampleHandlerQueue:DispatchQueue(label:"snowball.call"))
                stream = s
                try await s.startCapture()
                if stopped {try? await s.stopCapture()} else {report("active","Call")}
            } catch {report("notice","Call audio unavailable. Check Screen & System Audio Recording.")}
        }
    }
    @MainActor func end(_ done:(@MainActor ()->Void)?=nil) {
        stopped = true
        if engine.isRunning {engine.stop(); engine.inputNode.removeTap(onBus:0)}
        let s = stream; stream = nil
        Task {try? await s?.stopCapture(); await mine.finish(); await theirs.finish();done?()}
    }
}
