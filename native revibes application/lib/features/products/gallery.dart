import 'package:flutter/material.dart';

import '../../app/theme/brand.dart';
import '../../app/window.dart';
import '../../data/rules/homepage.dart' show Framing;
import '../../shared/widgets/photo.dart';
import 'photo_viewer.dart';

/// Photos of a piece: swipe through them, or press one to see it full screen.
class Gallery extends StatefulWidget {
  const Gallery({super.key, required this.photos, required this.name, required this.tag, required this.overlay, this.height});

  final List<String> photos;
  final String name;

  /// Ties the first photo to the card it came from.
  final String tag;
  final Widget overlay;

  /// Everything the gallery may use, when it stands beside the details. Otherwise it follows the width of the screen.
  final double? height;

  static const double _strip = 84;

  /// A whole photo of 3 by 4 and the small ones below it.
  static double heightFor(double width, int photos) => width * 4 / 3 + (photos > 1 ? _strip : 0);

  @override
  State<Gallery> createState() => _GalleryState();
}

class _GalleryState extends State<Gallery> {
  static const double _tallest = .68;

  final PageController _pages = PageController();
  int _index = 0;

  @override
  void dispose() {
    _pages.dispose();
    super.dispose();
  }

  void _show(int index) => _pages.animateToPage(index, duration: context.isStill ? const Duration(milliseconds: 1) : Motion.base, curve: Motion.enter);

  Future<void> _open(int index) async {
    final last = await openPhotos(context, widget.photos, start: index, name: widget.name, isProtected: true);
    if (last != null && _pages.hasClients) _pages.jumpToPage(last);
  }

  @override
  Widget build(BuildContext context) {
    final screen = MediaQuery.sizeOf(context);
    final photos = widget.photos.isEmpty ? const [''] : widget.photos;
    final given = widget.height;
    final height = given == null ? (screen.width * 4 / 3).clamp(0.0, screen.height * _tallest) : given - (photos.length > 1 ? Gallery._strip : 0);
    return Column(
      children: [
        SizedBox(
          height: height,
          child: Stack(
            children: [
              PageView.builder(
                controller: _pages,
                itemCount: photos.length,
                onPageChanged: (index) => setState(() => _index = index),
                itemBuilder: (_, index) {
                  // A cover screen is lower than any photo; the upper part has the face.
                  final photo = Photo(photos[index], framing: context.isCover ? const Framing(y: 18) : const Framing(), label: '${widget.name} photo ${index + 1} of ${photos.length}');
                  return GestureDetector(onTap: () => _open(index), child: index == 0 ? Hero(tag: widget.tag, child: photo) : photo);
                },
              ),
              widget.overlay,
              if (photos.length > 1) Positioned(left: 0, right: 0, bottom: 12, child: IgnorePointer(child: _Dots(count: photos.length, index: _index))),
            ],
          ),
        ),
        if (photos.length > 1)
          SizedBox(
            height: Gallery._strip,
            child: ListView.separated(
              scrollDirection: Axis.horizontal,
              padding: const EdgeInsets.fromLTRB(pageMargin, 10, pageMargin, 0),
              itemCount: photos.length,
              separatorBuilder: (_, _) => const SizedBox(width: 8),
              itemBuilder: (_, index) => Semantics(
                button: true,
                selected: index == _index,
                label: 'Photo ${index + 1}',
                child: GestureDetector(
                  onTap: () => _show(index),
                  child: AnimatedContainer(
                    duration: Motion.fast,
                    width: 58,
                    decoration: BoxDecoration(borderRadius: BorderRadius.circular(12), border: Border.all(width: 2, color: index == _index ? Gold.base : Colors.transparent)),
                    child: ClipRRect(borderRadius: BorderRadius.circular(10), child: Photo(photos[index])),
                  ),
                ),
              ),
            ),
          ),
      ],
    );
  }
}

class _Dots extends StatelessWidget {
  const _Dots({required this.count, required this.index});

  final int count;
  final int index;

  @override
  Widget build(BuildContext context) => Row(
        mainAxisAlignment: MainAxisAlignment.center,
        children: [
          for (var dot = 0; dot < count; dot++)
            AnimatedContainer(
              duration: Motion.base,
              margin: const EdgeInsets.symmetric(horizontal: 3),
              width: dot == index ? 20 : 6,
              height: 6,
              decoration: BoxDecoration(borderRadius: BorderRadius.circular(6), color: dot == index ? Gold.base : Colors.white70, boxShadow: const [BoxShadow(color: Colors.black26, blurRadius: 3)]),
            ),
        ],
      );
}
