import 'dart:convert';
import 'dart:io';

import 'package:flutter/foundation.dart';
import 'package:path_provider/path_provider.dart';

/// The shop as it was last seen, so the app opens at once and also without internet.
/// Everything is read into memory at the start; only public shop data and choices on this phone belong here.
class LocalStore {
  LocalStore._(this._folder, this._values);

  /// For tests: keeps everything in memory.
  LocalStore.inMemory([Map<String, Object?> values = const {}])
      : _folder = null,
        _values = {...values};

  static const String _ending = '.json';

  static Future<LocalStore> open() async {
    final folder = Directory('${(await getApplicationSupportDirectory()).path}/shop');
    await folder.create(recursive: true);
    final files = await folder.list().where((entry) => entry is File && entry.path.endsWith(_ending)).cast<File>().toList();
    final values = <String, Object?>{};
    await Future.wait(files.map((file) async {
      try {
        values[file.uri.pathSegments.last.replaceAll(_ending, '')] = jsonDecode(await file.readAsString());
      } on Exception catch (error) {
        debugPrint('A saved file was unreadable and is ignored: $error');
      }
    }));
    return LocalStore._(folder, values);
  }

  final Directory? _folder;
  final Map<String, Object?> _values;
  Future<void> _writing = Future.value();

  Object? read(String key) => _values[key];

  Future<void> write(String key, Object? value) {
    _values[key] = value;
    final folder = _folder;
    if (folder == null) return Future.value();
    return _writing = _writing.then((_) => _save(File('${folder.path}/$key$_ending'), value));
  }

  /// Written next to the old file first, so a phone that dies halfway keeps the old one.
  Future<void> _save(File file, Object? value) async {
    try {
      if (value == null) {
        if (file.existsSync()) await file.delete();
        return;
      }
      final draft = File('${file.path}.new');
      await draft.writeAsString(jsonEncode(value), flush: true);
      await draft.rename(file.path);
    } on FileSystemException catch (error) {
      debugPrint('Could not keep ${file.uri.pathSegments.last}: ${error.message}');
    }
  }
}
