import AppKit
import WebKit

// Live call surfaces. Each is its own floating panel fed plain data by the main view.
// The agenda dock holds the bottom edge; section prompts rise from it; an answer takes the free side.
@MainActor final class Surface:NSObject, WKScriptMessageHandler, WKNavigationDelegate {
    static let pad:CGFloat=16
    let role:String
    let panel=Panel(contentRect:NSRect(x:0,y:0,width:10,height:10),styleMask:[.borderless,.nonactivatingPanel],backing:.buffered,defer:false)
    var web:WKWebView!
    var loaded=false, wanted=false, sized=false
    var state:String?
    var size=NSSize(width:10,height:10)
    var nudge=NSPoint.zero
    var anchor:CGFloat = -1
    var told = -2
    func tell(_ value:Int){
        guard loaded,value != told else {return}
        told=value;web.evaluateJavaScript("window.fromMac('tail',"+String(value)+")")
    }
    unowned let host:Snow
    init(_ role:String,_ host:Snow){
        self.role=role;self.host=host
        super.init()
        panel.isOpaque=false;panel.backgroundColor = .clear;panel.hasShadow=false
        panel.level = .floating;panel.hidesOnDeactivate=false;panel.isReleasedWhenClosed=false
        panel.collectionBehavior=[.canJoinAllSpaces,.fullScreenAuxiliary,.ignoresCycle]
        let conf=WKWebViewConfiguration()
        conf.websiteDataStore = .nonPersistent()
        conf.userContentController.add(self,name:"snow")
        conf.userContentController.addUserScript(WKUserScript(source:"window.SURFACE='"+role+"'",injectionTime:.atDocumentStart,forMainFrameOnly:true))
        if proof != nil {
            conf.userContentController.addUserScript(WKUserScript(source:"window.addEventListener('error',e=>webkit.messageHandlers.snow.postMessage({cmd:'debug',msg:e.message+' '+e.lineno+':'+e.colno}))",injectionTime:.atDocumentStart,forMainFrameOnly:true))
        }
        web=WKWebView(frame:panel.contentView!.bounds,configuration:conf)
        web.setValue(false,forKey:"drawsBackground")
        web.navigationDelegate=self;panel.contentView=web
        web.loadFileURL(resources.appendingPathComponent("index.html"),allowingReadAccessTo:resources)
    }
    func webView(_ w:WKWebView,decidePolicyFor action:WKNavigationAction,decisionHandler:@escaping(WKNavigationActionPolicy)->Void){
        decisionHandler(action.request.url?.standardizedFileURL.path==resources.appendingPathComponent("index.html").path ? .allow:.cancel)
    }
    func webViewWebContentProcessDidTerminate(_ webView:WKWebView){loaded=false;sized=false;told = -2;webView.reload()}
    func set(_ json:String?){
        state=json;wanted=json != nil
        if !wanted {
            sized=false;panel.orderOut(nil)
            // Clear the render and its size cache, including when the next cue has identical dimensions.
            if loaded {web.evaluateJavaScript("window.fromMac('state',null)")}
            host.layoutSurfaces();return
        }
        push()
    }
    func push(){
        guard loaded,let state else {return}
        web.evaluateJavaScript("window.fromMac('state',"+state+")")
    }
    func userContentController(_ controller:WKUserContentController,didReceive message:WKScriptMessage){
        guard let d=message.body as? [String:Any],let cmd=d["cmd"] as? String else {return}
        switch cmd {
        case "ready":
            loaded=true
            let h=Int(host.panel.screen?.visibleFrame.height ?? 800)
            web.evaluateJavaScript("document.documentElement.style.setProperty('--screen-height','\(h)px')")
            push()
        case "resize":
            size=NSSize(width:CGFloat(d["w"] as? Int ?? 10),height:CGFloat(d["h"] as? Int ?? 10))
            sized=size.height>2*Surface.pad+4
            host.layoutSurfaces()
        case "anchor":anchor=CGFloat(d["x"] as? Double ?? -1);host.layoutSurfaces()
        case "offset":
            nudge.x+=CGFloat(d["x"] as? Double ?? 0);nudge.y-=CGFloat(d["y"] as? Double ?? 0)
            host.layoutSurfaces()
        case "focus":if !host.hidden {panel.makeKey();panel.makeFirstResponder(web)}
        case "act":
            var out=d;out["role"]=role;out["cmd"]=nil
            host.emit("act",out)
        case "debug":print(role,d);fflush(stdout)
        default:break
        }
    }
    var visible:Bool {wanted && sized && !host.hidden}
    // The drawn card sits inside a transparent margin that leaves room for its shadow.
    var card:NSRect {panel.frame.insetBy(dx:Surface.pad,dy:Surface.pad)}
    func place(_ origin:NSPoint,in bounds:NSRect){
        var r=NSRect(origin:NSPoint(x:origin.x+nudge.x,y:origin.y+nudge.y),size:size)
        r.origin.x=max(bounds.minX-Surface.pad,min(r.origin.x,bounds.maxX+Surface.pad-r.width))
        r.origin.y=max(bounds.minY-Surface.pad,min(r.origin.y,bounds.maxY+Surface.pad-r.height))
        if panel.frame != r {panel.setFrame(r,display:true)}
        if visible {if !panel.isVisible {panel.orderFrontRegardless()}} else if panel.isVisible {panel.orderOut(nil)}
    }
}

