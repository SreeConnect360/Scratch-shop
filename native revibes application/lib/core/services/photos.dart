import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';
import 'package:image_picker/image_picker.dart';

import '../errors/app_problem.dart';

/// Photos for reviews and returns. Android's own camera and photo picker are used,
/// so the app sees only what was chosen and needs no access to the gallery.
class Photos {
  static const int limit = 4;
  static const int _largestBytes = 4 * 1024 * 1024;
  static const double _longestSide = 1600;
  static const int _quality = 82;

  final ImagePicker _picker = ImagePicker();

  Future<List<Uint8List>> take() async {
    final photo = await _guard(() => _picker.pickImage(source: ImageSource.camera, maxWidth: _longestSide, maxHeight: _longestSide, imageQuality: _quality));
    return photo == null ? const [] : _read([photo]);
  }

  Future<List<Uint8List>> choose(int most) async {
    if (most == 1) {
      final photo = await _guard(() => _picker.pickImage(source: ImageSource.gallery, maxWidth: _longestSide, maxHeight: _longestSide, imageQuality: _quality));
      return photo == null ? const [] : _read([photo]);
    }
    final photos = await _guard(() => _picker.pickMultiImage(maxWidth: _longestSide, maxHeight: _longestSide, imageQuality: _quality, limit: most));
    return _read((photos ?? const []).take(most));
  }

  Future<T?> _guard<T>(Future<T?> Function() pick) async {
    try {
      return await pick();
    } on PlatformException catch (error) {
      debugPrint('Photo: ${error.code}');
      throw const AppProblem('The photo could not be opened. Please try another one.');
    }
  }

  Future<List<Uint8List>> _read(Iterable<XFile> files) async {
    final photos = await Future.wait(files.map((file) => file.readAsBytes()));
    if (photos.any((photo) => photo.length > _largestBytes)) throw const AppProblem('This photo is too large. Please choose a smaller one.');
    return photos;
  }

  /// The form in which the server takes photos.
  static String forServer(Uint8List photo) {
    final isPng = photo.length > 4 && photo[0] == 0x89 && photo[1] == 0x50;
    return 'data:image/${isPng ? 'png' : 'jpeg'};base64,${base64Encode(photo)}';
  }
}
