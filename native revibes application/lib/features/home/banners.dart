import 'dart:async';
import 'dart:math';

import 'package:flutter/material.dart';
import 'package:video_player/video_player.dart';

import '../../app/navigation.dart';
import '../../app/theme/brand.dart';
import '../../data/rules/homepage.dart';
import '../../shared/animations/press_scale.dart';
import '../../shared/widgets/buttons.dart';
import '../../shared/widgets/photo.dart';

const LinearGradient _shadeFromLeft = LinearGradient(colors: [Color(0xB3000000), Color(0x4D000000), Color(0x00000000)]);
const double bannerShape = 16 / 9;

/// The wide banner at the top. It turns by itself and can be swiped.
class HeroBanner extends StatefulWidget {
  const HeroBanner(this.slides, {super.key});

  final List<Slide> slides;

  @override
  State<HeroBanner> createState() => _HeroBannerState();
}

class _HeroBannerState extends State<HeroBanner> with SingleTickerProviderStateMixin {
  static const Duration _shownFor = Duration(milliseconds: 5200);
  static const double _swipe = 200;
  static const double _tallest = .62;

  late final AnimationController _progress = AnimationController(vsync: this, duration: _shownFor)
    ..addStatusListener((status) {
      if (status == AnimationStatus.completed) _move(1);
    });
  int _index = 0;
  int? _leaving;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (context.isStill || widget.slides.length < 2) {
      _progress.stop();
    } else if (!_progress.isAnimating) {
      _progress.forward();
    }
  }

  @override
  void didUpdateWidget(HeroBanner old) {
    super.didUpdateWidget(old);
    if (_index >= widget.slides.length) _index = 0;
    _leaving = null;
  }

  @override
  void dispose() {
    _progress.dispose();
    super.dispose();
  }

  void _move(int step) => _show((_index + step) % widget.slides.length);

  void _show(int index) {
    if (index == _index) return;
    setState(() {
      _leaving = _index;
      _index = index;
    });
    if (!context.isStill) _progress.forward(from: 0);
  }

  @override
  Widget build(BuildContext context) {
    final slides = widget.slides;
    final slide = slides[_index];
    final leaving = _leaving == null || _leaving! >= slides.length ? null : slides[_leaving!];
    final screen = MediaQuery.sizeOf(context);
    return SizedBox(
      // On a wide screen the departments below stay in sight.
      height: min(screen.width / bannerShape, screen.height * _tallest),
      child: GestureDetector(
        onHorizontalDragEnd: slides.length < 2
            ? null
            : (details) {
                final speed = details.primaryVelocity ?? 0;
                if (speed.abs() > _swipe) _move(speed < 0 ? 1 : -1);
              },
        child: Stack(
          fit: StackFit.expand,
          children: [
            const ColoredBox(color: Color(0xFF09090B)),
            // The one going out stays whole underneath, so nothing dark flashes through.
            if (leaving != null) BannerPicture(leaving),
            TweenAnimationBuilder<double>(
              key: ValueKey(_index),
              tween: Tween(begin: leaving == null || context.isStill ? 1 : 0, end: 1),
              duration: const Duration(milliseconds: 700),
              curve: Curves.easeOut,
              builder: (_, shown, child) => Opacity(opacity: shown, child: child),
              child: _HeroSlide(slide, isFirst: _index == 0),
            ),
            if (slides.length > 1) Positioned(left: 0, right: 0, bottom: 0, child: _ProgressDots(count: slides.length, index: _index, progress: _progress, onTap: _show)),
          ],
        ),
      ),
    );
  }
}

class _HeroSlide extends StatelessWidget {
  const _HeroSlide(this.slide, {required this.isFirst});

  final Slide slide;
  final bool isFirst;

