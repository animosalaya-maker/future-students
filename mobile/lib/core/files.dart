import 'dart:typed_data';

import 'package:file_picker/file_picker.dart';
import 'package:image_picker/image_picker.dart';
import 'package:url_launcher/url_launcher.dart';

import 'api_client.dart';

/// A file chosen on the device that is not uploaded yet (or was uploaded as [uploadedId]).
class LocalAttachment {
  LocalAttachment({required this.name, required this.path, this.mimeType, this.uploadedId, this.bytes});

  final String name;
  final String path;

  /// File content kept in memory where there is no file path (the browser version of the app).
  final Uint8List? bytes;
  final String? mimeType;

  /// Set once uploaded, so a retry after a network failure does not upload twice.
  String? uploadedId;

  bool get isImage => (mimeType ?? '').startsWith('image/') || RegExp(r'\.(jpe?g|png|webp|heic)$', caseSensitive: false).hasMatch(name);

  Map<String, dynamic> toJson() => {'name': name, 'path': path, 'mime': mimeType, 'id': uploadedId};
  static LocalAttachment fromJson(Map<String, dynamic> j) =>
      LocalAttachment(name: j['name'] as String, path: j['path'] as String, mimeType: j['mime'] as String?, uploadedId: j['id'] as String?);

  Future<UploadFile> toUpload() async =>
      UploadFile(name: name, bytes: bytes ?? await XFile(path).readAsBytes(), mimeType: mimeType ?? _guessMime(name));
}

String? _guessMime(String name) {
  final n = name.toLowerCase();
  if (n.endsWith('.pdf')) return 'application/pdf';
  if (n.endsWith('.png')) return 'image/png';
  if (n.endsWith('.jpg') || n.endsWith('.jpeg')) return 'image/jpeg';
  if (n.endsWith('.webp')) return 'image/webp';
  if (n.endsWith('.heic')) return 'image/heic';
  return null;
}

/// Device pickers + upload / open helpers.
class FileActions {
  FileActions(this.api);
  final ApiClient api;
  final ImagePicker _images = ImagePicker();

  Future<LocalAttachment?> takePhoto() async {
    final x = await _images.pickImage(source: ImageSource.camera, imageQuality: 80, maxWidth: 2200);
    return x == null ? null : LocalAttachment(name: x.name, path: x.path, mimeType: x.mimeType ?? _guessMime(x.name));
  }

  Future<List<LocalAttachment>> pickPhotos() async {
    final xs = await _images.pickMultiImage(imageQuality: 80, maxWidth: 2200);
    return xs.map((x) => LocalAttachment(name: x.name, path: x.path, mimeType: x.mimeType ?? _guessMime(x.name))).toList();
  }

  Future<LocalAttachment?> pickPdf() async {
    final f = await FilePicker.pickFile(type: FileType.custom, allowedExtensions: const ['pdf']);
    if (f == null) return null;
    final path = f.path;
    // in the browser a picked file has no path: keep its bytes instead
    if (path == null) return LocalAttachment(name: f.name, path: f.name, mimeType: 'application/pdf', bytes: await f.readAsBytes());
    return LocalAttachment(name: f.name, path: path, mimeType: 'application/pdf');
  }

  /// Reads a chosen file for a custom upload (e.g. sign-up proof). Overridable in tests.
  Future<UploadFile> read(LocalAttachment a) => a.toUpload();

  /// Uploads attachments that do not have an id yet and returns all ids, in order.
  Future<List<String>> uploadAll(List<LocalAttachment> items, {bool sensitive = false}) async {
    final pending = items.where((a) => a.uploadedId == null).toList();
    if (pending.isNotEmpty) {
      final uploads = <UploadFile>[];
      for (final a in pending) {
        uploads.add(await a.toUpload());
      }
      final ids = await api.upload(uploads, sensitive: sensitive);
      for (var i = 0; i < pending.length && i < ids.length; i++) {
        pending[i].uploadedId = ids[i];
      }
    }
    return items.map((a) => a.uploadedId!).toList();
  }

  /// Opens a ready link (e.g. a signed 5-minute URL from the API) outside the app.
  /// Relative URLs are resolved against the API host. Overridable in tests.
  Future<void> openUrl(String url) async {
    final u = Uri.parse(url);
    await launchUrl(u.hasScheme ? u : Uri.parse(api.baseUrl).resolveUri(u), mode: LaunchMode.externalApplication);
  }

  /// Gets a 5-minute signed link and opens it outside the app (browser / viewer).
  Future<void> open(String fileId) async {
    final uri = await api.fileLink(fileId);
    await launchUrl(uri, mode: LaunchMode.externalApplication);
  }
}
