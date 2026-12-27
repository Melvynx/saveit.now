/*!
 * Native module created for Expo Share Intent (https://github.com/achorein/expo-share-intent)
 * Collect every attachment, persist once (URL first), then wake the host app.
 */
import MobileCoreServices
import Photos
import Social
import UIKit
import UniformTypeIdentifiers

class ShareViewController: UIViewController {
  let hostAppGroupIdentifier = "group.now.saveit.saveitapp"
  let shareProtocol = "saveit"
  let sharedKey = "saveitShareKey"
  var sharedMedia: [SharedMediaFile] = []
  var sharedWebUrl: [WebUrl] = []
  var sharedText: [String] = []
  let imageContentType: String = UTType.image.identifier
  let videoContentType: String = UTType.movie.identifier
  let textContentType: String = UTType.text.identifier
  let urlContentType: String = UTType.url.identifier
  let propertyListType: String = UTType.propertyList.identifier
  let fileURLType: String = UTType.fileURL.identifier
  let pkpassContentType: String = "com.apple.pkpass"
  let pdfContentType: String = UTType.pdf.identifier
  let vcardContentType: String = "public.vcard"

  override func viewDidAppear(_ animated: Bool) {
    super.viewDidAppear(animated)
    Task { @MainActor in
      await self.collectAndHandoff()
    }
  }

  private func collectAndHandoff() async {
    guard let extensionContext,
      let content = extensionContext.inputItems.first as? NSExtensionItem,
      let attachments = content.attachments,
      !attachments.isEmpty
    else {
      dismissWithError(message: "No content found")
      return
    }

    for attachment in attachments {
      await ingest(attachment)
    }

    persistAndRedirect()
  }

  private func ingest(_ attachment: NSItemProvider) async {
    if attachment.hasItemConformingToTypeIdentifier(propertyListType) {
      if await ingestPropertyList(attachment) { return }
    }
    if attachment.hasItemConformingToTypeIdentifier(urlContentType) {
      if await ingestUrl(attachment) { return }
    }
    if attachment.hasItemConformingToTypeIdentifier(textContentType) {
      if await ingestText(attachment) { return }
    }
    if attachment.hasItemConformingToTypeIdentifier(imageContentType) {
      await ingestImage(attachment)
      return
    }
    if attachment.hasItemConformingToTypeIdentifier(videoContentType) {
      await ingestVideo(attachment)
      return
    }
    if attachment.hasItemConformingToTypeIdentifier(pdfContentType) {
      await ingestTypedFile(attachment, typeIdentifier: pdfContentType)
      return
    }
    if attachment.hasItemConformingToTypeIdentifier(vcardContentType) {
      await ingestTypedFile(attachment, typeIdentifier: vcardContentType, fileExtension: "vcf")
      return
    }
    if attachment.hasItemConformingToTypeIdentifier(pkpassContentType) {
      await ingestTypedFile(attachment, typeIdentifier: pkpassContentType, fileExtension: "pkpass")
      return
    }
    if attachment.hasItemConformingToTypeIdentifier(fileURLType) {
      await ingestTypedFile(attachment, typeIdentifier: fileURLType)
    }
  }

  private func ingestPropertyList(_ attachment: NSItemProvider) async -> Bool {
    do {
      guard
        let item = try await attachment.loadItem(forTypeIdentifier: propertyListType)
          as? NSDictionary,
        let results = item[NSExtensionJavaScriptPreprocessingResultsKey] as? NSDictionary,
        let baseURI = results["baseURI"] as? String,
        !baseURI.isEmpty
      else {
        return false
      }

      let meta = results["meta"] as? String ?? ""
      sharedWebUrl.append(WebUrl(url: baseURI, meta: meta))
      return true
    } catch {
      NSLog("[ERROR] Cannot load preprocessing content: \(error.localizedDescription)")
      return false
    }
  }

