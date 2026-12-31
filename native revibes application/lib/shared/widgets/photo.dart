import 'package:cached_network_image/cached_network_image.dart';
import 'package:flutter/material.dart';
import 'package:flutter_cache_manager/flutter_cache_manager.dart';

import '../../app/theme/brand.dart';
import '../../data/rules/homepage.dart' show Framing;

/// Photos stay on the phone for a month, so pages that were seen before also open offline.
final CacheManager shopPhotos = CacheManager(Config('shopPhotos', stalePeriod: const Duration(days: 30), maxNrOfCacheObjects: 600));

final ValueNotifier<int> _retries = ValueNotifier(0);

/// Loads the photos again that failed, for when the connection is back.
void retryPhotos() => _retries.value++;

const List<int> _widths = [240, 360, 480, 720, 960, 1280, 1600];
const String _resizableHost = 'images.unsplash.com';

/// Asks the photo host for the smallest copy that is still sharp. Other hosts send the photo as it is.
String sizedPhoto(String url, double pixels) {
  final uri = Uri.tryParse(url);
  if (uri == null || uri.host != _resizableHost) return url;
  final width = _widths.firstWhere((width) => width >= pixels, orElse: () => _widths.last);
  final given = uri.queryParameters;
  final (oldWidth, oldHeight) = (double.tryParse(given['w'] ?? '') ?? 0, double.tryParse(given['h'] ?? '') ?? 0);
  return uri.replace(queryParameters: {
    ...given,
    if (oldWidth > 0 && oldHeight > 0) 'h': '${(oldHeight / oldWidth * width).round()}',
    'w': '$width',
    'q': '70',
    'auto': 'format',
  }).toString();
}

/// A photo that fills its box, framed the way the admin set it.
class Photo extends StatefulWidget {
  const Photo(this.url, {super.key, this.fallback = '', this.framing = const Framing(), this.fit = BoxFit.cover, this.label, this.headers = const {}, this.detail = 1});

  final String url;

  /// Shown when the first photo is missing or no longer works.
  final String fallback;
  final Framing framing;
  final BoxFit fit;
  final String? label;
  final Map<String, String> headers;

  /// Above 1 for photos that can be zoomed into.
  final double detail;

  @override
  State<Photo> createState() => _PhotoState();
}

class _PhotoState extends State<Photo> {
  String? _broken;
  bool _hasFailed = false;
  int _attempt = 0;

  @override
  void initState() {
    super.initState();
    _retries.addListener(_retry);
  }

  @override
  void dispose() {
    _retries.removeListener(_retry);
    super.dispose();
  }

  void _retry() {
    if (!_hasFailed) return;
    setState(() {
      _hasFailed = false;
      _broken = null;
      _attempt++;
    });
  }

  @override
  Widget build(BuildContext context) {
    final url = widget.url.isNotEmpty && widget.url != _broken ? widget.url : widget.fallback;
    if (url.isEmpty || !url.startsWith('http')) return const _NoPhoto();
    final framing = widget.framing;
    final focus = Alignment(framing.x / 50 - 1, framing.y / 50 - 1);
    return LayoutBuilder(
      builder: (context, box) {
        final shown = box.hasBoundedWidth ? box.maxWidth : MediaQuery.sizeOf(context).width;
        final pixels = shown * MediaQuery.devicePixelRatioOf(context) * framing.scale * widget.detail;
        final photo = widget.headers.isNotEmpty ? _PrivatePhoto(url: url, headers: widget.headers, fit: widget.fit, pixels: pixels) : CachedNetworkImage(
          key: ValueKey((url, _attempt)),
          imageUrl: sizedPhoto(url, pixels),
          cacheManager: shopPhotos,
          // Decoding at screen size keeps memory low while scrolling.
          memCacheWidth: pixels.isFinite && pixels > 0 ? (pixels * _spare).ceil() : null,
          fit: widget.fit,
          alignment: focus,
          width: double.infinity,
          height: double.infinity,
          fadeInDuration: Motion.base,
          fadeOutDuration: Duration.zero,
          placeholder: (_, _) => const Shimmer(),
          errorWidget: (_, _, _) {
            _hasFailed = true;
            if (widget.fallback.isNotEmpty && url == widget.url) {
              WidgetsBinding.instance.addPostFrameCallback((_) {
                if (mounted) setState(() => _broken = widget.url);
              });
            }
            return const _NoPhoto();
          },
        );
        return Semantics(
          image: true,
          label: widget.label,
          excludeSemantics: true,
          child: framing.scale > 1 ? ClipRect(child: Transform.scale(scale: framing.scale, alignment: focus, child: photo)) : photo,
        );
      },
    );
  }

  /// A photo cropped at its sides needs more pixels than its box is wide.
  static const double _spare = 1.3;
}

/// A customer's own photo. It is only held in memory, never written to the phone.
class _PrivatePhoto extends StatelessWidget {
  const _PrivatePhoto({required this.url, required this.headers, required this.fit, required this.pixels});

  final String url;
  final Map<String, String> headers;
  final BoxFit fit;
  final double pixels;

  @override
  Widget build(BuildContext context) => Image.network(
        url,
        headers: headers,
        fit: fit,
        width: double.infinity,
        height: double.infinity,
        cacheWidth: pixels.isFinite && pixels > 0 ? pixels.ceil() : null,
        loadingBuilder: (_, child, progress) => progress == null ? child : const Shimmer(),
        errorBuilder: (_, _, _) => const _NoPhoto(),
      );
}

class _NoPhoto extends StatelessWidget {
  const _NoPhoto();

  @override
  Widget build(BuildContext context) => ColoredBox(
        color: context.brand.surface2,
        child: Center(child: Icon(Icons.image_outlined, color: context.brand.ink.withValues(alpha: .25))),
      );
}

/// A soft band of light passing over something that is still loading.
class Shimmer extends StatefulWidget {
  const Shimmer({super.key, this.radius = 0});

  final double radius;

  @override
  State<Shimmer> createState() => _ShimmerState();
}

class _ShimmerState extends State<Shimmer> with SingleTickerProviderStateMixin {
  late final AnimationController _band = AnimationController(vsync: this, duration: const Duration(milliseconds: 1400));

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    context.isStill ? _band.stop() : _band.repeat();
  }

  @override
  void dispose() {
    _band.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final brand = context.brand;
    // On its own layer, or the whole list would be drawn again with every step of the light.
    return RepaintBoundary(
      child: AnimatedBuilder(
        animation: _band,
        builder: (_, _) => DecoratedBox(
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(widget.radius),
            gradient: LinearGradient(
              begin: Alignment(-3 + _band.value * 4, 0),
              end: Alignment(-1 + _band.value * 4, 0),
              colors: [brand.surface2, brand.surface, brand.surface2],
            ),
          ),
          child: const SizedBox.expand(),
        ),
      ),
    );
  }
}
