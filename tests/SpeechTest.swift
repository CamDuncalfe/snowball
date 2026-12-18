import AVFoundation
import Foundation
@main struct Test {
 static func main() async throws {
    let a = Line(), b = Line()
    try await a.start({print("Mic:",$0)},error:{print($0)})
    try await b.start({print("Call:",$0)},error:{print($0)})
    for (i,line) in [a,b].enumerated(){
      let f = try AVAudioFile(forReading:URL(fileURLWithPath:CommandLine.arguments[i+1]))
      let p = AVAudioPCMBuffer(pcmFormat:f.processingFormat,frameCapacity:2048)!
      while f.framePosition < f.length {try f.read(into:p);line.push(p)}
    }
    await a.finish();await b.finish()
 }
}
