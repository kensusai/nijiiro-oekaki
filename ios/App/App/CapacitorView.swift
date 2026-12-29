import SwiftUI
import Capacitor
import Photos

public struct CapacitorView: UIViewControllerRepresentable {
    public func makeUIViewController(context: Context) -> CAPBridgeViewController {
        AppBridgeViewController()
    }

    public func updateUIViewController(_ vc: CAPBridgeViewController, context: Context) {}
}

/// Adds the app's own plugins to the bridge. They live in this file because it is already part
/// of the Xcode target; a new file would have to be added to the project by hand.
class AppBridgeViewController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(GalleryPlugin())
    }
}

/// Saves pictures and videos to the photo library. Asks only for permission to add, never to read.
/// The Android counterpart is GalleryPlugin.java; the web side is src/platform/photos.ts.
@objc(GalleryPlugin)
class GalleryPlugin: CAPPlugin, CAPBridgedPlugin {
    let identifier = "GalleryPlugin"
    let jsName = "Gallery"
    let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "saveImage", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "saveVideo", returnType: CAPPluginReturnPromise)
    ]

    /// Expects `base64` (PNG bytes).
    @objc func saveImage(_ call: CAPPluginCall) {
        guard let base64 = call.getString("base64"), let data = Data(base64Encoded: base64) else {
            call.reject("base64 is required")
            return
        }
        add(call) { request in
            request.addResource(with: .photo, data: data, options: nil)
        }
    }

    /// Expects `base64` (video bytes), `name` (file name with extension) and `mimeType`.
    @objc func saveVideo(_ call: CAPPluginCall) {
        guard let base64 = call.getString("base64"), let data = Data(base64Encoded: base64),
              let name = call.getString("name") else {
            call.reject("base64 and name are required")
            return
        }
        // The photo library plays MP4 but not WebM.
        guard call.getString("mimeType") == "video/mp4" else {
            call.unavailable("Only MP4 video can be saved")
            return
        }
        // The library takes videos from a file, not from memory.
        let file = FileManager.default.temporaryDirectory.appendingPathComponent(name)
        do {
            try data.write(to: file)
        } catch {
            call.reject("The video could not be prepared", nil, error)
            return
        }
        add(call, cleanup: { try? FileManager.default.removeItem(at: file) }) { request in
            request.addResource(with: .video, fileURL: file, options: nil)
        }
    }

    private func add(
        _ call: CAPPluginCall,
        cleanup: @escaping () -> Void = {},
        _ fill: @escaping (PHAssetCreationRequest) -> Void
    ) {
        PHPhotoLibrary.requestAuthorization(for: .addOnly) { status in
            guard status == .authorized || status == .limited else {
                cleanup()
                call.reject("Adding to the photo library is not allowed", "DENIED")
                return
            }
            PHPhotoLibrary.shared().performChanges({
                fill(PHAssetCreationRequest.forAsset())
            }, completionHandler: { saved, error in
                cleanup()
                if saved {
                    call.resolve()
                } else {
                    call.reject("The photo library did not take the file", nil, error)
                }
            })
        }
    }
}
