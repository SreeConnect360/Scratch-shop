import 'package:flutter/gestures.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../app/navigation.dart';
import '../../app/theme/brand.dart';
import '../../data/repositories/catalog.dart';
import '../../shared/widgets/page_frame.dart';
import '../home/home_footer.dart';

/// A section of a text page. In [body], a line starting with "- " is a point and one with "1. " a step.
/// `[words](/page)` is a link, `**words**` stand out and `{email}` is the shop's address.
class TextSection {
  const TextSection(this.title, this.body);

  final String title;
  final String body;
}

class LegalPage extends StatelessWidget {
  const LegalPage({super.key, required this.title, required this.intro, required this.sections, this.date});

  final String title;
  final String intro;
  final String? date;
  final List<TextSection> sections;

  @override
  Widget build(BuildContext context) => PageFrame(
        title: '',
        child: NarrowList(
          children: [
            Semantics(header: true, child: Text(title, style: context.texts.headlineMedium)),
            const SizedBox(height: 12),
            RichWords(intro, style: context.texts.bodyLarge?.copyWith(color: context.brand.muted)),
            if (date != null) Padding(padding: const EdgeInsets.only(top: 12), child: Text(date!, style: context.texts.bodySmall)),
            const SizedBox(height: 22),
            for (final section in sections) ...[
              const Divider(),
              const SizedBox(height: 20),
              Semantics(header: true, child: Text(section.title, style: context.texts.titleLarge)),
              const SizedBox(height: 10),
              for (final line in section.body.trim().split('\n')) _Line(line.trim()),
              const SizedBox(height: 16),
            ],
          ],
        ),
      );
}

class _Line extends StatelessWidget {
  const _Line(this.line);

  static final RegExp _step = RegExp(r'^(\d+\.) (.*)$');

  final String line;

  @override
  Widget build(BuildContext context) {
    final step = _step.firstMatch(line);
    final mark = line.startsWith('- ') ? '•' : step?.group(1);
    final words = RichWords(mark == null ? line : (step?.group(2) ?? line.substring(2)), style: context.texts.bodyMedium?.copyWith(height: 1.6));
    return Padding(
      padding: const EdgeInsets.only(bottom: 8),
      child: mark == null
          ? words
          : Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [SizedBox(width: 24, child: Text(mark, style: context.texts.bodyMedium?.copyWith(height: 1.6, color: context.brand.accent))), Expanded(child: words)],
            ),
    );
  }
}

/// Text with links inside it.
class RichWords extends ConsumerStatefulWidget {
  const RichWords(this.text, {super.key, this.style});

  final String text;
  final TextStyle? style;

  @override
  ConsumerState<RichWords> createState() => _RichWordsState();
}

class _RichWordsState extends ConsumerState<RichWords> {
  static final RegExp _parts = RegExp(r'\[([^\]]+)\]\(([^)]+)\)|\*\*([^*]+)\*\*|\{email\}');

  final List<TapGestureRecognizer> _taps = [];

  void _forget() {
    for (final tap in _taps) {
      tap.dispose();
    }
    _taps.clear();
  }

  @override
  void dispose() {
    _forget();
    super.dispose();
  }

  InlineSpan _link(String words, VoidCallback onTap) {
    final tap = TapGestureRecognizer()..onTap = onTap;
    _taps.add(tap);
    return TextSpan(
      text: words,
      recognizer: tap,
      style: TextStyle(color: context.brand.ink, fontWeight: FontWeight.w600, decoration: TextDecoration.underline, decorationColor: Gold.base),
    );
  }

  List<InlineSpan> _read(String email) {
    final spans = <InlineSpan>[];
    var from = 0;
    for (final part in _parts.allMatches(widget.text)) {
      if (part.start > from) spans.add(TextSpan(text: widget.text.substring(from, part.start)));
      from = part.end;
      final page = part.group(2);
      if (page != null) {
        spans.add(_link(part.group(1)!, () => context.openPage(page)));
      } else if (part.group(3) != null) {
        spans.add(TextSpan(text: part.group(3), style: TextStyle(color: context.brand.ink, fontWeight: FontWeight.w600)));
      } else {
        spans.add(_link(email, () => contact(context, 'mailto:$email')));
      }
    }
    return [...spans, TextSpan(text: widget.text.substring(from))];
  }

  @override
  Widget build(BuildContext context) {
    _forget();
    return Text.rich(TextSpan(style: widget.style, children: _read(ref.watch(catalogProvider.select((catalog) => catalog.contact.email)))));
  }
}
