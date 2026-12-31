import 'package:flutter/material.dart';

import '../../app/theme/brand.dart';
import '../../core/utils/format.dart';
import '../../data/models/order.dart';
import '../../shared/widgets/buttons.dart';

/// Where a parcel is, as steps with ticks. A notice takes their place when they no longer apply.
class TimelineView extends StatelessWidget {
  const TimelineView(this.timeline, {super.key});

  final Timeline timeline;

  @override
  Widget build(BuildContext context) {
    final brand = context.brand;
    final notice = timeline.notice;
    if (notice != null) {
      return Container(
        padding: const EdgeInsets.all(14),
        decoration: BoxDecoration(color: brand.surface2, borderRadius: BorderRadius.circular(14)),
        child: Row(children: [Icon(Icons.info_outline_rounded, size: 20, color: brand.accent), const SizedBox(width: 10), Expanded(child: Text(notice))]),
      );
    }
    final last = timeline.steps.length - 1;
    Widget line(bool isShown, bool isDone) => Expanded(child: Container(height: 2, color: !isShown ? Colors.transparent : (isDone ? Gold.base : brand.border)));
    return Semantics(
      label: 'Step ${timeline.current + 1} of ${timeline.steps.length}: ${timeline.steps[timeline.current]}',
      excludeSemantics: true,
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          for (final (index, step) in timeline.steps.indexed)
            Expanded(
              child: Column(
                children: [
                  Row(
                    children: [
                      line(index > 0, index <= timeline.current),
                      Container(
                        width: 22,
                        height: 22,
                        decoration: BoxDecoration(
                          shape: BoxShape.circle,
                          color: index <= timeline.current ? Gold.base : brand.card,
                          border: Border.all(width: 2, color: index <= timeline.current ? Gold.base : brand.border),
                        ),
                        child: index <= timeline.current ? const Icon(Icons.check_rounded, size: 14, color: Gold.ink) : null,
                      ),
                      line(index < last, index < timeline.current),
                    ],
                  ),
                  const SizedBox(height: 6),
                  Text(
                    step,
                    textAlign: TextAlign.center,
                    style: context.texts.labelSmall?.copyWith(fontSize: 10.5, fontWeight: index == timeline.current ? FontWeight.w700 : FontWeight.w400, color: index <= timeline.current ? brand.ink : brand.muted),
                  ),
                ],
              ),
            ),
        ],
      ),
    );
  }
}

/// Every scan of the courier, newest first.
class TrackingList extends StatefulWidget {
  const TrackingList(this.events, {super.key});

  final List<TrackingEvent> events;

  @override
  State<TrackingList> createState() => _TrackingListState();
}

class _TrackingListState extends State<TrackingList> {
  static const int _shown = 4;

  bool _isAll = false;

  @override
  Widget build(BuildContext context) {
    final events = widget.events;
    final visible = _isAll ? events : events.take(_shown).toList();
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        for (final (index, event) in visible.indexed)
          IntrinsicHeight(
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                SizedBox(
                  width: 18,
                  child: Column(
                    children: [
                      Container(width: 9, height: 9, margin: const EdgeInsets.only(top: 6), decoration: BoxDecoration(shape: BoxShape.circle, color: index == 0 ? Gold.base : context.brand.border)),
                      if (index < visible.length - 1) Expanded(child: Container(width: 1.5, color: context.brand.border)),
                    ],
                  ),
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: Padding(
                    padding: const EdgeInsets.only(bottom: 12),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(event.title, style: index == 0 ? context.texts.titleSmall : context.texts.bodyMedium),
                        Text([formatMoment(event.at), event.place ?? ''].where((part) => part.isNotEmpty).join(' · '), style: context.texts.bodySmall),
                      ],
                    ),
                  ),
                ),
              ],
            ),
          ),
        if (!_isAll && events.length > _shown) TextLink(label: 'Show all ${events.length} updates', onPressed: () => setState(() => _isAll = true)),
      ],
    );
  }
}