  @override
  Widget build(BuildContext context) {
    final hasWords = [slide.title, slide.subtitle, slide.button].any((text) => text.isNotEmpty);
    final isWholeLink = slide.link.isNotEmpty && (slide.isWholeLink || slide.button.isEmpty);
    void open() => context.openLink(slide.link.isEmpty ? '/categories' : slide.link);
    return GestureDetector(
      onTap: isWholeLink ? open : null,
      child: Stack(
        fit: StackFit.expand,
        children: [
          _SlowZoom(child: BannerPicture(slide)),
          if (hasWords) const DecoratedBox(decoration: BoxDecoration(gradient: _shadeFromLeft)),
          if (hasWords)
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 12, 16, 24),
              child: FractionallySizedBox(
                alignment: Alignment.centerLeft,
                widthFactor: .72,
                child: Column(
                  mainAxisAlignment: MainAxisAlignment.center,
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    if (slide.subtitle.isNotEmpty)
                      _Rise(order: 0, child: Text(slide.subtitle.toUpperCase(), maxLines: 1, overflow: TextOverflow.ellipsis, style: context.texts.labelSmall?.copyWith(fontSize: 10, color: Gold.soft, letterSpacing: 1.6, fontWeight: FontWeight.w400))),
                    if (slide.title.isNotEmpty) ...[
                      const SizedBox(height: 5),
                      _Rise(order: 1, child: Semantics(header: isFirst, child: Text(slide.title, maxLines: 2, overflow: TextOverflow.ellipsis, style: context.texts.titleLarge?.copyWith(color: Colors.white, height: 1.12)))),
                    ],
                    if (slide.button.isNotEmpty) ...[
                      const SizedBox(height: 11),
                      _Rise(order: 2, child: IgnorePointer(ignoring: isWholeLink, child: GoldButton(label: slide.button, isCompact: true, onPressed: open))),
                    ],
                  ],
                ),
              ),
            ),
        ],
      ),
    );
  }
}

/// The words of a banner arrive one after the other.
class _Rise extends StatelessWidget {
  const _Rise({required this.order, required this.child});

  final int order;
  final Widget child;

  @override
  Widget build(BuildContext context) {
    if (context.isStill) return child;
    return TweenAnimationBuilder<double>(
      tween: Tween(begin: 0, end: 1),
      duration: Duration(milliseconds: 600 + order * 80),
      curve: Interval(order * .1, 1, curve: Motion.enter),
      builder: (_, shown, child) => Opacity(opacity: shown, child: Transform.translate(offset: Offset(0, (1 - shown) * 18), child: child)),
      child: child,
    );
  }
}

class _SlowZoom extends StatelessWidget {
  const _SlowZoom({required this.child});

  final Widget child;

  @override
  Widget build(BuildContext context) => context.isStill
      ? child
      : ClipRect(
          child: TweenAnimationBuilder<double>(
            tween: Tween(begin: 1, end: 1.06),
            duration: const Duration(milliseconds: 6200),
            builder: (_, scale, child) => Transform.scale(scale: scale, child: child),
            child: child,
          ),
        );
}

class _ProgressDots extends StatelessWidget {
  const _ProgressDots({required this.count, required this.index, required this.progress, required this.onTap});

  final int count;
  final int index;
  final Animation<double> progress;
  final ValueChanged<int> onTap;

  @override
  Widget build(BuildContext context) => Row(
        mainAxisAlignment: MainAxisAlignment.center,
        children: [
          for (var dot = 0; dot < count; dot++)
            Semantics(
              button: true,
              selected: dot == index,
              label: 'Show banner ${dot + 1}',
              child: GestureDetector(
                behavior: HitTestBehavior.opaque,
                onTap: () => onTap(dot),
                child: Padding(
                  padding: const EdgeInsets.fromLTRB(4, 14, 4, 12),
                  child: AnimatedContainer(
                    duration: Motion.slow,
                    width: dot == index ? 24 : 6,
                    height: 6,
                    alignment: Alignment.centerLeft,
                    decoration: BoxDecoration(borderRadius: BorderRadius.circular(6), color: Colors.white.withValues(alpha: dot == index ? .3 : .55)),
                    child: dot != index
                        ? null
                        : AnimatedBuilder(
                            animation: progress,
                            builder: (_, _) => FractionallySizedBox(
                              widthFactor: context.isStill ? 1 : progress.value,
                              heightFactor: 1,
                              child: DecoratedBox(decoration: BoxDecoration(borderRadius: BorderRadius.circular(6), color: Gold.base)),
                            ),
                          ),
                  ),
                ),
              ),
            ),
        ],
      );
}

/// A banner between sections. Several slides change every five seconds.
class SubBanner extends StatefulWidget {
  const SubBanner(this.slides, {super.key});

  final List<Slide> slides;

  @override
  State<SubBanner> createState() => _SubBannerState();
}

class _SubBannerState extends State<SubBanner> {
  static const Duration _shownFor = Duration(seconds: 5);

