import AppKit
import AVFoundation
import EventKit
import Speech
import ScreenCaptureKit

extension Snow {
    func requestPermissions() async {
        if AVCaptureDevice.authorizationStatus(for:.audio) == .notDetermined {_ = await AVCaptureDevice.requestAccess(for:.audio)}
        if EKEventStore.authorizationStatus(for:.event) == .notDetermined {_ = try? await events.requestFullAccessToEvents()}
        if !CGPreflightScreenCaptureAccess(){_ = CGRequestScreenCaptureAccess()}
        let missing=[AVCaptureDevice.authorizationStatus(for:.audio) == .authorized ? nil:"Microphone",EKEventStore.authorizationStatus(for:.event) == .fullAccess ? nil:"Calendars", CGPreflightScreenCaptureAccess() ? nil:"Screen & System Audio Recording"].compactMap{$0}
        emit("notice",missing.isEmpty ? "Permissions ready.":"Enable in Privacy & Security: "+missing.joined(separator:", ")+". Then reopen Snowball.")
    }
    // Explicit setup only. Never start a stream or collect meeting content here.
    func setupCheck(_ request:Bool) async {
        func report(_ text:String){print(text);fflush(stdout)}
        func permissions(){
            report("mic=\(AVCaptureDevice.authorizationStatus(for:.audio).rawValue) screen=\(CGPreflightScreenCaptureAccess()) calendar=\(EKEventStore.authorizationStatus(for:.event).rawValue) speech=\(SpeechTranscriber.isAvailable)")
        }
        permissions()
        if request {
            if AVCaptureDevice.authorizationStatus(for:.audio) == .notDetermined {
                report("Requesting microphone");_ = await AVCaptureDevice.requestAccess(for:.audio)
            }
            if EKEventStore.authorizationStatus(for:.event) == .notDetermined {
                report("Requesting calendar");_ = try? await events.requestFullAccessToEvents()
            }
            if !CGPreflightScreenCaptureAccess(){report("Requesting screen and system audio");_ = CGRequestScreenCaptureAccess()}
            permissions()
        }
        if EKEventStore.authorizationStatus(for:.event) == .fullAccess {
            report("Calendar sources available: \(events.calendars(for:.event).count)")
        }
        do {
            let folder=archive.base.appendingPathComponent(".check-"+UUID().uuidString)
            try privateFolder(folder)
            defer{try? FileManager.default.removeItem(at:folder)}
            let url=folder.appendingPathComponent("probe")
            let nonce=Data(UUID().uuidString.utf8)
            try archive.seal(nonce,to:url)
            let second=Archive(nil)
            guard try second.open(url)==nonce else {throw CaptureIssue.failed("Keychain mismatch")}
            report("PASS encrypted write and reopen with Keychain")
        }catch{report("ERROR "+error.localizedDescription)}
        app.terminate(nil)
    }
}
