import AppKit
import ApplicationServices
import QuartzCore

// Halo: Snowball attaches to one call window the person chooses.
// It reads where that window is (owner name, frame, order) from the window server.
// It never reads titles or pixels and never starts capture. Recording stays a separate opt-in in Visual.swift.

struct HaloWindow {
    let id:CGWindowID, pid:pid_t, name:String, frame:NSRect, layer:Int, onscreen:Bool
}
// Test seams. All nil or empty in the release app.
@MainActor enum HaloTest {
    static var scope:Set<CGWindowID>?            // only these windows can be picked or weighed in ordering
    static var names=[CGWindowID:(String,Bool)]() // display name and browser flag for fixture windows
    static var bounds:NSRect?                    // lay out inside this rect instead of the screen
    static var log:(String)->Void={_ in}
}
@MainActor var halo:Halo?
@MainActor var haloPicker:HaloPicker?

@MainActor func haloWindows(_ option:CGWindowListOption,_ relative:CGWindowID=kCGNullWindowID)->[HaloWindow] {
    guard let raw=CGWindowListCopyWindowInfo(option,relative) as? [[String:Any]] else {return []}
    let top=NSScreen.screens.first?.frame.height ?? 0
    return raw.compactMap { w in
        guard let n=w[kCGWindowNumber as String] as? Int,let pid=w[kCGWindowOwnerPID as String] as? Int,
              let b=w[kCGWindowBounds as String] as? NSDictionary,let r=CGRect(dictionaryRepresentation:b),
              (w[kCGWindowAlpha as String] as? Double ?? 1)>0 else {return nil}
        return HaloWindow(id:CGWindowID(n),pid:pid_t(pid),name:w[kCGWindowOwnerName as String] as? String ?? "App",
            frame:NSRect(x:r.minX,y:top-r.maxY,width:r.width,height:r.height),
            layer:w[kCGWindowLayer as String] as? Int ?? 0,onscreen:w[kCGWindowIsOnscreen as String] as? Bool ?? false)
    }
}
// One window by id, whether or not it is on screen. Nil once the window no longer exists.
@MainActor func haloWindow(_ id:CGWindowID)->HaloWindow? {
    var ids:[UnsafeRawPointer?]=[UnsafeRawPointer(bitPattern:UInt(id))]
    guard let array=CFArrayCreate(nil,&ids,1,nil),let raw=CGWindowListCreateDescriptionFromArray(array) as? [[String:Any]],let w=raw.first,
          let pid=w[kCGWindowOwnerPID as String] as? Int,let b=w[kCGWindowBounds as String] as? NSDictionary,let r=CGRect(dictionaryRepresentation:b) else {return nil}
    let top=NSScreen.screens.first?.frame.height ?? 0
    return HaloWindow(id:id,pid:pid_t(pid),name:w[kCGWindowOwnerName as String] as? String ?? "App",
        frame:NSRect(x:r.minX,y:top-r.maxY,width:r.width,height:r.height),
        layer:w[kCGWindowLayer as String] as? Int ?? 0,onscreen:w[kCGWindowIsOnscreen as String] as? Bool ?? false)
}
@MainActor func haloInScope(_ w:HaloWindow)->Bool {
    if let scope=HaloTest.scope {return scope.contains(w.id)}
    return w.layer==0 && w.pid != ProcessInfo.processInfo.processIdentifier
}
// Front to back. A browser counts as one window, whatever tab is showing.
@MainActor func haloCandidates()->[HaloWindow] {
    haloWindows([.optionOnScreenOnly,.excludeDesktopElements]).filter {haloInScope($0) && $0.frame.width>=200 && $0.frame.height>=140}
}
@MainActor func haloLabel(_ w:HaloWindow)->(name:String,browser:Bool) {
    if let fixed=HaloTest.names[w.id] {return fixed}
    let bundle=NSRunningApplication(processIdentifier:w.pid)?.bundleIdentifier ?? ""
    let browsers=["com.google.Chrome","com.apple.Safari","company.thebrowser.Browser","org.mozilla.firefox","com.microsoft.edgemac","com.brave.Browser","company.thebrowser.dia","com.vivaldi.Vivaldi","com.operasoftware.Opera"]
    return (w.name,browsers.contains(bundle))
}

// Pure placement rules, checked in the proof run.
enum HaloGeo {
    static let glow:CGFloat=26, gap:CGFloat=14, margin:CGFloat=20, head:CGFloat=48, pad:CGFloat=20
    static func ring(_ t:NSRect)->NSRect {t.insetBy(dx:-glow,dy:-glow)}
    // Snowball rests on the top edge. With no room above, it tucks inside the corner.
    static func perch(_ t:NSRect,_ bounds:NSRect,side:Bool)->(center:NSPoint,inside:Bool) {
        if t.maxY+44>bounds.maxY {return (NSPoint(x:t.maxX-46,y:t.maxY-42),true)}
        return (NSPoint(x:side ? t.maxX-34:t.maxX-52,y:t.maxY+16),false)
    }
    // Top right corner of the visible card, on top of the window.
    static func overlay(_ t:NSRect,_ bounds:NSRect,card:NSSize,inside:Bool,offset:NSSize)->NSPoint {
        var p=NSPoint(x:max(t.maxX-14,t.minX+card.width+14)+offset.width,y:t.maxY-(inside ? 80:40)+offset.height)
        p.x=min(max(p.x,bounds.minX+8+card.width),bounds.maxX-8)
        p.y=min(max(p.y,bounds.minY+8+card.height),bounds.maxY-8)
        return p
    }
    static func beside(_ t:NSRect,_ bounds:NSRect,card:NSSize)->NSPoint {
        var p=NSPoint(x:t.maxX+gap+card.width,y:t.maxY)
        p.x=min(max(p.x,bounds.minX+8+card.width),bounds.maxX-8)
        p.y=min(max(p.y,bounds.minY+8+card.height),bounds.maxY-8)
        return p
    }
    // On top only when the card leaves the call visible. A taller card waits beside the window instead.
    static func fits(_ t:NSRect,card:NSSize)->Bool {card.width<=t.width-28 && card.height<=t.height-52}
    static func room(_ t:NSRect,_ bounds:NSRect,card:CGFloat)->Bool {bounds.maxX-t.maxX>=card+gap+8}
    // The smallest change that fits the card beside the window: never larger, moved only as far as needed.
    static func side(_ t:NSRect,_ bounds:NSRect,card:CGFloat)->NSRect {
        let w=min(t.width,max(320,bounds.width-margin*2-gap-card)), h=min(t.height,max(240,bounds.height-margin*2-head))
        let x=max(bounds.minX+margin,min(t.minX,bounds.maxX-margin-card-gap-w))
        let top=max(bounds.minY+margin+h,min(t.maxY,bounds.maxY-margin-head))
        return NSRect(x:x,y:top-h,width:w,height:h)
    }
}