  private func ingestUrl(_ attachment: NSItemProvider) async -> Bool {
    do {
      let item = try await attachment.loadItem(forTypeIdentifier: urlContentType)
      if let url = item as? URL, url.scheme == "http" || url.scheme == "https" {
        sharedWebUrl.append(WebUrl(url: url.absoluteString, meta: ""))
        return true
      }
      if let text = item as? String, let url = firstHttpUrl(in: text) {
        sharedWebUrl.append(WebUrl(url: url, meta: ""))
        return true
      }
      return false
    } catch {
      NSLog("[ERROR] Cannot load url content: \(error.localizedDescription)")
      return false
    }
  }

  private func ingestText(_ attachment: NSItemProvider) async -> Bool {
    do {
      let item = try await attachment.loadItem(forTypeIdentifier: textContentType)
      let text: String?
      if let string = item as? String {
        text = string
      } else if let url = item as? URL {
        text = url.absoluteString
      } else {
        text = nil
      }

      guard let text, !text.isEmpty else { return false }
      sharedText.append(text)
      if let url = firstHttpUrl(in: text) {
        sharedWebUrl.append(WebUrl(url: url, meta: ""))
      }
      return true
    } catch {
      NSLog("[ERROR] Cannot load text content: \(error.localizedDescription)")
      return false
    }
  }

  private func ingestImage(_ attachment: NSItemProvider) async {
    do {
      let item = try await attachment.loadItem(forTypeIdentifier: imageContentType)
      var url: URL?
      if let dataURL = item as? URL {
        url = dataURL
      } else if let image = item as? UIImage {
        url = saveScreenshot(image)
      } else if let data = item as? Data, let image = UIImage(data: data) {
        url = saveScreenshot(image)
      }
      guard let safeURL = url else { return }
      copySharedFile(from: safeURL, type: .image)
    } catch {
      NSLog("[ERROR] Cannot load image content: \(error.localizedDescription)")
    }
  }

  private func ingestVideo(_ attachment: NSItemProvider) async {
    do {
      guard let url = try await attachment.loadItem(forTypeIdentifier: videoContentType) as? URL
      else { return }
      copySharedFile(from: url, type: .video)
    } catch {
      NSLog("[ERROR] Cannot load video content: \(error.localizedDescription)")
    }
  }

  private func ingestTypedFile(
    _ attachment: NSItemProvider,
    typeIdentifier: String,
    fileExtension: String? = nil
  ) async {
    do {
      let item = try await attachment.loadItem(forTypeIdentifier: typeIdentifier)
      if let url = item as? URL {
        copySharedFile(from: url, type: .file)
        return
      }
      if let data = item as? Data {
        let ext = fileExtension ?? "bin"
        let tmp = FileManager.default.temporaryDirectory.appendingPathComponent(
          UUID().uuidString + "." + ext)
        try data.write(to: tmp)
        copySharedFile(from: tmp, type: .file)
      }
    } catch {
      NSLog("[ERROR] Cannot load file content: \(error.localizedDescription)")
    }
  }

  private func persistAndRedirect() {
    if sharedWebUrl.isEmpty {
      for text in sharedText {
        if let url = firstHttpUrl(in: text) {
          sharedWebUrl.append(WebUrl(url: url, meta: ""))
          break
        }
      }
    }

    if !sharedWebUrl.isEmpty, let data = toData(data: sharedWebUrl) {
      persistSharedPayload(data)
      redirectToHostApp(type: .weburl)
      return
    }

    if !sharedText.isEmpty {
      persistSharedText(sharedText)
      redirectToHostApp(type: .text)
      return
    }

    if !sharedMedia.isEmpty, let data = toData(data: sharedMedia) {
      persistSharedPayload(data)
      let type: RedirectType = sharedMedia.contains(where: { $0.type != .file }) ? .media : .file
      redirectToHostApp(type: type)
      return
    }

    dismissWithError(message: "No content found")
  }

  private func persistSharedPayload(_ data: Data) {
    let userDefaults = UserDefaults(suiteName: hostAppGroupIdentifier)
    userDefaults?.set(data, forKey: sharedKey)
    userDefaults?.synchronize()
    writeSharedFile(data)
  }

  private func persistSharedText(_ texts: [String]) {
    let userDefaults = UserDefaults(suiteName: hostAppGroupIdentifier)
    userDefaults?.set(texts, forKey: sharedKey)
    userDefaults?.synchronize()
    if let data = try? JSONSerialization.data(withJSONObject: ["type": "text", "texts": texts]) {
      writeSharedFile(data)
    }
  }