  Timer? _timer;
  int _index = 0;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _timer?.cancel();
    if (widget.slides.length < 2 || context.isStill || !TickerMode.of(context)) return;
    _timer = Timer.periodic(_shownFor, (_) => setState(() => _index++));
  }

  @override
  void dispose() {
    _timer?.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final slides = widget.slides;
    final index = _index % slides.length;
    final slide = slides[index];
    return PictureLink(
      shape: bannerShape,
      onTap: () => context.openLink(slide.link),
      label: slide.title.isEmpty ? 'Open this banner' : slide.title,
      picture: AnimatedSwitcher(
        duration: const Duration(milliseconds: 700),
        layoutBuilder: (current, previous) => Stack(fit: StackFit.expand, children: [...previous, ?current]),
        child: KeyedSubtree(key: ValueKey(index), child: BannerPicture(slide)),
      ),
      shade: _shadeFromLeft,
      child: Stack(
        fit: StackFit.expand,
        children: [
          Padding(
            padding: const EdgeInsets.all(16),
            child: Column(
              mainAxisAlignment: MainAxisAlignment.center,
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                if (slide.title.isNotEmpty) Text(slide.title, maxLines: 2, overflow: TextOverflow.ellipsis, style: context.texts.titleLarge?.copyWith(color: Colors.white)),
                if (slide.subtitle.isNotEmpty) ...[
                  const SizedBox(height: 5),
                  Text(slide.subtitle, maxLines: 2, overflow: TextOverflow.ellipsis, style: context.texts.bodySmall?.copyWith(color: Colors.white70)),
                ],
                const SizedBox(height: 7),
                ArrowText(slide.button.isEmpty ? 'Shop now' : slide.button),
              ],
            ),
          ),
          if (slides.length > 1)
            Positioned(
              right: 12,
              bottom: 12,
              child: Row(
                children: [
                  for (var dot = 0; dot < slides.length; dot++)
                    Container(margin: const EdgeInsets.only(left: 7), width: 7, height: 7, decoration: BoxDecoration(shape: BoxShape.circle, color: dot == index ? Gold.base : Colors.white54)),
                ],
              ),
            ),
        ],
      ),
    );
  }
}

/// Gold words with an arrow, over a photo.
class ArrowText extends StatelessWidget {
  const ArrowText(this.text, {super.key});

  final String text;

  @override
  Widget build(BuildContext context) => Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Flexible(child: Text(text, maxLines: 1, overflow: TextOverflow.ellipsis, style: context.texts.bodyMedium?.copyWith(color: Gold.soft))),
          const SizedBox(width: 7),
          const Icon(Icons.arrow_forward_rounded, size: 16, color: Gold.soft),
        ],
      );
}

/// A rounded photo with words on it that opens a page.
class PictureLink extends StatelessWidget {
  const PictureLink({super.key, required this.shape, required this.onTap, required this.label, required this.picture, required this.shade, required this.child});

  final double shape;
  final VoidCallback onTap;
  final String label;
  final Widget picture;
  final Gradient shade;
  final Widget child;

  @override
  Widget build(BuildContext context) => PressScale(
        onTap: onTap,
        label: label,
        scale: .985,
        child: ClipRRect(
          borderRadius: BorderRadius.circular(18),
          child: AspectRatio(
            aspectRatio: shape,
            child: Stack(fit: StackFit.expand, children: [const ColoredBox(color: Color(0xFF09090B)), picture, DecoratedBox(decoration: BoxDecoration(gradient: shade)), child]),
          ),
        ),
      );
}

/// The photo or the silent film of a banner.
class BannerPicture extends StatelessWidget {
  const BannerPicture(this.slide, {super.key});

  final Slide slide;

  @override
  Widget build(BuildContext context) => slide.video.startsWith('http') ? _Film(slide) : Photo(slide.image, framing: slide.framing);
}

class _Film extends StatefulWidget {
  const _Film(this.slide);

  final Slide slide;

  @override
  State<_Film> createState() => _FilmState();
}

class _FilmState extends State<_Film> {
  late final VideoPlayerController _film = VideoPlayerController.networkUrl(Uri.parse(widget.slide.video), videoPlayerOptions: VideoPlayerOptions(mixWithOthers: true));
  bool _isReady = false;

  @override
  void initState() {
    super.initState();
    unawaited(_start());
  }

  Future<void> _start() async {
    try {
      await _film.initialize();
      await _film.setVolume(0);
      await _film.setLooping(true);
      if (!mounted) return;
      setState(() => _isReady = true);
      _playIfSeen();
    } on Exception catch (error) {
      debugPrint('A banner film could not be played: $error');
    }
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_isReady) _playIfSeen();
  }

  /// Rests while another tab is open.
  void _playIfSeen() => unawaited(TickerMode.of(context) ? _film.play() : _film.pause());

  @override
  void dispose() {
    unawaited(_film.dispose());
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => _isReady
      ? FittedBox(fit: BoxFit.cover, clipBehavior: Clip.hardEdge, child: SizedBox.fromSize(size: _film.value.size, child: VideoPlayer(_film)))
      : (widget.slide.image.isEmpty ? const Shimmer() : Photo(widget.slide.image, framing: widget.slide.framing));
}