private func ink(_ hex:UInt32,_ a:CGFloat=1)->CGColor {
    CGColor(srgbRed:CGFloat((hex>>16)&255)/255,green:CGFloat((hex>>8)&255)/255,blue:CGFloat(hex&255)/255,alpha:a)
}
private func rounded(_ r:NSRect,_ radius:CGFloat)->CGPath {CGPath(roundedRect:r,cornerWidth:min(radius,r.width/2),cornerHeight:min(radius,r.height/2),transform:nil)}
@MainActor private var calm:Bool {NSWorkspace.shared.accessibilityDisplayShouldReduceMotion}

// Click-through glow drawn only outside the chosen window.
@MainActor final class HaloRing:NSWindow {
    let root=CALayer(), aura=CAShapeLayer(), soft=CAShapeLayer(), line=CAShapeLayer(), cut=CAShapeLayer(), cometHost=CALayer(), comet=CAGradientLayer(), cometMask=CAShapeLayer()
    var sized=NSSize.zero
    init() {
        super.init(contentRect:.zero,styleMask:.borderless,backing:.buffered,defer:false)
        isOpaque=false;backgroundColor = .clear;hasShadow=false;ignoresMouseEvents=true;isReleasedWhenClosed=false
        collectionBehavior=[.canJoinAllSpaces,.fullScreenAuxiliary,.ignoresCycle];animationBehavior = .none
        let view=NSView();view.wantsLayer=true;view.layer=root;contentView=view
        aura.fillColor=nil;aura.strokeColor=ink(0x5b93ff,0.28);aura.lineWidth=12
        aura.shadowColor=ink(0x3f7dff);aura.shadowRadius=13;aura.shadowOpacity=0.9;aura.shadowOffset = .zero
        soft.fillColor=nil;soft.strokeColor=ink(0x6ea3ff);soft.lineWidth=4
        soft.shadowColor=ink(0x3f7dff);soft.shadowRadius=7;soft.shadowOpacity=1;soft.shadowOffset = .zero
        line.fillColor=nil;line.strokeColor=ink(0xffffff,0.96);line.lineWidth=1.5
        comet.type = .conic;comet.startPoint=CGPoint(x:0.5,y:0.5);comet.endPoint=CGPoint(x:0.5,y:0)
        comet.colors=[ink(0xffffff,0),ink(0xffffff,0),ink(0xffffff,1),ink(0xffffff,0)];comet.locations=[0,0.72,0.985,1]
        cometMask.fillColor=nil;cometMask.strokeColor=ink(0xffffff);cometMask.lineWidth=6
        cometMask.shadowColor=ink(0xffffff);cometMask.shadowRadius=5;cometMask.shadowOpacity=1;cometMask.shadowOffset = .zero
        cometHost.mask=cometMask;cometHost.addSublayer(comet);cometHost.opacity=0
        soft.opacity=0.68;aura.opacity=0.4;cut.fillRule = .evenOdd;root.mask=cut
        for l in [aura,soft,line,cometHost] {root.addSublayer(l)}
    }
    func place(_ target:NSRect) {
        let f=HaloGeo.ring(target)
        CATransaction.begin();CATransaction.setDisableActions(true)
        if frame != f {setFrame(f,display:false)}
        if sized != f.size {
            sized=f.size
            let bounds=NSRect(origin:.zero,size:f.size), inner=bounds.insetBy(dx:HaloGeo.glow,dy:HaloGeo.glow)
            for l in [root,aura,soft,line,cut,cometHost,cometMask] {l.frame=bounds}
            let hole=CGMutablePath();hole.addRect(bounds);hole.addPath(rounded(inner,14));cut.path=hole
            soft.path=rounded(inner.insetBy(dx:-2,dy:-2),16);aura.path=rounded(inner.insetBy(dx:-5,dy:-5),19)
            line.path=rounded(inner.insetBy(dx:-0.75,dy:-0.75),14.75)
            cometMask.path=rounded(inner.insetBy(dx:-2,dy:-2),16)
            let d=hypot(bounds.width,bounds.height)
            comet.bounds=NSRect(x:0,y:0,width:d,height:d);comet.position=CGPoint(x:bounds.midX,y:bounds.midY)
        }
        CATransaction.commit()
    }
    func appear() {
        orderFrontRegardless()
        guard !calm else {return}
        let fade=CABasicAnimation(keyPath:"opacity");fade.fromValue=0;fade.toValue=1;fade.duration=0.42
        fade.timingFunction=CAMediaTimingFunction(name:.easeOut);root.add(fade,forKey:"in")
        let bloom=CABasicAnimation(keyPath:"lineWidth");bloom.fromValue=14;bloom.toValue=4;bloom.duration=0.7
        bloom.timingFunction=CAMediaTimingFunction(controlPoints:0.2,0.8,0.2,1);soft.add(bloom,forKey:"bloom")
    }
    private(set) var listening=false
    func listen(_ on:Bool) {
        guard listening != on else {return}
        listening=on
        soft.removeAnimation(forKey:"breathe");aura.removeAnimation(forKey:"tide")
        soft.opacity=on ? 1:0.68;aura.opacity=on ? 1:0.4
        guard on && !calm else {return}
        let breathe=CABasicAnimation(keyPath:"shadowRadius");breathe.fromValue=7;breathe.toValue=4;breathe.duration=3.6
        breathe.autoreverses=true;breathe.repeatCount = .infinity;breathe.timingFunction=CAMediaTimingFunction(name:.easeInEaseOut)
        soft.add(breathe,forKey:"breathe")
        let tide=CABasicAnimation(keyPath:"opacity");tide.fromValue=1;tide.toValue=0.6;tide.duration=3.6;tide.autoreverses=true;tide.repeatCount = .infinity
        tide.timingFunction=CAMediaTimingFunction(name:.easeInEaseOut);aura.add(tide,forKey:"tide")

    }
    // One lap of light around the edge: attach, and a saved decision.
    func sweep(_ laps:Float=1) {
        guard !calm else {return}
        let spin=CABasicAnimation(keyPath:"transform.rotation.z");spin.fromValue=0;spin.toValue = -Double.pi*2*Double(laps)
        spin.duration=1.5*Double(laps);spin.timingFunction=CAMediaTimingFunction(controlPoints:0.45,0.05,0.25,1)
        comet.add(spin,forKey:"spin")
        let show=CAKeyframeAnimation(keyPath:"opacity");show.values=[0,0.95,0.95,0];show.keyTimes=[0,0.12,0.7,1];show.duration=spin.duration
        cometHost.add(show,forKey:"show")
    }
    func leave(_ done:@escaping()->Void) {
        if calm {orderOut(nil);done();return}
        CATransaction.begin();CATransaction.setCompletionBlock {[weak self] in self?.orderOut(nil);done()}
        let fade=CABasicAnimation(keyPath:"opacity");fade.fromValue=1;fade.toValue=0;fade.duration=0.28
        fade.fillMode = .forwards;fade.isRemovedOnCompletion=false;fade.timingFunction=CAMediaTimingFunction(name:.easeIn)
        root.add(fade,forKey:"out");CATransaction.commit()
    }
}

