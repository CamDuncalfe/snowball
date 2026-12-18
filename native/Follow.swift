import AppKit
import CoreAudio
import EventKit
import AVFoundation
// Only a dedicated conferencing process can trigger unattended capture.
func activeConference(_ bundle:String)->Int? {
    let system=AudioObjectID(kAudioObjectSystemObject)
    var address=AudioObjectPropertyAddress(mSelector:kAudioHardwarePropertyProcessObjectList,mScope:kAudioObjectPropertyScopeGlobal,mElement:kAudioObjectPropertyElementMain)
    var n:UInt32=0
    guard AudioObjectGetPropertyDataSize(system,&address,0,nil,&n)==noErr,n>0 else{return nil}
    var list=[AudioObjectID](repeating:0,count:Int(n)/4)
    guard AudioObjectGetPropertyData(system,&address,0,nil,&n,&list)==noErr else{return nil}
    func get(_ id:AudioObjectID,_ selector:AudioObjectPropertySelector)->UInt32{
        var a=AudioObjectPropertyAddress(mSelector:selector,mScope:kAudioObjectPropertyScopeGlobal,mElement:kAudioObjectPropertyElementMain)
        var x:UInt32=0,l:UInt32=4
        return AudioObjectGetPropertyData(id,&a,0,nil,&l,&x)==noErr ? x:0
    }
    for id in list where get(id,kAudioProcessPropertyIsRunningInput)>0 {
        let pid=get(id,kAudioProcessPropertyPID)
        if let a=NSRunningApplication(processIdentifier:Int32(bitPattern:pid)),a.bundleIdentifier==bundle {return Int(pid)}
    }
    return nil
}
func inviteDetails(_ e:EKEvent,_ now:Date)->Record {
    let info=[e.url?.absoluteString,e.location,e.notes].compactMap{$0}.joined(separator:" ")
    let detector=try? NSDataDetector(types:NSTextCheckingResult.CheckingType.link.rawValue)
    let link=detector?.matches(in:info,range:NSRange(info.startIndex...,in:info)).compactMap{$0.url}.first{url in
        guard url.scheme=="https",let host=url.host?.lowercased() else{return false}
        return ["zoom.us","teams.microsoft.com","teams.live.com","meet.google.com"].contains(where:{host==$0 || host.hasSuffix("."+$0)})
    }
    return ["start":e.startDate.timeIntervalSince1970*1000,"title":e.title ?? "Meeting","time":e.startDate.formatted(date:.abbreviated,time:.shortened),"notes":String((e.notes ?? "").prefix(5000)),"minutes":max(1,Int(e.endDate.timeIntervalSince(max(e.startDate,now))/60)),"people":(e.attendees ?? []).compactMap{$0.name},"join":link?.absoluteString ?? "","event":e.calendarItemIdentifier+String(e.startDate.timeIntervalSince1970)]
}
@MainActor extension Snow {
    func follow(){
        if running {
            guard let bundle=watch else{return}
            if activeConference(bundle) != nil {silentSince=nil}
            else if let since=silentSince {
                if Date().timeIntervalSince(since)>50 {watch=nil;emit("autoEnd")}
            } else {silentSince=Date()}
            return
        }
        let configured=UserDefaults.standard.string(forKey:"follow") ?? ""
        guard ready,!configured.isEmpty,AVCaptureDevice.authorizationStatus(for:.audio) == .authorized,CGPreflightScreenCaptureAccess(),EKEventStore.authorizationStatus(for:.event) == .fullAccess else{return}
        let now=Date()
        let items=events.events(matching:events.predicateForEvents(withStart:now.addingTimeInterval(-3600),end:now.addingTimeInterval(300),calendars:nil)).filter{!$0.isAllDay && $0.endDate>now && $0.status != .canceled && !($0.attendees ?? []).contains(where:{$0.isCurrentUser && $0.participantStatus == .declined})}
        let defaults=UserDefaults.standard
        
        let matches=items.filter { e in
            let info=inviteDetails(e,now)
            guard let link=info["join"] as? String,let host=URL(string:link)?.host, e.startDate.timeIntervalSince(now) > -900, e.startDate.timeIntervalSince(now)<120,
            !(e.title ?? "").lowercased().contains("private"),!(e.notes ?? "").lowercased().contains("do not record") else {return false}
            return (configured=="us.zoom.xos" && (host=="zoom.us" || host.hasSuffix(".zoom.us"))) || (configured=="com.microsoft.teams2" && host=="teams.microsoft.com")
        }
        if matches.count==1,let e=matches.first,let pid=activeConference(configured) {
            var info=inviteDetails(e,now)
            if let id=info["event"] as? String,defaults.string(forKey:"lastEvent") != id {
                info["app"]=pid;info["bundle"]=configured;emit("autoStart",info)
            }
        }
    }
}
