// Prints every line of text macOS Vision finds in an image, one per line:
// x0 <tab> y0 <tab> x1 <tab> y1 <tab> text   (0-1, origin top left)
import AppKit
import Vision

let img = NSImage(contentsOfFile: CommandLine.arguments[1])!
let cg = img.cgImage(forProposedRect: nil, context: nil, hints: nil)!
let req = VNRecognizeTextRequest()
req.recognitionLevel = .accurate
req.usesLanguageCorrection = false  // figures, not words
try! VNImageRequestHandler(cgImage: cg).perform([req])
for o in req.results ?? [] {
  let b = o.boundingBox
  let t = o.topCandidates(1).first?.string ?? ""
  print(String(format: "%.5f\t%.5f\t%.5f\t%.5f\t", b.minX, 1 - b.maxY, b.maxX, 1 - b.minY) + t)
}
