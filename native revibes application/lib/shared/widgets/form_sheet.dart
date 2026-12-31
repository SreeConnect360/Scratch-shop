import 'package:flutter/material.dart';

import '../../app/theme/brand.dart';
import 'photo.dart';

/// Opens a form from the bottom of the screen. It moves up with the keyboard.
Future<T?> showFormSheet<T>(BuildContext context, Widget form) => showModalBottomSheet<T>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      builder: (_) => form,
    );

/// The common frame of those forms: a photo, a title, a line of text and the fields.
class FormSheet extends StatelessWidget {
  const FormSheet({super.key, required this.title, this.text = '', this.image, required this.children});

  final String title;
  final String text;
  final String? image;
  final List<Widget> children;

  @override
  Widget build(BuildContext context) => SingleChildScrollView(
        padding: EdgeInsets.fromLTRB(20, 0, 20, 24 + MediaQuery.viewInsetsOf(context).bottom + MediaQuery.viewPaddingOf(context).bottom),
        child: Center(
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: formWidth),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Row(
                  children: [
                    if (image != null && image!.isNotEmpty) ...[ClipRRect(borderRadius: BorderRadius.circular(12), child: SizedBox(width: 60, height: 76, child: Photo(image!))), const SizedBox(width: 14)],
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Semantics(header: true, child: Text(title, style: context.texts.titleLarge)),
                          if (text.isNotEmpty) Padding(padding: const EdgeInsets.only(top: 4), child: Text(text, style: context.texts.bodyMedium?.copyWith(color: context.brand.muted))),
                        ],
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 18),
                ...children,
              ],
            ),
          ),
        ),
      );
}

/// A box with a thin edge, for groups of details.
class InfoCard extends StatelessWidget {
  const InfoCard({super.key, required this.child, this.padding = const EdgeInsets.all(16), this.isMarked = false});

  final Widget child;
  final EdgeInsets padding;
  final bool isMarked;

  @override
  Widget build(BuildContext context) => Container(
        width: double.infinity,
        padding: padding,
        clipBehavior: Clip.antiAlias,
        decoration: BoxDecoration(color: context.brand.card, borderRadius: BorderRadius.circular(18), border: Border.all(color: isMarked ? Gold.base : context.brand.border)),
        child: Material(type: MaterialType.transparency, child: child),
      );
}
