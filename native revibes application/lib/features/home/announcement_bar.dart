import 'dart:async';

import 'package:flutter/material.dart';

import '../../app/navigation.dart';
import '../../app/theme/brand.dart';
import '../../data/rules/homepage.dart';

/// The admin's one-line message, with a countdown when it ends at a set time.
class AnnouncementBar extends StatefulWidget {
  const AnnouncementBar(this.announcement, {super.key});

  final Announcement announcement;

  @override
  State<AnnouncementBar> createState() => _AnnouncementBarState();
}

class _AnnouncementBarState extends State<AnnouncementBar> {
  Timer? _everySecond;

  @override
  void initState() {
    super.initState();
    if (widget.announcement.endsAt != null) _everySecond = Timer.periodic(const Duration(seconds: 1), (_) => setState(() {}));
  }

  @override
  void dispose() {
    _everySecond?.cancel();
    super.dispose();
  }

  static String _left(Duration left) {
    String two(int number) => '$number'.padLeft(2, '0');
    final days = left.inDays > 0 ? '${left.inDays}d ' : '';
    return '$days${two(left.inHours % 24)}:${two(left.inMinutes % 60)}:${two(left.inSeconds % 60)}';
  }

  @override
  Widget build(BuildContext context) {
    final announcement = widget.announcement;
    final left = announcement.endsAt?.difference(DateTime.now());
    if (left != null && left.isNegative) return const SizedBox.shrink();
    final color = Color(announcement.color);
    final ink = ThemeData.estimateBrightnessForColor(color) == Brightness.dark ? Colors.white : Gold.ink;
    return Material(
      color: color,
      child: InkWell(
        onTap: announcement.link.isEmpty ? null : () => context.openLink(announcement.link),
        child: Container(
          width: double.infinity,
          constraints: const BoxConstraints(minHeight: 36),
          padding: const EdgeInsets.symmetric(horizontal: pageMargin, vertical: 7),
          alignment: Alignment.center,
          child: Text.rich(
            TextSpan(
              text: announcement.text,
              children: [
                if (left != null) TextSpan(text: '   ${_left(left)}', style: const TextStyle(fontWeight: FontWeight.w700, fontFeatures: [FontFeature.tabularFigures()])),
              ],
            ),
            textAlign: TextAlign.center,
            style: context.texts.labelMedium?.copyWith(color: ink, fontWeight: FontWeight.w500),
          ),
        ),
      ),
    );
  }
}
