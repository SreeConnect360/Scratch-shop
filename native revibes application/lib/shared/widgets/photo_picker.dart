import 'dart:typed_data';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../app/theme/brand.dart';
import '../../app/window.dart';
import '../../core/config/app_config.dart';
import '../../core/errors/app_problem.dart';
import '../../core/services/photos.dart';
import '../../data/repositories/providers.dart';
import '../../data/repositories/services.dart';
import 'fields.dart';
import 'photo.dart';

/// A photo that was just taken or chosen, or one the server already has.
sealed class PickedPhoto {
  const PickedPhoto();

  /// The form in which the server takes it.
  String get forServer;
}

class NewPhoto extends PickedPhoto {
  const NewPhoto(this.bytes);
  final Uint8List bytes;

  @override
  String get forServer => Photos.forServer(bytes);
}

class SavedPhoto extends PickedPhoto {
  const SavedPhoto(this.url);
  final String url;

  @override
  String get forServer => url.startsWith(AppConfig.apiUrl) ? url.substring(AppConfig.apiUrl.length) : url;
}

/// A customer's photo from a review or a return. The server shows some only to their owner, so it asks with the session.
class CustomerPhoto extends ConsumerWidget {
  const CustomerPhoto(this.url, {super.key, this.label, this.onTap});

  final String url;
  final String? label;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context, WidgetRef ref) =>
      GestureDetector(onTap: onTap, child: Photo(url, label: label, headers: ref.read(apiProvider).photoHeaders(url)));
}

/// Adds up to four photos with the camera or from the gallery.
class PhotoPicker extends ConsumerStatefulWidget {
  const PhotoPicker({super.key, required this.photos, required this.onChanged});

  final List<PickedPhoto> photos;
  final ValueChanged<List<PickedPhoto>> onChanged;

  @override
  ConsumerState<PhotoPicker> createState() => _PhotoPickerState();
}

class _PhotoPickerState extends ConsumerState<PhotoPicker> {
  static const double _size = 80;

  bool _isBusy = false;
  String? _problem;

  Future<void> _add() async {
    final fromCamera = await showModalBottomSheet<bool>(
      context: context,
      anchorPoint: handSide,
      builder: (sheet) => SafeArea(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            ListTile(leading: const Icon(Icons.photo_camera_outlined), title: const Text('Take a photo'), onTap: () => Navigator.pop(sheet, true)),
            ListTile(leading: const Icon(Icons.photo_library_outlined), title: const Text('Choose from your photos'), onTap: () => Navigator.pop(sheet, false)),
            const SizedBox(height: 8),
          ],
        ),
      ),
    );
    if (fromCamera == null || !mounted) return;
    setState(() => _isBusy = true);
    final camera = ref.read(photosProvider);
    try {
      final added = fromCamera ? await camera.take() : await camera.choose(Photos.limit - widget.photos.length);
      if (!mounted) return;
      _problem = null;
      if (added.isNotEmpty) widget.onChanged([...widget.photos, for (final photo in added) NewPhoto(photo)]);
    } on AppProblem catch (problem) {
      _problem = problem.message;
    } finally {
      if (mounted) setState(() => _isBusy = false);
    }
  }

  @override
  Widget build(BuildContext context) => Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const FieldLabel('Photos, up to ${Photos.limit}', isOptional: true),
          Wrap(
            spacing: 12,
            runSpacing: 12,
            children: [
              for (final (index, photo) in widget.photos.indexed)
                SizedBox.square(
                  dimension: _size,
                  child: Stack(
                    clipBehavior: Clip.none,
                    children: [
                      Positioned.fill(
                        child: ClipRRect(
                          borderRadius: BorderRadius.circular(14),
                          child: switch (photo) {
                            NewPhoto(:final bytes) => Image.memory(bytes, fit: BoxFit.cover, cacheWidth: 240, semanticLabel: 'Photo ${index + 1} you added'),
                            SavedPhoto(:final url) => CustomerPhoto(url, label: 'Photo ${index + 1} you added'),
                          },
                        ),
                      ),
                      Positioned(
                        right: -8,
                        top: -8,
                        child: IconButton.filled(
                          tooltip: 'Remove photo ${index + 1}',
                          style: IconButton.styleFrom(backgroundColor: context.brand.ink, foregroundColor: context.brand.background, minimumSize: const Size.square(30), padding: EdgeInsets.zero),
                          iconSize: 15,
                          icon: const Icon(Icons.close_rounded),
                          onPressed: () => widget.onChanged([for (final other in widget.photos) if (!identical(other, photo)) other]),
                        ),
                      ),
                    ],
                  ),
                ),
              if (widget.photos.length < Photos.limit)
                Semantics(
                  button: true,
                  label: 'Add a photo',
                  excludeSemantics: true,
                  child: InkWell(
                    borderRadius: BorderRadius.circular(14),
                    onTap: _isBusy ? null : _add,
                    child: Container(
                      width: _size,
                      height: _size,
                      decoration: BoxDecoration(borderRadius: BorderRadius.circular(14), color: context.brand.surface, border: Border.all(color: context.brand.ink.withValues(alpha: .2))),
                      child: _isBusy
                          ? const Center(child: SizedBox.square(dimension: 20, child: CircularProgressIndicator(strokeWidth: 2)))
                          : Column(
                              mainAxisAlignment: MainAxisAlignment.center,
                              children: [Icon(Icons.add_a_photo_outlined, color: context.brand.muted), const SizedBox(height: 4), Text('Add', style: context.texts.bodySmall)],
                            ),
                    ),
                  ),
                ),
            ],
          ),
          if (_problem != null) Padding(padding: const EdgeInsets.only(top: 8), child: Text(_problem!, style: context.texts.bodySmall?.copyWith(color: context.brand.danger))),
          const SizedBox(height: 16),
        ],
      );
}
