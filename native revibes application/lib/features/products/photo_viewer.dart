import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../app/theme/brand.dart';
import '../../core/services/phone.dart';
import '../../data/repositories/services.dart';
import '../../shared/widgets/buttons.dart';
import '../../shared/widgets/photo.dart';

/// Opens photos full screen. Answers the one that was looked at last. [isProtected] keeps them out of screenshots and
/// screen recordings while they are open.
Future<int?> openPhotos(BuildContext context, List<String> photos, {int start = 0, String name = '', Map<String, String> headers = const {}, bool isProtected = false}) =>
    Navigator.of(context, rootNavigator: true).push<int>(PageRouteBuilder(
      opaque: false,
      transitionDuration: Motion.base,
      reverseTransitionDuration: Motion.fast,
      pageBuilder: (_, _, _) => PhotoViewer(photos: photos, start: start, name: name, headers: headers, isProtected: isProtected),
      transitionsBuilder: (_, shown, _, child) => FadeTransition(opacity: shown, child: child),
    ));

/// Pinch or double tap to zoom, swipe for the next photo, pull down to close.
class PhotoViewer extends ConsumerStatefulWidget {
  const PhotoViewer({super.key, required this.photos, this.start = 0, this.name = '', this.headers = const {}, this.isProtected = false});

  final List<String> photos;
  final int start;
  final String name;
  final Map<String, String> headers;
  final bool isProtected;

  @override
  ConsumerState<PhotoViewer> createState() => _PhotoViewerState();
}

class _PhotoViewerState extends ConsumerState<PhotoViewer> {
  static const double _closeAfter = 120;
  static const double _closeSpeed = 900;

  late final PageController _pages = PageController(initialPage: widget.start);
  late int _index = widget.start;
  bool _isZoomed = false;
  bool _isPulling = false;
  double _pulled = 0;
  late final PhoneScreen _screen = ref.read(phoneScreenProvider);

  @override
  void initState() {
    super.initState();
    if (widget.isProtected) unawaited(_screen.protect(isOn: true));
  }

  @override
  void dispose() {
    if (widget.isProtected) unawaited(_screen.protect(isOn: false));
    _pages.dispose();
    super.dispose();
  }

  void _close() => Navigator.pop(context, _index);

  void _endPull(DragEndDetails details) {
    if (_pulled.abs() > _closeAfter || details.velocity.pixelsPerSecond.dy.abs() > _closeSpeed) return _close();
    setState(() {
      _isPulling = false;
      _pulled = 0;
    });
  }

  @override
  Widget build(BuildContext context) {
    final count = widget.photos.length;
    final fade = (1 - _pulled.abs() / 400).clamp(.3, 1.0);
    return Scaffold(
      backgroundColor: Colors.black.withValues(alpha: fade),
      body: Stack(
        children: [
          GestureDetector(
            onVerticalDragStart: _isZoomed ? null : (_) => setState(() => _isPulling = true),
            onVerticalDragUpdate: _isZoomed ? null : (details) => setState(() => _pulled += details.delta.dy),
            onVerticalDragEnd: _isZoomed ? null : _endPull,
            child: AnimatedContainer(
              duration: _isPulling ? Duration.zero : Motion.base,
              curve: Motion.enter,
              transform: Matrix4.translationValues(0, _pulled, 0),
              child: PageView.builder(
                controller: _pages,
                physics: _isZoomed ? const NeverScrollableScrollPhysics() : const PageScrollPhysics(),
                itemCount: count,
                onPageChanged: (index) => setState(() => _index = index),
                itemBuilder: (_, index) => _ZoomablePhoto(
                  url: widget.photos[index],
                  label: '${widget.name} photo ${index + 1} of $count',
                  headers: widget.headers,
                  onZoomed: (isZoomed) {
                    if (isZoomed != _isZoomed) setState(() => _isZoomed = isZoomed);
                  },
                ),
              ),
            ),
          ),
          SafeArea(
            child: Padding(
              padding: const EdgeInsets.all(12),
              child: Row(
                children: [
                  if (count > 1) Text('${_index + 1} / $count', style: context.texts.titleSmall?.copyWith(color: Colors.white)),
                  const Spacer(),
                  RoundButton(icon: Icons.close_rounded, label: 'Close photos', background: Colors.white12, ink: Colors.white, onPressed: _close),
                ],
              ),
            ),
          ),
          Positioned(
            left: 24,
            right: 24,
            bottom: 28,
            child: IgnorePointer(
              child: AnimatedOpacity(
                duration: Motion.base,
                opacity: _isZoomed ? 0 : 1,
                child: Text(
                  count > 1 ? 'Pinch or double tap to zoom. Swipe for more photos.' : 'Pinch or double tap to zoom.',
                  textAlign: TextAlign.center,
                  style: context.texts.bodySmall?.copyWith(color: Colors.white70),
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _ZoomablePhoto extends StatefulWidget {
  const _ZoomablePhoto({required this.url, required this.label, required this.headers, required this.onZoomed});

  final String url;
  final String label;
  final Map<String, String> headers;
  final ValueChanged<bool> onZoomed;

  @override
  State<_ZoomablePhoto> createState() => _ZoomablePhotoState();
}

class _ZoomablePhotoState extends State<_ZoomablePhoto> with SingleTickerProviderStateMixin {
  static const double _doubleTapScale = 2.5;
  static const double _largest = 4;

  final TransformationController _view = TransformationController();
  late final AnimationController _glide;
  Animation<Matrix4>? _path;
  Offset _tappedAt = Offset.zero;
  bool _isZoomed = false;

  @override
  void initState() {
    super.initState();
    // Made here and not at the first double tap: without one it would be made while the page is being taken down.
    _glide = AnimationController(vsync: this, duration: Motion.base)..addListener(() => _view.value = _path!.value);
    _view.addListener(_check);
  }

  @override
  void dispose() {
    _glide.dispose();
    _view.dispose();
    super.dispose();
  }

  void _check() {
    final isZoomed = _view.value.getMaxScaleOnAxis() > 1.01;
    if (isZoomed == _isZoomed) return;
    setState(() => _isZoomed = isZoomed);
    widget.onZoomed(isZoomed);
  }

  void _toggleZoom() {
    final target = _isZoomed
        ? Matrix4.identity()
        : (Matrix4.identity()
          ..translateByDouble(-_tappedAt.dx * (_doubleTapScale - 1), -_tappedAt.dy * (_doubleTapScale - 1), 0, 1)
          ..scaleByDouble(_doubleTapScale, _doubleTapScale, 1, 1));
    _path = Matrix4Tween(begin: _view.value, end: target).animate(CurvedAnimation(parent: _glide, curve: Motion.enter));
    _glide.forward(from: 0);
  }

  @override
  Widget build(BuildContext context) => GestureDetector(
        onDoubleTapDown: (details) => _tappedAt = details.localPosition,
        onDoubleTap: _toggleZoom,
        child: InteractiveViewer(
          transformationController: _view,
          minScale: 1,
          maxScale: _largest,
          // At its normal size one finger turns the page or pulls the photo away.
          panEnabled: _isZoomed,
          child: Photo(widget.url, fit: BoxFit.contain, label: widget.label, headers: widget.headers, detail: 2),
        ),
      );
}
