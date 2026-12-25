// Cuts the main garment out of each photo onto white. Usage: cutout OUTDIR file...
import Foundation
import Vision
import CoreImage
import CoreImage.CIFilterBuiltins
let out = URL(fileURLWithPath: CommandLine.arguments[1])
let ctx = CIContext()
for path in CommandLine.arguments.dropFirst(2) {
    let url = URL(fileURLWithPath: path)
    do {
        let handler = VNImageRequestHandler(url: url)
        let request = VNGenerateForegroundInstanceMaskRequest()
        try handler.perform([request])
        guard let r = request.results?.first else { print("none", url.lastPathComponent); continue }
        let buffer = try r.generateMaskedImage(ofInstances: r.allInstances, from: handler, croppedToInstancesExtent: true)
        let cut = CIImage(cvPixelBuffer: buffer)
        let e = cut.extent, pad = max(e.width, e.height) * 0.04
        let canvas = e.insetBy(dx: -pad, dy: -pad)
        let img = cut.composited(over: CIImage(color: .white).cropped(to: canvas))
        let cg = ctx.createCGImage(img, from: canvas)!
        let dest = CGImageDestinationCreateWithURL(out.appendingPathComponent(url.lastPathComponent) as CFURL, "public.jpeg" as CFString, 1, nil)!
        CGImageDestinationAddImage(dest, cg, [kCGImageDestinationLossyCompressionQuality: 0.86] as CFDictionary)
        CGImageDestinationFinalize(dest)
        print("ok", url.lastPathComponent, r.allInstances.count)
    } catch { print("fail", url.lastPathComponent, error.localizedDescription) }
}