final class HaloPanel:NSPanel {
    override var canBecomeKey:Bool {keyable}
    var keyable=false
}
// The approved 3D Snowball, sitting on the window edge. Click shows or hides the panel, hover opens the controls.
@MainActor final class HaloBuddy:NSObject {
    static let side:CGFloat=104, cell:CGFloat=80
    let window=HaloPanel(contentRect:NSRect(x:0,y:0,width:HaloBuddy.side,height:HaloBuddy.side),styleMask:[.borderless,.nonactivatingPanel],backing:.buffered,defer:false)
    let body=CALayer(), sprite=CALayer(), ground=CAShapeLayer(), view=BuddyView()
    var pos=NSPoint.zero, goal=NSPoint.zero, angle:CGFloat=0, lean:CGFloat=0, scale:CGFloat=1, grow:CGFloat=1
    var hop:Double = -1, landed:Double = -1, hopFrom=NSPoint.zero
    var onHover:(Bool)->Void={_ in}, onClick:()->Void={}
    override init() {
        super.init()
        window.isOpaque=false;window.backgroundColor = .clear;window.hasShadow=false;window.isReleasedWhenClosed=false
        window.hidesOnDeactivate=false;window.collectionBehavior=[.canJoinAllSpaces,.fullScreenAuxiliary,.ignoresCycle];window.animationBehavior = .none
        view.frame=NSRect(x:0,y:0,width:HaloBuddy.side,height:HaloBuddy.side);view.wantsLayer=true;window.contentView=view
        view.buddy=self
        view.setAccessibilityRole(.button);view.setAccessibilityLabel("Snowball. Show or hide the panel")
        let c=HaloBuddy.cell, mid=HaloBuddy.side/2
        // Ball centre sits at (48,52) of each 96 px cell.
        body.bounds=NSRect(x:0,y:0,width:c,height:c);body.position=CGPoint(x:mid,y:mid);body.anchorPoint=CGPoint(x:0.5,y:1-52.0/96)
        sprite.frame=body.bounds;sprite.contentsGravity = .resize;sprite.minificationFilter = .trilinear;sprite.magnificationFilter = .trilinear
        if let source=CGImageSourceCreateWithURL(resources.appendingPathComponent("beats.webp") as CFURL,nil),let image=CGImageSourceCreateImageAtIndex(source,0,nil) {sprite.contents=image}
        sprite.contentsRect=HaloBuddy.rect(0)
        sprite.shadowColor=ink(0x0b1e46);sprite.shadowOpacity=0.3;sprite.shadowRadius=5;sprite.shadowOffset=CGSize(width:0,height:-3)
        ground.fillColor=ink(0x0b1e46,0.22);ground.path=CGPath(ellipseIn:NSRect(x:mid-17,y:mid-c*0.36,width:34,height:7),transform:nil)
        ground.shadowColor=ink(0x0b1e46);ground.shadowOpacity=0.5;ground.shadowRadius=3;ground.shadowOffset = .zero
        body.addSublayer(sprite);view.layer!.addSublayer(ground);view.layer!.addSublayer(body)
    }
    static func rect(_ i:Int)->CGRect {CGRect(x:CGFloat(i%15)/15,y:1-CGFloat(i/15+1)/12,width:1.0/15,height:1.0/12)}
    private(set) var lastBeat=""
    func beat(_ name:String) {
        lastBeat=name
        CATransaction.begin();CATransaction.setDisableActions(true)
        sprite.contentsRect=HaloBuddy.rect(name=="think" && !calm ? 109:0)
        CATransaction.commit()
        sprite.removeAnimation(forKey:"beat")
        guard let (first,last)=["Call":(0,59),"You":(59,99),"think":(99,109),"save":(99,179),"hello":(99,179)][name],!calm else {return}
        let a=CAKeyframeAnimation(keyPath:"contentsRect");a.calculationMode = .discrete
        a.values=(first...last).map {NSValue(rect:HaloBuddy.rect($0))}+[NSValue(rect:sprite.contentsRect)]
        a.duration=Double(last-first+1)/30;sprite.add(a,forKey:"beat")
    }
    func jump(from:NSPoint,to:NSPoint) {pos=from;hopFrom=from;goal=to;hop=calm ? -1:0;if calm {pos=to};apply()}
    // Called every display frame. Follows the edge with a little weight and rolls with the window.
    func step(_ dt:Double,velocity:CGFloat) {
        if hop>=0 {
            hop+=dt/0.5
            let t=min(1,hop), e=1-pow(1-t,3)
            pos=NSPoint(x:hopFrom.x+(goal.x-hopFrom.x)*e,y:hopFrom.y+(goal.y-hopFrom.y)*e+sin(Double.pi*t)*46)
            if t>=1 {hop = -1;landed=0;pos=goal}
        } else {
            pos.x+=(goal.x-pos.x)*0.62;pos.y+=(goal.y-pos.y)*0.62
            if abs(goal.x-pos.x)<0.3 && abs(goal.y-pos.y)<0.3 {pos=goal}
        }
        let want=calm ? 0:max(-0.5,min(0.5,-velocity/2600))
        lean+=(want-lean)*0.2
        if abs(lean)<0.002 {lean=0}
        angle=lean
        grow+=(scale-grow)*0.3
        apply()
        if landed>=0 {landed+=dt/0.34;if landed>=1 {landed = -1}}
    }
    func apply() {
        let side=HaloBuddy.side
        let origin=NSPoint(x:(pos.x-side/2).rounded(),y:(pos.y-side/2).rounded())
        if window.frame.origin != origin {window.setFrameOrigin(origin)}
        var squash:CGFloat=0
        if landed>=0 {squash=sin(Double.pi*landed)*0.13*(1-landed)*1.6}
        CATransaction.begin();CATransaction.setDisableActions(true)
        body.setAffineTransform(CGAffineTransform(rotationAngle:angle).scaledBy(x:grow*(1+squash*0.6),y:grow*(1-squash)))
        ground.opacity=hop>=0 ? Float(max(0.2,1-sin(Double.pi*min(1,hop)))):1
        CATransaction.commit()
    }
    func leave() {
        let fade=CABasicAnimation(keyPath:"opacity");fade.fromValue=1;fade.toValue=0;fade.duration=0.22
        fade.fillMode = .forwards;fade.isRemovedOnCompletion=false
        CATransaction.begin();CATransaction.setCompletionBlock {[window] in window.orderOut(nil)}
        view.layer!.add(fade,forKey:"out");CATransaction.commit()
    }
}
@MainActor final class BuddyView:NSView {
    weak var buddy:HaloBuddy?
    var area:NSTrackingArea?
    override func acceptsFirstMouse(for event:NSEvent?)->Bool {true}
    override func hitTest(_ point:NSPoint)->NSView? {
        let p=convert(point,from:superview)
        return hypot(p.x-bounds.midX,p.y-bounds.midY+2)<32 ? self:nil
    }
    override func updateTrackingAreas() {
        if let area {removeTrackingArea(area)}
        let a=NSTrackingArea(rect:bounds.insetBy(dx:20,dy:20),options:[.mouseEnteredAndExited,.activeAlways],owner:self,userInfo:nil)
        addTrackingArea(a);area=a
    }
    override func mouseEntered(with event:NSEvent) {buddy?.scale=1.08;buddy?.onHover(true)}
    override func mouseExited(with event:NSEvent) {buddy?.scale=1;buddy?.onHover(false)}
    override func mouseDown(with event:NSEvent) {buddy?.scale=0.9}
    override func mouseUp(with event:NSEvent) {
        buddy?.scale=1.08
        if hitTest(superview?.convert(event.locationInWindow,from:nil) ?? event.locationInWindow) != nil {buddy?.onClick()}
    }
    override func accessibilityPerformPress()->Bool {buddy?.onClick();return true}
}

