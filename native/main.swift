import AppKit
import WebKit
import ScreenCaptureKit
import EventKit
import CoreAudio
import Carbon.HIToolbox

let app = NSApplication.shared
#if PROOF
let proof = ProcessInfo.processInfo.environment["SNOWBALL_PROOF"]
#else
let proof:String? = nil
#endif
let resources = Bundle.main.resourceURL!
// In a proof run nothing is opened. The request is only noted here.
var openRequests=[String]()
final class Panel:NSPanel {
    override var canBecomeKey:Bool {true}
    override var canBecomeMain:Bool {false}
    override func performKeyEquivalent(with event:NSEvent)->Bool {
        if event.modifierFlags.contains(.command), let k = event.charactersIgnoringModifiers,
           let sel = ["v":"paste:","c":"copy:","x":"cut:","a":"selectAll:","z":"undo:"][k] {
            return NSApp.sendAction(NSSelectorFromString(sel),to:nil,from:self)
        }
        return super.performKeyEquivalent(with:event)
    }
}
final class Coach {
    let proc = Process(), input = Pipe(), output = Pipe()
    var pending = Data()
    var onResult:([String])->Void = {_ in}
    #if DEV_COACH
    func launch() throws {
        let home = FileManager.default.homeDirectoryForCurrentUser
        let dir = home.appendingPathComponent("workspace/projects/call-screen/.local")
        proc.executableURL = dir.appendingPathComponent("mlx/bin/python")
        proc.arguments = ["-u",resources.appendingPathComponent("coach.py").path,dir.appendingPathComponent("qwen").path]
        proc.environment = ProcessInfo.processInfo.environment.merging(["HF_HUB_OFFLINE":"1","TRANSFORMERS_OFFLINE":"1"]){_,b in b}
        proc.standardInput = input;proc.standardOutput = output;proc.standardError = FileHandle.nullDevice
        output.fileHandleForReading.readabilityHandler = { [weak self] handle in
            let d = handle.availableData
            if d.isEmpty {handle.readabilityHandler=nil;return}
            DispatchQueue.main.async {
                guard let self else {return}
                self.pending.append(d)
                while let end = self.pending.firstIndex(of:10) {
                    let msg = self.pending.prefix(upTo:end)
                    if let arr = try? JSONDecoder().decode([String].self,from:msg){self.onResult(arr)}
                    self.pending.removeSubrange(...end)
                }
            }
        }
        try proc.run()
    }
    #endif
    func send(_ object:Any){
        guard proc.isRunning,var data = try? JSONSerialization.data(withJSONObject:object) else {return}
        data.append(10);try? input.fileHandleForWriting.write(contentsOf:data)
    }
    func stop(){output.fileHandleForReading.readabilityHandler=nil;if proc.isRunning {proc.terminate()}}
}
func micInUse() -> Bool {
    func get(_ id:AudioObjectID,_ key:AudioObjectPropertySelector)->UInt32 {
        var a = AudioObjectPropertyAddress(mSelector:key,mScope:kAudioObjectPropertyScopeGlobal,mElement:kAudioObjectPropertyElementMain)
        var v:UInt32=0,n:UInt32=4
        return AudioObjectGetPropertyData(id,&a,0,nil,&n,&v)==0 ? v:0
    }
    let device = get(AudioObjectID(kAudioObjectSystemObject),kAudioHardwarePropertyDefaultInputDevice)
    return device != 0 && get(device,kAudioDevicePropertyDeviceIsRunningSomewhere) != 0
}
@MainActor final class Snow:NSObject, NSApplicationDelegate, WKScriptMessageHandler, WKNavigationDelegate {
    let status = NSStatusBar.system.statusItem(withLength:NSStatusItem.squareLength)
    let panel = Panel(contentRect:NSRect(x:0,y:0,width:366,height:480),styleMask:[.borderless,.nonactivatingPanel],backing:.buffered,defer:false)
    let events = EKEventStore()
    let board = proof == nil ? NSPasteboard.general : NSPasteboard.withUniqueName()
    let archive=Archive(proof)
    var windows=[SCWindow](),visual:Visual?,playback:NSWindow?
    var watch:String?,silentSince:Date?
    var web:WKWebView!
    var audioInputs=Set<String>()
    var capture:Capture?
    var coach:Coach?
    var local:LocalModel?
    var running=false, ready=false, previousMic=false, placed=false, hidden=false
    var reminded=Set<String>()
    var surfaces=[String:Surface]()
    var shortcut:EventHotKeyRef?
    var sampleTimer:Timer?
    #if PROOF
    // Proof only: fixed model replies, so maths and layout checks do not depend on a model being present.
    var composeFixture:((String)->String)?, hintFixture=[String]()
    #endif
    var startTime=Date()
    func statusFace(_ live:Bool) {
        guard let face=NSImage(contentsOf:resources.appendingPathComponent("face.png")) else {return}
        let image=NSImage(size:NSSize(width:20,height:20),flipped:false) { _ in
            let bounds=NSRect(x:1,y:1,width:18,height:18)
            NSColor.black.withAlphaComponent(0.26).setFill()
            NSBezierPath(ovalIn:bounds.insetBy(dx:-0.4,dy:-0.4)).fill()
            face.draw(in:bounds)
            if live {
                NSColor.white.setFill()
                NSBezierPath(ovalIn:NSRect(x:12,y:0,width:8,height:8)).fill()
                NSColor.systemBlue.setFill()
                NSBezierPath(ovalIn:NSRect(x:13,y:1,width:6,height:6)).fill()
            }
            return true
        }
        image.accessibilityDescription=live ? "Snowball running" : "Snowball"
        status.button?.image=image
    }
    func applicationDidFinishLaunching(_ n:Notification) {
        signal(SIGPIPE,SIG_IGN)
        if CommandLine.arguments.contains("--check-setup") || CommandLine.arguments.contains("--request-setup") {
            Task {await setupCheck(CommandLine.arguments.contains("--request-setup"))};return
        }
        statusFace(false)
        status.button?.target=self;status.button?.action=#selector(toggle)
        status.button?.toolTip="Snowball · ⌥⇧S"
        panel.isOpaque=false;panel.backgroundColor = .clear;panel.hasShadow=false
        panel.level = .floating;panel.hidesOnDeactivate=false;panel.isReleasedWhenClosed=false
        panel.collectionBehavior=[.canJoinAllSpaces,.fullScreenAuxiliary,.ignoresCycle]
        let conf = WKWebViewConfiguration()
        conf.websiteDataStore = .nonPersistent()
        conf.userContentController.add(self,name:"snow")
        web = WKWebView(frame:panel.contentView!.bounds,configuration:conf)
        web.setValue(false,forKey:"drawsBackground")
        web.navigationDelegate=self;panel.contentView=web
        let file = resources.appendingPathComponent("index.html")
        if proof != nil {
            conf.userContentController.addUserScript(WKUserScript(source:"window.addEventListener('error',e=>webkit.messageHandlers.snow.postMessage({cmd:'debug',msg:e.message+' '+e.lineno+':'+e.colno}))",injectionTime:.atDocumentStart,forMainFrameOnly:true))
            DispatchQueue.main.asyncAfter(deadline:.now()+8){if !self.ready{print("Not ready");app.terminate(nil)}}
        }
        web.loadFileURL(file,allowingReadAccessTo:resources)
        if proof != nil {return}
        var spec = EventTypeSpec(eventClass:OSType(kEventClassKeyboard),eventKind:UInt32(kEventHotKeyPressed))
        InstallEventHandler(GetApplicationEventTarget(),{_,_,_ in
            DispatchQueue.main.async { owner.toggle() };return noErr
        },1,&spec,nil,nil)
        RegisterEventHotKey(UInt32(kVK_ANSI_S),UInt32(optionKey|shiftKey),EventHotKeyID(signature:0x534e4f57,id:1),GetApplicationEventTarget(),0,&shortcut)
        Timer.scheduledTimer(withTimeInterval:8,repeats:true){_ in Task { @MainActor in owner.check() }}
    }
    func webView(_ w:WKWebView,decidePolicyFor action:WKNavigationAction,decisionHandler:@escaping(WKNavigationActionPolicy)->Void){
        if proof != nil {print("NAV",action.request.url as Any);fflush(stdout)}
        decisionHandler(action.request.url?.standardizedFileURL.path==resources.appendingPathComponent("index.html").path ? .allow:.cancel)
    }
    func show(_ focus:Bool=false){
        hidden=false;panel.orderFrontRegardless();layoutSurfaces()
        if focus {panel.makeKey();panel.makeFirstResponder(web)}
    }
    func hide(){hidden=true;panel.orderOut(nil);for s in surfaces.values {s.panel.orderOut(nil)}}
    @objc func toggle(){
        if panel.isVisible {hide()} else {apps();show(!running)}
    }
    func emit(_ kind:String,_ value:Any=""){
        if (kind=="active" || kind=="lost"),let input=value as? String, input=="Mic" || input=="Call" {
            if kind=="active" {audioInputs.insert(input)} else {audioInputs.remove(input)}
            halo?.syncAudio()
        }
        guard let data=try? JSONSerialization.data(withJSONObject:[kind,value]),let raw=String(data:data,encoding:.utf8) else {return}
        web.evaluateJavaScript("window.fromMac(..."+raw+")")
    }
    func apps(){
        if proof != nil {emit("apps",[]);return}
        let list = NSWorkspace.shared.runningApplications.filter{$0.activationPolicy == .regular && $0.processIdentifier != ProcessInfo.processInfo.processIdentifier}.map{["id":Int($0.processIdentifier),"name":$0.localizedName ?? "App"] as [String:Any]}
        emit("apps",list)
    }
    func calendar(_ automatic:Bool,_ upcoming:Bool=false){
        guard EKEventStore.authorizationStatus(for:.event) == .fullAccess else {if !automatic && !upcoming {emit("notice","Calendar access off. Paste an agenda instead.")};return}
        let now=Date()
        let items=events.events(matching:events.predicateForEvents(withStart:now.addingTimeInterval(-3600),end:now.addingTimeInterval(automatic ? 300:86400),calendars:nil)).filter{!$0.isAllDay && $0.endDate>now && $0.status != .canceled}.sorted{$0.startDate<$1.startDate}
        let data=items.prefix(10).map{inviteDetails($0,now)}
        if !automatic {emit(upcoming ? "upcoming":"calendar",data);return}
        if let e=items.first(where:{$0.startDate.timeIntervalSince(now) > -30}),let i=items.firstIndex(of:e),i<data.count,reminded.insert(e.calendarItemIdentifier+String(e.startDate.timeIntervalSince1970)).inserted,!panel.isVisible {
            emit("invite",data[i]);show()
        }
    }
    func check(){
        follow()
        observeInput(micInUse(),enabled:UserDefaults.standard.bool(forKey:"remind"),checkCalendar:true)
    }
    func observeInput(_ live:Bool,enabled:Bool,checkCalendar:Bool){

        defer {previousMic=live}
        guard ready,!running,!panel.isVisible,enabled else {return}
        if checkCalendar {calendar(true)}
        if live && !previousMic && !panel.isVisible {apps();emit("prompt");show()}
    }
    func stop(){
        audioInputs.removeAll();watch=nil;silentSince=nil;visual?.end();visual=nil;running=false;capture?.end();capture=nil;halo?.syncAudio();coach?.stop();coach=nil;local?.stop();local=nil
        statusFace(false);status.button?.toolTip="Snowball · ⌥⇧S"
    }
    func userContentController(_ controller:WKUserContentController,didReceive message:WKScriptMessage){
        guard let d=message.body as? [String:Any],let cmd=d["cmd"] as? String else {return}
        switch cmd {
        case "config","save","delete","handoff","library","revoke","image","play","folder","import":
            do {try store(d)}catch {emit("storeError",error.localizedDescription)}
        case "surface":surface(d)
        case "mailChoose":chooseMail()
        case "mailOff":if proof==nil {UserDefaults.standard.removeObject(forKey:"mailFolder");mailStatus()}
        case "mailRead":readMail(d["token"] as? String ?? "")
        case "windows":chooseWindows()
        case "halo":haloCommand(d)
        case "mark":visual?.mark()
        case "join":
            if let raw=d["url"] as? String,let url=URL(string:raw),url.scheme=="https" {NSWorkspace.shared.open(url)}
        case "permissions":
            guard proof==nil else{return}
            Task {await requestPermissions()}
        case "prefs":
            guard proof==nil else{return}
            if let b=d["follow"] as? String,!b.isEmpty,EKEventStore.authorizationStatus(for:.event) != .fullAccess {
                Task {do {if try await !events.requestFullAccessToEvents(){emit("notice","Calendar permission is needed for automatic capture.")}}catch{emit("notice","Calendar not available.")}}
            }
            for k in ["follow","retention","rule","autoShare","progress","playbooks","full"] {if let x=d[k] {UserDefaults.standard.set(x,forKey:k)}}
        case "openApp":
            // The after-call screen can open the app a next step lives in. It opens the app and nothing more.
            let schemes=["slack":"slack://open","teams":"msteams://","discord":"discord://","notion":"notion://","figma":"figma://","linear":"linear://","basecamp":"https://launchpad.37signals.com"]
            guard let name=d["app"] as? String,let raw=schemes[name],let url=URL(string:raw) else {emit("notice","Open it from your Dock. Snowball has no shortcut for this app.");return}
            if proof != nil {openRequests.append(name);print("SIMULATED openApp",name);fflush(stdout);return}
            if !NSWorkspace.shared.open(url) {emit("notice","Couldn’t open "+name.capitalized+" on this Mac.")}
        case "skip":
            if let id=d["event"] as? String,proof==nil {UserDefaults.standard.set(id,forKey:"lastEvent")}
        case "debug": print(d);fflush(stdout)
        case "ready":
            if proof==nil {
                let prefs=UserDefaults.standard
                emit("prefs",["follow":prefs.string(forKey:"follow") ?? "","rule":prefs.string(forKey:"rule") ?? "","retention":prefs.integer(forKey:"retention"),"autoShare":prefs.bool(forKey:"autoShare"),"progress":prefs.bool(forKey:"progress"),"full":prefs.bool(forKey:"full"),"playbooks":prefs.string(forKey:"playbooks") ?? ""] as Record)
            }
            do{try refresh()}catch{emit("storeError",error.localizedDescription)}
            emit("room",Int(NSScreen.main?.visibleFrame.height ?? 800)-46)
            emit("wide",Int((panel.screen ?? NSScreen.main)?.visibleFrame.width ?? 1200))
            ready=true;apps();mailStatus();emit("remind",UserDefaults.standard.bool(forKey:"remind"));show(false)
            #if PROOF
            if proof != nil {runProof()}
            #endif
        case "resize":
            let bounds=panel.screen?.visibleFrame ?? NSScreen.main!.visibleFrame
            let w=CGFloat(d["w"] as? Int ?? 366), h=min(bounds.height,CGFloat(d["h"] as? Int ?? 450))
            panel.ignoresMouseEvents = h<=40
            let right=placed ? panel.frame.maxX:bounds.maxX-18
            let top=placed ? panel.frame.maxY:bounds.maxY-12
            let rect=NSRect(x:max(bounds.minX,min(right,bounds.maxX)-w),y:max(bounds.minY,min(top,bounds.maxY)-h),width:w,height:h)
            panel.setFrame(rect,display:true);placed=true
        case "drag":
            if let e=NSApp.currentEvent,e.type == .leftMouseDown {panel.performDrag(with:e)}
        case "offset":
            let f=panel.frame
            let pos=NSPoint(x:f.minX+CGFloat(d["x"] as? Double ?? 0),y:f.minY-CGFloat(d["y"] as? Double ?? 0))
            let moved=NSRect(origin:pos,size:f.size)
            if NSScreen.screens.contains(where: { $0.visibleFrame.contains(NSPoint(x:moved.minX+40,y:moved.maxY-40)) }) {panel.setFrameOrigin(pos)}
        case "focus":show(true)
        case "apps":apps()
        case "hide":hide()
        case "quit":app.terminate(nil)
        case "remind":UserDefaults.standard.set(d["on"] as? Bool ?? false,forKey:"remind")
        case "upcoming":if proof==nil {calendar(false,true)}
        case "calendar":
            Task {do {_ = try await events.requestFullAccessToEvents();calendar(false)}catch {emit("notice","Calendar unavailable. Paste an agenda instead.")}}
        case "paste":
            emit("paste",board.string(forType:.string) ?? "")
        case "copy":
            if let s=d["text"] as? String {board.clearContents();board.setString(s,forType:.string)}
        case "start":
            guard let id=d["id"] as? String,validID(id),(try? archive.load(id)) != nil else {
                emit("startFailed","Can’t start without a writable archive. Check Keychain and storage.");return
            }
            stop();running=true
            statusFace(true)
            // Load the call surfaces now so the first prompt or answer appears without a cold start.
            for role in ["dock","prompt","answer"] where surfaces[role]==nil {surfaces[role]=Surface(role,self)}
            let model=LocalModel { [weak self] arr in self?.emit("card",arr) }
            local=model
            #if DEV_COACH
            let c=Coach();coach=c
            c.onResult={ [weak c,weak self] arr in if self?.coach === c {self?.emit("card",arr)} }
            do {try c.launch()} catch {coach=nil}
            #endif
            emit("engine",coach != nil ? "Local AI" : model.available ? "Apple AI" : "Basic")
            
            if proof==nil {
                if let id=d["event"] as? String,!id.isEmpty {UserDefaults.standard.set(id,forKey:"lastEvent")}
                if let bundle=d["bundle"] as? String,!bundle.isEmpty {watch=bundle;show()}
                startVisual(d)
            }
            guard proof == nil,(d["mic"] as? Bool == true || (d["app"] as? Int ?? 0)>0) else {return}
            let a=Capture();capture=a
            a.report={ [weak self,weak a] type,text in DispatchQueue.main.async {
                guard let self,let a,self.capture === a else {return}
                if type=="lost" || type=="notice" {self.status.button?.toolTip=text+" · ⌥⇧S"}
                self.emit(type,text)
            }}
            Task {await a.start(app:d["app"] as? Int ?? 0,mic:d["mic"] as? Bool ?? false)}
        case "slots":
            guard running,let token=d["token"] as? String else{return}
            var slots=[String]()
            let allowed=EKEventStore.authorizationStatus(for:.event) == .fullAccess && proof==nil
            if allowed {
                let cal=Calendar.current
                if let start=cal.nextDate(after:Date(),matching:DateComponents(hour:0,weekday:2),matchingPolicy:.nextTime),
                   let end=cal.date(byAdding:.day,value:5,to:start) {
                    let busy=events.events(matching:events.predicateForEvents(withStart:start,end:end,calendars:nil)).filter{$0.availability != .free && $0.status != .canceled}
                    for day in 0..<5 {
                        for hour in 9...16 {
                            guard let t=cal.date(byAdding:.hour,value:24*day+hour,to:start),
                            !busy.contains(where:{$0.startDate<t.addingTimeInterval(1800) && $0.endDate>t}) else{continue}
                            slots.append(t.formatted(date:.abbreviated,time:.shortened));break
                        }
                    }
                }
            }
            emit("slots",["token":token,"allowed":allowed,"slots":slots] as Record)
        case "analyze":
            if let req=d["data"] {
                #if PROOF
                if let f=composeFixture {
                    let row=req as? [String:Any]
                    emit("card",row?["compose"] as? Bool==true ? ["Compose",f(row?["turn"] as? String ?? "")]:hintFixture);return
                }
                #endif
                if let c=coach,c.proc.isRunning {c.send(req)}
                else {local?.accept(req)}
            }
        case "stop":
            haloRelease("")
            let visualSession=visual
            visual=nil
            let endVideo=Task {await visualSession?.finish()}
            let complete: @MainActor ()->Void = { [weak self] in
                Task {
                    await endVideo.value
                    self?.emit("finished")
                }
            }
            if let a=capture {
                capture=nil
                a.report={ [weak self] k,t in if k=="You" || k=="Call" {DispatchQueue.main.async{self?.emit(k,t)}}}
                stop()
                a.end(complete)
            }else {stop();complete()}
        default:break
        }
    }
    func webViewWebContentProcessDidTerminate(_ webView:WKWebView) {
        haloRelease("");stop();closeSurfaces();ready=false
        webView.reload()
    }
    func applicationWillTerminate(_ n:Notification){haloRelease("",quiet:true);stop()}
}
let owner=MainActor.assumeIsolated { Snow() }
app.setActivationPolicy(.accessory)
app.delegate=owner
app.run()
