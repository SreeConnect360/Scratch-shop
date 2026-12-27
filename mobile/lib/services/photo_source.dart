import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';
import 'package:webview_flutter_android/webview_flutter_android.dart';

/// Offers the camera or the gallery when the website asks for photos.
/// Android's own camera and photo picker are used, so the app needs no access to either.
class PhotoSource {
  final ImagePicker _picker = ImagePicker();

  Future<List<String>> pick(BuildContext context, FileSelectorParams wanted) async {
    final source = wanted.isCaptureEnabled ? ImageSource.camera : await _askSource(context);
    if (source == null) return const [];
    final photos = switch ((source, wanted.mode)) {
      (ImageSource.camera, _) => [await _picker.pickImage(source: ImageSource.camera)],
      (_, FileSelectorMode.openMultiple) => await _picker.pickMultiImage(),
      _ => [await _picker.pickImage(source: ImageSource.gallery)],
    };
    return [for (final photo in photos) if (photo != null) Uri.file(photo.path).toString()];
  }

  Future<ImageSource?> _askSource(BuildContext context) => showModalBottomSheet<ImageSource>(
        context: context,
        showDragHandle: true,
        builder: (sheet) => SafeArea(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              ListTile(
                leading: const Icon(Icons.photo_camera_outlined),
                title: const Text('Take a photo'),
                onTap: () => Navigator.pop(sheet, ImageSource.camera),
              ),
              ListTile(
                leading: const Icon(Icons.photo_library_outlined),
                title: const Text('Choose from gallery'),
                onTap: () => Navigator.pop(sheet, ImageSource.gallery),
              ),
            ],
          ),
        ),
      );
}