// The controls that slide out beside Snowball on hover.
@MainActor final class HaloPill:NSObject {
    let window=HaloPanel(contentRect:NSRect(x:0,y:0,width:300,height:76),styleMask:[.borderless,.nonactivatingPanel],backing:.buffered,defer:false)
    let view=PillView(), card=CALayer(), dot=CALayer(), name=NSTextField(labelWithString:""), note=NSTextField(labelWithString:"")
    var buttons=[PillButton](), shown=false, anchor=NSPoint.zero
    var onHover:(Bool)->Void={_ in}
    override init() {
        super.init()
        window.isOpaque=false;window.backgroundColor = .clear;window.hasShadow=false;window.isReleasedWhenClosed=false
        window.hidesOnDeactivate=false;window.collectionBehavior=[.canJoinAllSpaces,.fullScreenAuxiliary,.ignoresCycle];window.animationBehavior = .none
        view.wantsLayer=true;view.pill=self;window.contentView=view;window.alphaValue=0
        card.backgroundColor=ink(0xfafcff);card.borderColor=ink(0xc4ccde);card.borderWidth=1;card.cornerRadius=19;card.cornerCurve = .continuous
        card.shadowColor=ink(0x0b1e46);card.shadowOpacity=0.2;card.shadowRadius=9;card.shadowOffset=CGSize(width:0,height:-4)
        dot.backgroundColor=ink(0x2457d6);dot.cornerRadius=3.5;dot.borderWidth=0
        view.layer!.addSublayer(card);view.layer!.addSublayer(dot)
        name.font = .systemFont(ofSize:13,weight:.semibold);name.textColor=NSColor(cgColor:ink(0x182139));name.lineBreakMode = .byTruncatingTail
        note.font = .systemFont(ofSize:12);note.textColor=NSColor(cgColor:ink(0x536078))
        view.addSubview(name);view.addSubview(note)
    }
    // (title, primary, action)
    func set(name title:String,note caption:String,actions:[(String,Bool,()->Void)]) {
        name.stringValue=title;note.stringValue=caption
        buttons.forEach {$0.removeFromSuperview()}
        buttons=actions.map {PillButton($0.0,primary:$0.1,action:$0.2)}
        buttons.forEach {view.addSubview($0)}
        let inset:CGFloat=20, h:CGFloat=38
        name.sizeToFit();note.sizeToFit()
        let nameWidth=min(name.frame.width,150)
        var x=inset+14
        dot.frame=NSRect(x:x,y:inset+h/2-3.5,width:7,height:7);x+=14
        name.frame=NSRect(x:x,y:inset+h/2-name.frame.height/2,width:nameWidth,height:name.frame.height);x+=nameWidth+7
        note.frame=NSRect(x:x,y:inset+h/2-note.frame.height/2-0.5,width:note.frame.width,height:note.frame.height);x+=note.frame.width+12
        for b in buttons {b.frame=NSRect(x:x,y:inset+5,width:b.fitted,height:h-10);x+=b.fitted+6}
        x+=0
        let size=NSSize(width:x-1+inset,height:h+inset*2)
        card.frame=NSRect(x:inset,y:inset,width:size.width-inset*2,height:h)
        window.setContentSize(size);view.frame=NSRect(origin:.zero,size:size)
        place(anchor);view.updateTrackingAreas()
    }
    // anchor = right edge and vertical centre of the visible card.
    func place(_ p:NSPoint) {
        anchor=p
        let f=window.frame, origin=NSPoint(x:(p.x-f.width+20).rounded(),y:(p.y-f.height/2).rounded())
        if f.origin != origin {window.setFrameOrigin(origin)}
    }
    func show(_ on:Bool) {
        guard on != shown else {return}
        shown=on
        if on {window.orderFrontRegardless()}
        NSAnimationContext.runAnimationGroup({c in
            c.duration=calm ? 0:on ? 0.2:0.14;c.timingFunction=CAMediaTimingFunction(name:on ? .easeOut:.easeIn)
            window.animator().alphaValue=on ? 1:0
        },completionHandler:{[weak self] in Task {@MainActor in if let self,!self.shown {self.window.orderOut(nil)}}})
        if on && !calm {
            let slide=CABasicAnimation(keyPath:"transform.translation.x");slide.fromValue=10;slide.toValue=0;slide.duration=0.26
            slide.timingFunction=CAMediaTimingFunction(controlPoints:0.2,0.8,0.2,1);view.layer!.add(slide,forKey:"slide")
        }
    }
}
@MainActor final class PillView:NSView {
    weak var pill:HaloPill?
    var area:NSTrackingArea?
    override func acceptsFirstMouse(for event:NSEvent?)->Bool {true}
    override func updateTrackingAreas() {
        if let area {removeTrackingArea(area)}
        let a=NSTrackingArea(rect:bounds.insetBy(dx:12,dy:12),options:[.mouseEnteredAndExited,.activeAlways],owner:self,userInfo:nil)
        addTrackingArea(a);area=a
    }
    override func mouseEntered(with event:NSEvent) {pill?.onHover(true)}
    override func mouseExited(with event:NSEvent) {pill?.onHover(false)}
}
@MainActor final class PillButton:NSButton {
    let run:()->Void
    let primary:Bool
    var fitted:CGFloat=0
    init(_ title:String,primary:Bool,action:@escaping()->Void) {
        run=action;self.primary=primary
        super.init(frame:.zero)
        isBordered=false;wantsLayer=true;layer!.cornerRadius=10;layer!.cornerCurve = .continuous
        layer!.backgroundColor=primary ? ink(0x2457d6):ink(0xe9eef8)
        attributedTitle=NSAttributedString(string:title,attributes:[.font:NSFont.systemFont(ofSize:13,weight:.medium),.foregroundColor:NSColor(cgColor:primary ? ink(0xffffff):ink(0x182139))!])
        fitted=ceil(attributedTitle.size().width)+24
        target=self;self.action=#selector(press);focusRingType = .none
    }
    required init?(coder:NSCoder) {fatalError()}
    override func acceptsFirstMouse(for event:NSEvent?)->Bool {true}
    @objc func press() {run()}
}

