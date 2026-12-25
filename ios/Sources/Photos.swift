import SwiftUI
import UIKit
import Vision
import CoreImage.CIFilterBuiltins

/// Shows a closet photo from disk, kept in memory while it's in use.
struct ClosetPhoto: View {
    @Environment(ClosetStore.self) private var store
    let name: String?
    private static let cache = NSCache<NSString, UIImage>()

    var body: some View {
        if let name, let image = load(name) {
            Image(uiImage: image).resizable().scaledToFit()
        } else {
            Image(systemName: "tshirt").resizable().scaledToFit().foregroundStyle(.tertiary).padding()
        }
    }

    private func load(_ name: String) -> UIImage? {
        let key = store.photoURL(name).path as NSString
        if let hit = Self.cache.object(forKey: key) { return hit }
        guard let image = UIImage(contentsOfFile: key as String) else { return nil }
        Self.cache.setObject(image, forKey: key)
        return image
    }
}

enum PhotoPrep {
    /// Shrinks a photo and turns it upright.
    nonisolated static func shrink(_ image: UIImage, to side: CGFloat = 1200) -> UIImage {
        let scale = min(1, side / max(image.size.width, image.size.height))
        let size = CGSize(width: image.size.width * scale, height: image.size.height * scale)
        let format = UIGraphicsImageRendererFormat()
        format.scale = 1
        format.opaque = true
        return UIGraphicsImageRenderer(size: size, format: format).image { _ in image.draw(in: CGRect(origin: .zero, size: size)) }
    }

    /// Lifts the garment onto white. Returns nil if iOS can't find one.
    nonisolated static func cutOut(_ image: UIImage) async -> UIImage? {
        guard let cg = image.cgImage else { return nil }
        let request = VNGenerateForegroundInstanceMaskRequest(), handler = VNImageRequestHandler(cgImage: cg)
        guard (try? handler.perform([request])) != nil, let found = request.results?.first,
              let buffer = try? found.generateMaskedImage(ofInstances: found.allInstances, from: handler, croppedToInstancesExtent: true)
        else { return nil }
        let cut = CIImage(cvPixelBuffer: buffer), pad = max(cut.extent.width, cut.extent.height) * 0.04
        let frame = cut.extent.insetBy(dx: -pad, dy: -pad)
        let whole = cut.composited(over: CIImage(color: .white).cropped(to: frame))
        return CIContext().createCGImage(whole, from: frame).map { UIImage(cgImage: $0) }
    }
}

struct Camera: UIViewControllerRepresentable {
    let done: (UIImage?) -> Void
    func makeUIViewController(context: Context) -> UIImagePickerController {
        let picker = UIImagePickerController()
        picker.sourceType = .camera
        picker.delegate = context.coordinator
        return picker
    }
    func updateUIViewController(_: UIImagePickerController, context: Context) {}
    func makeCoordinator() -> Coordinator { Coordinator(done) }
    final class Coordinator: NSObject, UIImagePickerControllerDelegate, UINavigationControllerDelegate {
        let done: (UIImage?) -> Void
        init(_ done: @escaping (UIImage?) -> Void) { self.done = done }
        func imagePickerController(_: UIImagePickerController, didFinishPickingMediaWithInfo info: [UIImagePickerController.InfoKey: Any]) { done(info[.originalImage] as? UIImage) }
        func imagePickerControllerDidCancel(_: UIImagePickerController) { done(nil) }
    }
}