  private func writeSharedFile(_ data: Data) {
    guard let container = containerURL() else { return }
    let file = container.appendingPathComponent("\(sharedKey).json")
    try? data.write(to: file, options: .atomic)
  }

  private func firstHttpUrl(in text: String) -> String? {
    let pattern = #"https?://[^\s<>"']+"#
    guard let regex = try? NSRegularExpression(pattern: pattern, options: [.caseInsensitive]) else {
      return nil
    }
    let range = NSRange(text.startIndex..<text.endIndex, in: text)
    guard let match = regex.firstMatch(in: text, options: [], range: range),
      let swiftRange = Range(match.range, in: text)
    else {
      return nil
    }
    var candidate = String(text[swiftRange])
    while candidate.last == "." || candidate.last == "," || candidate.last == ")" {
      candidate.removeLast()
    }
    return URL(string: candidate)?.absoluteString
  }

  private func dismissWithError(message: String? = nil) {
    DispatchQueue.main.async {
      NSLog("[ERROR] Error loading application ! \(message ?? "unknown")")
      let alert = UIAlertController(
        title: "Error",
        message: "Error loading application: \(message ?? "unknown")",
        preferredStyle: .alert)

      let action = UIAlertAction(title: "OK", style: .cancel) { _ in
        self.finishExtension()
      }

      alert.addAction(action)
      self.present(alert, animated: true, completion: nil)
    }
  }

  private func redirectToHostApp(type: RedirectType) {
    var raw = "\(shareProtocol)://dataUrl=\(sharedKey)"
    if let sharedUrl = sharedHttpUrlForDeepLink() {
      raw += "?u=\(encodeQueryValue(sharedUrl))"
    }
    raw += "#\(type.rawValue)"

    guard let url = URL(string: raw) else {
      finishExtension()
      return
    }

    var responder: UIResponder? = self
    let selector = NSSelectorFromString("openURL:")
    while let current = responder {
      if current !== self && current.responds(to: selector) {
        current.perform(selector, with: url)
        break
      }
      responder = current.next
    }

    DispatchQueue.main.asyncAfter(deadline: .now() + 0.8) { [weak self] in
      self?.finishExtension()
    }
  }

  private func sharedHttpUrlForDeepLink() -> String? {
    if let first = sharedWebUrl.first?.url, first.lowercased().hasPrefix("http") {
      return first
    }
    for text in sharedText {
      if let url = firstHttpUrl(in: text) {
        return url
      }
    }
    return nil
  }

  private func encodeQueryValue(_ value: String) -> String {
    var allowed = CharacterSet.alphanumerics
    allowed.insert(charactersIn: "-._~")
    return value.addingPercentEncoding(withAllowedCharacters: allowed) ?? ""
  }

  private func finishExtension() {
    extensionContext?.completeRequest(returningItems: [], completionHandler: nil)
  }

  enum RedirectType: String {
    case media
    case text
    case weburl
    case file
  }

  func getExtension(from url: URL, type: SharedMediaType) -> String {
    let parts = url.lastPathComponent.components(separatedBy: ".")
    var ex: String? = nil
    if parts.count > 1 {
      ex = parts.last
    }
    if ex == nil {
      switch type {
      case .image:
        ex = "PNG"
      case .video:
        ex = "MP4"
      case .file:
        ex = "TXT"
        if url.lastPathComponent.lowercased().contains("pkpass") { ex = "pkpass" }
      }
    }
    return ex ?? "Unknown"
  }

  func getFileName(from url: URL, type: SharedMediaType) -> String {
    var name = url.lastPathComponent
    if name == "" {
      name = UUID().uuidString + "." + getExtension(from: url, type: type)
    }
    return name
  }

  func getFileSize(from url: URL) -> Int? {
    do {
      let resources = try url.resourceValues(forKeys: [.fileSizeKey])
      return resources.fileSize
    } catch {
      NSLog("Error: \(error)")
      return nil
    }
  }