// Newest first, capped, .eml only.
func mailFiles(_ dir:URL)->[URL] {
    let keys:[URLResourceKey]=[.contentModificationDateKey,.fileSizeKey,.isRegularFileKey,.isSymbolicLinkKey]
    guard let walk=FileManager.default.enumerator(at:dir,includingPropertiesForKeys:keys,options:[.skipsHiddenFiles,.skipsPackageDescendants]) else {return []}
    var found=[(URL,Date)]()
    for case let url as URL in walk {
        guard url.pathExtension.lowercased()=="eml",let v=try? url.resourceValues(forKeys:Set(keys)),v.isSymbolicLink != true,v.isRegularFile==true,(v.fileSize ?? 0)<=400_000 else {continue}
        found.append((url,v.contentModificationDate ?? .distantPast))
        if found.count>=4000 {break}
    }
    return found.sorted{$0.1>$1.1}.prefix(600).map{$0.0}
}
extension Snow {
    func surface(_ d:[String:Any]){
        guard let role=d["role"] as? String,["dock","prompt","answer"].contains(role) else {return}
        let json=(d["state"] as? [String:Any]).flatMap{try? JSONSerialization.data(withJSONObject:$0)}.flatMap{String(data:$0,encoding:.utf8)}
        if json==nil && surfaces[role]==nil {return}
        let s=surfaces[role] ?? Surface(role,self)
        surfaces[role]=s
        if s.state != json {s.set(json)}
    }
    func closeSurfaces(){for s in surfaces.values {s.set(nil)}}
    func layoutSurfaces(){
        var bounds=panel.screen?.visibleFrame ?? NSScreen.main!.visibleFrame
        let pad=Surface.pad, gap:CGFloat=10
        guard let dock=surfaces["dock"] else {return}
        var centreX=bounds.midX, bottom=bounds.minY+14
        if let h=halo,!h.parked {
            bounds=h.bounds()
            let t=h.target.frame
            if h.mode == .side {
                centreX=t.maxX+HaloGeo.gap+163
                bottom=t.minY
            } else {
                centreX=t.midX
                let below=t.minY-12-(dock.size.height-2*pad)
                bottom=below>=bounds.minY+8 ? below:t.minY+min(66,t.height/4)
            }
        }
        dock.place(NSPoint(x:centreX-dock.size.width/2,y:bottom-pad),in:bounds)
        guard dock.visible else {
            for s in surfaces.values where s !== dock {s.panel.orderOut(nil)}
            return
        }
        let base=dock.card
        let callFloor=halo.flatMap { !$0.parked && $0.mode == .overlay ? $0.target.frame.minY+66:nil } ?? bounds.minY
        let cueY=max(base.maxY+gap,callFloor)-pad
        var promptCard:NSRect?
        if let p=surfaces["prompt"] {
            let w=p.size.width-2*pad
            let centre=dock.anchor>=0 ? dock.panel.frame.minX+dock.anchor : base.minX+w/2
            // Bias to an edge without detaching the pointer from its section.
            let target=centre<base.midX ? centre-w+25 : centre-25
            let x=max(base.minX,min(target,base.maxX-w))
            p.place(NSPoint(x:x-pad,y:cueY),in:bounds)
            if p.visible {
                promptCard=p.card
                // Tell the prompt where its section sits so the pointer lands on it.
                p.tell(Int(centre-p.card.minX))
            }
        }
        if let a=surfaces["answer"] {
            let w=a.size.width-2*pad
            let left=promptCard.map{$0.midX>base.midX} ?? false
            var spot=NSPoint(x:(left ? base.minX : base.maxX-w)-pad,y:cueY)
            if let p=promptCard, NSRect(x:spot.x+pad,y:p.minY,width:w,height:10).insetBy(dx:-gap,dy:0).intersects(p) {
                spot.y=p.maxY+gap-pad
            }
            a.place(spot,in:bounds)
            a.tell(left ? 0:1)
        }
    }
    // Mail: a folder the person picked, read on demand, never written to.
    var mailFolder:URL? {
        #if PROOF
        if proof != nil {return ProcessInfo.processInfo.environment["SNOWBALL_MAIL"].map{URL(fileURLWithPath:$0)}}
        #endif
        return UserDefaults.standard.string(forKey:"mailFolder").map{URL(fileURLWithPath:$0)}
    }
    func mailStatus(){
        guard let dir=mailFolder else {emit("mail",["name":"","count":0] as Record);return}
        let name=dir.lastPathComponent
        Task.detached(priority:.utility){
            let n=mailFiles(dir).count
            await MainActor.run {self.emit("mail",["name":name,"count":n] as Record)}
        }
    }
    func chooseMail(){
        guard proof==nil else {return}
        let open=NSOpenPanel()
        open.canChooseDirectories=true;open.canChooseFiles=false;open.allowsMultipleSelection=false
        open.message="Choose a folder of exported .eml messages. Snowball only reads it, on this Mac, when a question comes up."
        open.prompt="Use folder"
        NSApp.activate(ignoringOtherApps:true)
        if open.runModal() == .OK,let url=open.url {
            UserDefaults.standard.set(url.path,forKey:"mailFolder");mailStatus()
        }
    }
    func readMail(_ token:String){
        guard let dir=mailFolder else {emit("mailData",["token":token,"name":"","files":[]] as Record);return}
        let name=dir.lastPathComponent
        Task.detached(priority:.userInitiated){
            var files=[[String:String]](),total=0
            for url in mailFiles(dir) {
                guard let data=try? Data(contentsOf:url,options:.mappedIfSafe) else {continue}
                guard let text=String(data:data,encoding:.utf8) ?? String(data:data,encoding:.isoLatin1) else {continue}
                total+=text.utf8.count
                if total>12_000_000 {break}
                files.append(["file":url.lastPathComponent,"text":text])
            }
            let out=files
            await MainActor.run {self.emit("mailData",["token":token,"name":name,"files":out] as Record)}
        }
    }
}