// Point at a window and click. Shows app names only.
@MainActor final class HaloPicker:NSObject {
    var windows=[HaloPanel](), hover:HaloWindow?
    let done:(HaloWindow?,NSPoint)->Void
    init(_ done:@escaping(HaloWindow?,NSPoint)->Void) {self.done=done}
    func begin() {
        let frames=HaloTest.bounds.map {[$0]} ?? NSScreen.screens.map {$0.frame}
        for f in frames {
            let w=HaloPanel(contentRect:f,styleMask:[.borderless,.nonactivatingPanel],backing:.buffered,defer:false)
            w.isOpaque=false;w.backgroundColor = .clear;w.hasShadow=false;w.isReleasedWhenClosed=false;w.level = .popUpMenu
            w.collectionBehavior=[.canJoinAllSpaces,.fullScreenAuxiliary,.ignoresCycle];w.animationBehavior = .none;w.keyable=true
            let v=PickerView(frame:NSRect(origin:.zero,size:f.size));v.picker=self;w.contentView=v
            w.acceptsMouseMovedEvents=true;w.alphaValue=0;w.orderFrontRegardless()
            NSAnimationContext.runAnimationGroup {c in c.duration=calm ? 0:0.22;w.animator().alphaValue=1}
            windows.append(w)
        }
        // Esc needs key focus. The proof run never takes focus from other apps.
        if proof==nil {windows.first?.makeKey()}
        point(NSEvent.mouseLocation)
    }
    func window(at p:NSPoint)->HaloWindow? {haloCandidates().first {$0.frame.contains(p)}}
    func point(_ p:NSPoint) {
        let w=window(at:p)
        if w?.id != hover?.id || w?.frame != hover?.frame {
            hover=w
            for pane in windows {(pane.contentView as? PickerView)?.show(w,origin:pane.frame.origin)}
        }
    }
    func choose(_ p:NSPoint) {
        point(p)
        guard let w=hover else {(windows.first?.contentView as? PickerView)?.nudge();return}
        end();done(w,p)
    }
    func cancel() {end();done(nil,.zero)}
    func end() {
        for w in windows {
            NSAnimationContext.runAnimationGroup({c in c.duration=calm ? 0:0.18;w.animator().alphaValue=0},completionHandler:{w.orderOut(nil)})
        }
        windows=[]
    }
}
@MainActor final class PickerView:NSView {
    weak var picker:HaloPicker?
    let dim=CAShapeLayer(), edge=CAShapeLayer(), chip=CALayer(), title=CATextLayer(), sub=CATextLayer(), hint=CALayer(), hintText=CATextLayer(), hintKey=CATextLayer()
    var area:NSTrackingArea?
    override init(frame:NSRect) {
        super.init(frame:frame);wantsLayer=true
        dim.fillRule = .evenOdd;dim.fillColor=ink(0x0b1736,0.26);dim.frame=bounds
        edge.fillColor=nil;edge.strokeColor=ink(0xffffff,0.96);edge.lineWidth=2;edge.frame=bounds
        edge.shadowColor=ink(0x4f8cff);edge.shadowRadius=10;edge.shadowOpacity=1;edge.shadowOffset = .zero
        for (l,size,weight,color) in [(title,17.0,NSFont.Weight.semibold,0x182139),(sub,13,.regular,0x536078),(hintText,14,.semibold,0x182139),(hintKey,13,.regular,0x536078)] as [(CATextLayer,Double,NSFont.Weight,UInt32)] {
            l.font=NSFont.systemFont(ofSize:size,weight:weight);l.fontSize=size;l.foregroundColor=ink(color);l.contentsScale=2;l.alignmentMode = .center;l.truncationMode = .end
            l.actions=["contents":NSNull(),"bounds":NSNull(),"position":NSNull()]
        }
        for card in [chip,hint] {
            card.backgroundColor=ink(0xfafcff);card.borderColor=ink(0xc4ccde);card.borderWidth=1;card.cornerCurve = .continuous
            card.shadowColor=ink(0x0b1e46);card.shadowOpacity=0.22;card.shadowRadius=10;card.shadowOffset=CGSize(width:0,height:-4)
        }
        chip.cornerRadius=18;hint.cornerRadius=20
        chip.addSublayer(title);chip.addSublayer(sub);hint.addSublayer(hintText);hint.addSublayer(hintKey)
        for l in [dim,edge,chip,hint] {layer!.addSublayer(l)}
        hintText.string="Choose your call window";hintKey.string="esc to cancel"
        let a=hintText.preferredFrameSize(), b=hintKey.preferredFrameSize(), w=a.width+b.width+52
        hint.frame=NSRect(x:(bounds.width-w)/2,y:bounds.height-74,width:w,height:40)
        hintText.frame=NSRect(x:20,y:(40-a.height)/2,width:a.width,height:a.height)
        hintKey.frame=NSRect(x:20+a.width+12,y:(40-b.height)/2-0.5,width:b.width,height:b.height)
        show(nil,origin:.zero)
    }
    required init?(coder:NSCoder) {fatalError()}
    var shown:NSRect?
    func show(_ w:HaloWindow?,origin:NSPoint) {
        let old=shown, before=(dim.path,edge.path)
        shown=w?.frame.offsetBy(dx:-origin.x,dy:-origin.y)
        CATransaction.begin();CATransaction.setAnimationDuration(calm ? 0:0.18)
        CATransaction.setAnimationTimingFunction(CAMediaTimingFunction(controlPoints:0.2,0.8,0.2,1))
        let all=CGMutablePath();all.addRect(bounds)
        if let w,let r=shown {
            all.addPath(rounded(r,14));edge.path=rounded(r.insetBy(dx:-1,dy:-1),15);edge.opacity=1
            if old != nil && !calm {
                // The cut-out slides from one window to the next.
                for (layer,from,to) in [(dim,before.0,all as CGPath),(edge,before.1,edge.path!)] {
                    let a=CABasicAnimation(keyPath:"path");a.fromValue=from;a.toValue=to;a.duration=0.18
                    a.timingFunction=CAMediaTimingFunction(controlPoints:0.2,0.8,0.2,1);layer.add(a,forKey:"move")
                }
            }
            let label=haloLabel(w)
            title.string=label.name;sub.string=label.browser ? "Whole window, not one tab":"Click to choose"
            let a=title.preferredFrameSize(), b=sub.preferredFrameSize(), width=min(max(a.width,b.width)+44,max(120,r.width-24))
            chip.bounds=NSRect(x:0,y:0,width:width,height:66);chip.position=CGPoint(x:r.midX,y:r.midY)
            title.frame=NSRect(x:12,y:33,width:width-24,height:a.height);sub.frame=NSRect(x:12,y:12,width:width-24,height:b.height)
            chip.opacity=1
        } else {edge.opacity=0;chip.opacity=0}
        dim.path=all
        CATransaction.commit()
    }
    func nudge() {
        let a=CAKeyframeAnimation(keyPath:"transform.translation.x");a.values=[0,-7,6,-3,0];a.duration=0.32;hint.add(a,forKey:"nudge")
    }
    override func acceptsFirstMouse(for event:NSEvent?)->Bool {true}
    override var acceptsFirstResponder:Bool {true}
    override func updateTrackingAreas() {
        if let area {removeTrackingArea(area)}
        let a=NSTrackingArea(rect:bounds,options:[.mouseMoved,.activeAlways,.cursorUpdate],owner:self,userInfo:nil)
        addTrackingArea(a);area=a
    }
    override func cursorUpdate(with event:NSEvent) {NSCursor.pointingHand.set()}
    override func mouseMoved(with event:NSEvent) {picker?.point(NSEvent.mouseLocation)}
    override func mouseDown(with event:NSEvent) {picker?.choose(window?.convertPoint(toScreen:event.locationInWindow) ?? NSEvent.mouseLocation)}
    override func rightMouseDown(with event:NSEvent) {picker?.cancel()}
    override func keyDown(with event:NSEvent) {if event.keyCode==53 {picker?.cancel()} else {super.keyDown(with:event)}}
    override func cancelOperation(_ sender:Any?) {picker?.cancel()}
}