  func copyFile(at srcURL: URL, to dstURL: URL) -> Bool {
    do {
      if FileManager.default.fileExists(atPath: dstURL.path) {
        try FileManager.default.removeItem(at: dstURL)
      }
      try FileManager.default.copyItem(at: srcURL, to: dstURL)
    } catch {
      NSLog("Cannot copy item at \(srcURL) to \(dstURL): \(error)")
      return false
    }
    return true
  }

  private func containerURL() -> URL? {
    FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: hostAppGroupIdentifier)
  }

  private func copySharedFile(from url: URL, type: SharedMediaType) {
    guard let container = containerURL() else { return }
    let fileName = getFileName(from: url, type: type)
    let fileExtension = getExtension(from: url, type: type)
    let fileSize = getFileSize(from: url)
    let mimeType = url.mimeType(ext: fileExtension)
    let newPath = container.appendingPathComponent("\(UUID().uuidString).\(fileExtension)")
    guard copyFile(at: url, to: newPath) else { return }

    var width: Int?
    var height: Int?

    if type == .image, let imageSource = CGImageSourceCreateWithURL(newPath as CFURL, nil),
      let imageProperties = CGImageSourceCopyPropertiesAtIndex(imageSource, 0, nil) as Dictionary?
    {
      width = imageProperties[kCGImagePropertyPixelWidth] as? Int
      height = imageProperties[kCGImagePropertyPixelHeight] as? Int
    }

    sharedMedia.append(
      SharedMediaFile(
        path: newPath.absoluteString,
        thumbnail: nil,
        fileName: fileName,
        fileSize: fileSize,
        width: width,
        height: height,
        duration: nil,
        mimeType: mimeType,
        type: type))
  }

  private func saveScreenshot(_ image: UIImage) -> URL? {
    guard let screenshotData = image.pngData(), let container = containerURL() else {
      return nil
    }
    let screenshotPath = container.appendingPathComponent("screenshot_\(UUID().uuidString).png")
    do {
      try screenshotData.write(to: screenshotPath)
      return screenshotPath
    } catch {
      NSLog("[ERROR] saveScreenshot: Failed to write screenshot: \(error)")
      return nil
    }
  }

  class WebUrl: Codable {
    var url: String
    var meta: String

    init(url: String, meta: String) {
      self.url = url
      self.meta = meta
    }
  }

  class SharedMediaFile: Codable {
    var path: String
    var thumbnail: String?
    var fileName: String
    var fileSize: Int?
    var width: Int?
    var height: Int?
    var duration: Double?
    var mimeType: String
    var type: SharedMediaType

    init(
      path: String, thumbnail: String?, fileName: String, fileSize: Int?, width: Int?, height: Int?,
      duration: Double?, mimeType: String, type: SharedMediaType
    ) {
      self.path = path
      self.thumbnail = thumbnail
      self.fileName = fileName
      self.fileSize = fileSize
      self.width = width
      self.height = height
      self.duration = duration
      self.mimeType = mimeType
      self.type = type
    }
  }

  enum SharedMediaType: Int, Codable {
    case image
    case video
    case file
  }

  func toData(data: [WebUrl]) -> Data? {
    try? JSONEncoder().encode(data)
  }
  func toData(data: [SharedMediaFile]) -> Data? {
    try? JSONEncoder().encode(data)
  }
}

internal let mimeTypes = [
  "html": "text/html",
  "png": "image/png",
  "jpeg": "image/jpeg",
  "jpg": "image/jpeg",
  "gif": "image/gif",
  "webp": "image/webp",
  "pdf": "application/pdf",
  "txt": "text/plain",
  "mp4": "video/mp4",
  "mov": "video/quicktime",
  "pkpass": "application/vnd.apple.pkpass",
  "vcf": "text/vcard",
]

extension URL {
  func mimeType(ext: String?) -> String {
    if #available(iOSApplicationExtension 14.0, *) {
      if let pathExt = ext,
        let mimeType = UTType(filenameExtension: pathExt)?.preferredMIMEType
      {
        return mimeType
      }
      return "application/octet-stream"
    }
    return mimeTypes[ext?.lowercased() ?? ""] ?? "application/octet-stream"
  }
}
