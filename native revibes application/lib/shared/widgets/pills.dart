import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../../app/theme/brand.dart';

/// Choices in a sideways line, with a gold highlight that glides to the chosen one.
class Pills extends StatefulWidget {
  const Pills({super.key, required this.names, required this.chosen, required this.onChosen, this.padding = const EdgeInsets.symmetric(horizontal: pageMargin)});

  final List<String> names;
  final String chosen;
  final ValueChanged<String> onChosen;
  final EdgeInsets padding;

  @override
  State<Pills> createState() => _PillsState();
}

class _PillsState extends State<Pills> {
  static const double _height = 40;
  static const double _gap = 8;

  Map<String, GlobalKey> _keys = {};
  final GlobalKey _line = GlobalKey();
  ({double left, double width})? _spot;

  @override
  void initState() {
    super.initState();
    _measureSoon();
  }

  @override
  void didUpdateWidget(Pills old) {
    super.didUpdateWidget(old);
    _measureSoon();
  }

  void _measureSoon() {
    _keys = {for (final name in widget.names) name: _keys[name] ?? GlobalKey()};
    WidgetsBinding.instance.addPostFrameCallback((_) => _measure());
  }

  void _measure() {
    if (!mounted) return;
    final pill = _keys[widget.chosen]?.currentContext?.findRenderObject() as RenderBox?;
    final line = _line.currentContext?.findRenderObject() as RenderBox?;
    if (pill == null || line == null) {
      if (_spot != null) setState(() => _spot = null);
      return;
    }
    final spot = (left: pill.localToGlobal(Offset.zero, ancestor: line).dx, width: pill.size.width);
    if (spot != _spot) setState(() => _spot = spot);
    Scrollable.ensureVisible(_keys[widget.chosen]!.currentContext!, alignment: .5, duration: context.isStill ? Duration.zero : Motion.base, curve: Motion.enter);
  }

  @override
  Widget build(BuildContext context) => SingleChildScrollView(
        scrollDirection: Axis.horizontal,
        padding: widget.padding,
        child: Stack(
          key: _line,
          children: [
            Row(children: [for (final (index, name) in widget.names.indexed) Padding(padding: EdgeInsets.only(left: index == 0 ? 0 : _gap), child: _outline(name))]),
            if (_spot != null)
              AnimatedPositioned(
                duration: context.isStill ? Duration.zero : const Duration(milliseconds: 320),
                curve: Curves.easeOutBack,
                left: _spot!.left,
                width: _spot!.width,
                top: 0,
                height: _height,
                child: DecoratedBox(decoration: BoxDecoration(color: Gold.base, borderRadius: BorderRadius.circular(99))),
              ),
            Row(children: [for (final (index, name) in widget.names.indexed) Padding(padding: EdgeInsets.only(left: index == 0 ? 0 : _gap), child: _word(name))]),
          ],
        ),
      );

  Widget _outline(String name) => Container(
        key: _keys[name],
        height: _height,
        padding: const EdgeInsets.symmetric(horizontal: 16),
        alignment: Alignment.center,
        decoration: BoxDecoration(color: context.brand.card, borderRadius: BorderRadius.circular(99), border: Border.all(color: context.brand.ink.withValues(alpha: .12))),
        child: ExcludeSemantics(child: Text(name, style: context.texts.labelMedium?.copyWith(color: Colors.transparent))),
      );

  Widget _word(String name) {
    final isChosen = name == widget.chosen;
    return Semantics(
      button: true,
      selected: isChosen,
      child: GestureDetector(
        behavior: HitTestBehavior.opaque,
        onTap: () {
          HapticFeedback.selectionClick();
          widget.onChosen(name);
        },
        child: Container(
          height: _height,
          padding: const EdgeInsets.symmetric(horizontal: 17),
          alignment: Alignment.center,
          child: Text(name, style: context.texts.labelMedium?.copyWith(color: isChosen ? Gold.ink : context.brand.muted)),
        ),
      ),
    );
  }
}