@MainActor final class Halo:NSObject {
    enum Mode:String {case overlay,side}
    unowned let snow:Snow
    var target:HaloWindow
    let name:String, browser:Bool
    var mode=Mode.overlay, parked=false, resized=false, saved:NSRect?, floating:Bool?
    let ring=HaloRing(), buddy=HaloBuddy(), pill=HaloPill()
    var link:CADisplayLink?, timer:Timer?
    var home:NSPoint, offset=NSSize.zero, lastSet:NSPoint?
    var velocity:CGFloat=0, last=CACurrentMediaTime(), overBuddy=false, overPill=false, pinned=false, closing:DispatchWorkItem?
    var ticks=0, reorders=0, settle=30, spot=0
    init(_ snow:Snow,_ w:HaloWindow,from:NSPoint?) {
        self.snow=snow;target=w
        let label=haloLabel(w);name=label.name;browser=label.browser
        home=NSPoint(x:snow.panel.frame.maxX,y:snow.panel.frame.maxY)
        super.init()
        buddy.onHover={[weak self] on in self?.overBuddy=on;self?.hover()}
        pill.onHover={[weak self] on in self?.overPill=on;self?.hover()}
        buddy.onClick={[weak self] in self?.tap()}
        ring.place(w.frame);ring.appear()
        let p=HaloGeo.perch(w.frame,bounds(),side:false).center
        buddy.jump(from:from ?? NSPoint(x:p.x,y:p.y+30),to:p)
        buddy.window.orderFrontRegardless();buddy.beat("hello")
        syncAudio();layout();order()
        if let screen=NSScreen.main {
            let l=screen.displayLink(target:self,selector:#selector(frame(_:)));l.add(to:.main,forMode:.common);link=l
        }
    }
    func bounds()->NSRect {
        if let b=HaloTest.bounds {return b}
        let mid=NSPoint(x:target.frame.midX,y:target.frame.midY)
        return (NSScreen.screens.first {$0.frame.contains(mid)} ?? NSScreen.main ?? NSScreen.screens[0]).visibleFrame
    }
    var card:NSSize {NSSize(width:snow.panel.frame.width-HaloGeo.pad*2,height:snow.panel.frame.height-HaloGeo.pad*2)}
    @objc func frame(_ l:CADisplayLink) {step()}
    func step() {
        let now=CACurrentMediaTime(), dt=max(0.001,min(0.1,now-last));last=now;ticks+=1
        guard let w=haloWindow(target.id),w.pid==target.pid else {snow.haloRelease("lost");return}
        if !w.onscreen {
            if !parked {park()}
            return
        }
        if parked {unpark()}
        let dx=w.frame.midX-target.frame.midX
        velocity+=(dx/dt-velocity)*0.35
        if abs(velocity)<4 {velocity=0}
        let changed = w.frame != target.frame
        let widthChanged = w.frame.width != target.frame.width
        target=w
        if changed {
            snow.layoutSurfaces()
            if widthChanged && mode == .overlay {snow.haloState()}
        }
        layout()
        buddy.step(dt,velocity:velocity)
        order()
    }
    func layout() {
        let b=bounds()
        ring.place(target.frame)
        let perch=HaloGeo.perch(target.frame,b,side:mode == .side)
        buddy.goal=perch.center
        // Keep all actions reachable even at the left edge of a small display.
        let width=pill.window.frame.width-40
        let right=min(b.maxX-8,max(b.minX+width+8,buddy.pos.x-36))
        let lower=right>buddy.pos.x-32
        let y=buddy.pos.y+(lower ? -62:perch.inside ? 0:8)
        pill.place(NSPoint(x:right,y:min(b.maxY-20,max(b.minY+20,y))))
        let panel=snow.panel
        guard panel.isVisible else {lastSet=nil;return}
        let top=NSPoint(x:panel.frame.maxX,y:panel.frame.maxY)
        // A drag of the panel itself becomes its offset from the window.
        if let lastSet,spot==1,hypot(top.x-lastSet.x,top.y-lastSet.y)>0.5 {
            offset.width+=top.x-lastSet.x;offset.height+=top.y-lastSet.y
        }
        let onTop=mode == .overlay && HaloGeo.fits(target.frame,card:card), aside=mode == .side || HaloGeo.room(target.frame,b,card:card.width)
        let kind=onTop ? 1:aside ? 2:3
        if kind != spot {if spot != 0 {settle=30};spot=kind}
        let corner=onTop ? HaloGeo.overlay(target.frame,b,card:card,inside:perch.inside,offset:offset):aside ? HaloGeo.beside(target.frame,b,card:card):NSPoint(x:home.x-HaloGeo.pad,y:home.y-HaloGeo.pad)
        let want=NSPoint(x:(corner.x+HaloGeo.pad).rounded(),y:(corner.y+HaloGeo.pad).rounded())
        // After attaching or changing mode the panel eases into place. While following a drag it stays locked on.
        var next=want
        if settle>0 && !calm {
            settle-=1
            next=NSPoint(x:(top.x+(want.x-top.x)*0.24).rounded(),y:(top.y+(want.y-top.y)*0.24).rounded())
            if hypot(next.x-want.x,next.y-want.y)<1.5 {next=want;settle=0}
        }
        if hypot(top.x-next.x,top.y-next.y)>0.5 {panel.setFrameOrigin(NSPoint(x:next.x-panel.frame.width,y:next.y-panel.frame.height))}
        lastSet=next
    }
    var ours:[NSWindow] {([ring]+snow.surfaces.values.map{$0.panel}+[snow.panel,pill.window,buddy.window]).filter {$0.isVisible}}
    // Stay with the call window in the stack. Float only while it is the front window,
    // so nothing of Snowball sits on top of an unrelated window that covers the call.
    func order() {
        let mine=ours, ids=Set(mine.map {CGWindowID($0.windowNumber)})
        let list=haloWindows([.optionOnScreenOnly,.excludeDesktopElements])
        var front:CGWindowID?, seen=0, between=false
        for w in list {
            if ids.contains(w.id) {seen+=1;continue}
            if w.id==target.id {if front==nil {front=w.id};break}
            guard haloInScope(w),w.layer==target.layer else {continue}
            if front==nil {front=w.id}
            if seen>0 {between=true}
        }
        let top=front==target.id
        if top {
            if floating != true || mine.contains(where:{$0.level != .floating}) {
                floating=true;reorders+=1
                for w in mine {w.level = .floating;w.orderFrontRegardless()}
            }
        } else if floating != false || seen<mine.count || between {
            floating=false;reorders+=1
            var below=Int(target.id)
            for w in mine {w.level = .normal;w.order(.above,relativeTo:below);below=w.windowNumber}
        }
    }
    func park() {
        parked=true;floating=nil
        ring.orderOut(nil);buddy.window.orderOut(nil);pill.show(false)
        let p=snow.panel;p.level = .floating
        if p.isVisible {p.setFrameOrigin(NSPoint(x:home.x-p.frame.width,y:home.y-p.frame.height))}
        lastSet=nil;snow.layoutSurfaces();snow.haloState()
    }
    func unpark() {
        parked=false
        ring.orderFrontRegardless();buddy.window.orderFrontRegardless();settle=30
        snow.layoutSurfaces();snow.haloState()
    }
    func hover() {
        closing?.cancel()
        if overBuddy || overPill || pinned {pill.show(true);order();return}
        let work=DispatchWorkItem {[weak self] in self?.pill.show(false)}
        closing=work;DispatchQueue.main.asyncAfter(deadline:.now()+0.55,execute:work)
    }
    func tap() {
        if snow.panel.isVisible {snow.hide()} else {snow.show();lastSet=nil;settle=0}
        buddy.beat("You");layout();order()
    }
    func syncAudio() {
        ring.listen(!snow.audioInputs.isEmpty);controls()
    }
    func controls(_ warning:String="") {
        let live=ring.listening ? "Listening":snow.visual != nil ? "Capture on":"Not recording"
        var actions=[(String,Bool,()->Void)]()
        if mode == .side {actions.append((resized ? "Restore window":"On top",true,{[weak self] in self?.set(.overlay)}))}
        else {actions.append(("Side by side",false,{[weak self] in self?.set(.side)}))}
        actions.append(("Release",false,{[weak self] in self?.snow.haloRelease("")}))
        pill.set(name:name,note:warning.isEmpty ? live:warning,actions:actions)
    }
    // Moves one window: ours directly, another app's only with Accessibility already granted.
    func mover()->((NSRect)->Bool)? {
        if target.pid==ProcessInfo.processInfo.processIdentifier {
            guard let w=NSApp.windows.first(where:{$0.windowNumber==Int(target.id)}) else {return nil}
            return {r in
                NSAnimationContext.runAnimationGroup {c in
                    c.duration=calm ? 0:0.42;c.timingFunction=CAMediaTimingFunction(controlPoints:0.3,0,0.2,1)
                    w.animator().setFrame(r,display:true)
                }
                return true
            }
        }
        guard AXIsProcessTrusted(),let current=haloWindow(target.id),current.pid==target.pid else {return nil}
        target=current
        guard let element=axWindow() else {return nil}
        return {r in
            let top=NSScreen.screens.first?.frame.height ?? 0
            var p=CGPoint(x:r.minX,y:top-r.maxY), s=CGSize(width:r.width,height:r.height)
            guard let pv=AXValueCreate(.cgPoint,&p),let sv=AXValueCreate(.cgSize,&s) else {return false}
            guard haloWindow(self.target.id)?.pid==self.target.pid else {return false}
            var canMove=DarwinBoolean(false),canSize=DarwinBoolean(false)
            guard AXUIElementIsAttributeSettable(element,kAXPositionAttribute as CFString,&canMove) == .success,
                  AXUIElementIsAttributeSettable(element,kAXSizeAttribute as CFString,&canSize) == .success,
                  canMove.boolValue,canSize.boolValue else {return false}
            let a=AXUIElementSetAttributeValue(element,kAXPositionAttribute as CFString,pv)
            let b=AXUIElementSetAttributeValue(element,kAXSizeAttribute as CFString,sv)
            _=AXUIElementSetAttributeValue(element,kAXPositionAttribute as CFString,pv)
            return a == .success && b == .success
        }
    }
    // The one Accessibility window whose frame matches the chosen window. Ambiguous means no.
    func axWindow()->AXUIElement? {
        var value:CFTypeRef?
        guard AXUIElementCopyAttributeValue(AXUIElementCreateApplication(target.pid),kAXWindowsAttribute as CFString,&value) == .success,let list=value as? [AXUIElement] else {return nil}
        let top=NSScreen.screens.first?.frame.height ?? 0, f=target.frame
        let hits=list.filter {w in
            var p:CFTypeRef?, s:CFTypeRef?
            guard AXUIElementCopyAttributeValue(w,kAXPositionAttribute as CFString,&p) == .success,AXUIElementCopyAttributeValue(w,kAXSizeAttribute as CFString,&s) == .success,
                  let p,let s,CFGetTypeID(p)==AXValueGetTypeID(),CFGetTypeID(s)==AXValueGetTypeID() else {return false}
            var point=CGPoint.zero, size=CGSize.zero
            AXValueGetValue(p as! AXValue,.cgPoint,&point);AXValueGetValue(s as! AXValue,.cgSize,&size)
            return abs(point.x-f.minX)<2 && abs(point.y-(top-f.maxY))<2 && abs(size.width-f.width)<2 && abs(size.height-f.height)<2
        }
        return hits.count==1 ? hits[0]:nil
    }
    func set(_ next:Mode) {
        var note=""
        if next == .side && mode != .side {
            if !snow.panel.isVisible {snow.show()}
            let before=target.frame, fit=HaloGeo.side(before,bounds(),card:card.width)
            if abs(fit.minX-before.minX)<1 && abs(fit.minY-before.minY)<1 && abs(fit.width-before.width)<1 && abs(fit.height-before.height)<1 {
                mode = .side;resized=false
            } else if let move=mover() {
                if move(fit) {saved=before;resized=true;mode = .side}
                else {_=move(before);note="That window can’t be resized. Snowball will stay on top of it."}
            } else {
                note="No room beside this window. Making room needs Accessibility access, so Snowball will stay on top of it."
            }
        } else if next == .overlay && mode == .side {
            guard restore() else {
                controls("Restore failed");snow.haloState("Couldn’t restore this window. Try Restore window again.")
                return
            }
            mode = .overlay
        }
        offset = .zero;lastSet=nil;settle=30
        controls(note.isEmpty ? "":AXIsProcessTrusted() ? "Can’t resize":"Needs Accessibility")
        layout();snow.layoutSurfaces();snow.haloState(note)
        if mode == .side {ring.sweep()}
    }
    @discardableResult func restore()->Bool {
        if resized {
            guard let saved,let move=mover(),move(saved) else {return false}
        }
        resized=false;saved=nil;return true
    }
    func stop(restoring:Bool) {
        link?.invalidate();link=nil;closing?.cancel()
        if restoring && !restore() {snow.emit("notice","Couldn’t restore the original window size.")}
        pill.show(false);buddy.leave();ring.leave {}
    }
}

@MainActor extension Snow {
    func haloCommand(_ d:[String:Any]) {
        switch d["action"] as? String ?? "" {
        case "pick":haloPick()
        case "cancel":haloPicker?.cancel()
        case "overlay":halo?.set(.overlay)
        case "side":halo?.set(.side)
        case "release":haloRelease("")
        case "beat":
            if let b=d["beat"] as? String {halo?.buddy.beat(b);if b=="save" {halo?.ring.sweep()}}
        case "allow":
            // Only on an explicit click, never in a proof run.
            guard proof==nil else {return}
            _=AXIsProcessTrustedWithOptions(["AXTrustedCheckOptionPrompt":true] as CFDictionary)
        default:haloState()
        }
    }
    func haloPick() {
        guard haloPicker==nil else {return}
        // The panel steps aside so every window can be seen, then comes back.
        let open=panel.isVisible
        if open {hide()}
        let picker=HaloPicker {[weak self] w,p in
            haloPicker=nil
            if open {self?.show()}
            if let w {self?.haloAttach(w,from:p)} else {self?.haloState()}
        }
        haloPicker=picker;picker.begin();haloState()
    }
    func haloAttach(_ w:HaloWindow,from:NSPoint?=nil) {
        if halo != nil {haloRelease("",quiet:true)}
        halo=Halo(self,w,from:from);layoutSurfaces()
        haloState()
    }
    func haloRelease(_ why:String,quiet:Bool=false) {
        guard let h=halo else {return}
        halo=nil
        h.stop(restoring:why != "lost")
        for s in surfaces.values {s.panel.level = .floating}
        layoutSurfaces()
        panel.level = .floating
        let back=NSRect(x:h.home.x-panel.frame.width,y:h.home.y-panel.frame.height,width:panel.frame.width,height:panel.frame.height)
        if panel.isVisible && !h.parked && !calm {
            NSAnimationContext.runAnimationGroup {c in
                c.duration=0.32;c.timingFunction=CAMediaTimingFunction(controlPoints:0.3,0,0.2,1)
                panel.animator().setFrame(back,display:true)
            }
        } else {panel.setFrame(back,display:true)}
        if !quiet {haloState(why=="lost" ? h.name+" closed. Snowball is back in its corner.":"")}
    }
    func haloState(_ note:String="") {
        var d:[String:Any]=["state":"off","note":note,"trusted":AXIsProcessTrusted()]
        if haloPicker != nil {d["state"]="picking"}
        else if let h=halo {
            d["width"]=Int(h.target.frame.width);d["state"]=h.parked ? "parked":"on";d["app"]=h.name;d["mode"]=h.mode.rawValue;d["resized"]=h.resized;d["browser"]=h.browser
        }
        HaloTest.log("state "+(d["state"] as? String ?? "")+" "+(d["mode"] as? String ?? "")+" "+note)
        emit("halo",d)
    }
}
