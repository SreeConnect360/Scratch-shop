import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/errors/app_problem.dart';
import '../../data/models/order.dart';
import '../../data/repositories/catalog.dart';
import '../../data/repositories/orders.dart';
import '../../shared/widgets/buttons.dart';
import '../../shared/widgets/fields.dart';
import '../../shared/widgets/form_sheet.dart';
import '../../shared/widgets/messages.dart';
import '../../shared/widgets/photo_picker.dart';
import '../../shared/widgets/star_picker.dart';

/// Only for pieces that were delivered to this customer; the server checks it too.
Future<void> showReview(BuildContext context, Purchase purchase, {int stars = 0}) => showFormSheet<void>(context, ReviewSheet(purchase, stars: stars));

class ReviewSheet extends ConsumerStatefulWidget {
  const ReviewSheet(this.purchase, {super.key, this.stars = 0});

  final Purchase purchase;

  /// Already tapped before the sheet opened.
  final int stars;

  @override
  ConsumerState<ReviewSheet> createState() => _ReviewSheetState();
}

class _ReviewSheetState extends ConsumerState<ReviewSheet> {
  static const int _longest = 1000;

  late final MyReview? _known = widget.purchase.review;
  late final TextEditingController _comment = TextEditingController(text: _known?.comment);
  late int _rating = widget.stars > 0 ? widget.stars : _known?.rating ?? 0;
  late List<PickedPhoto> _photos = [for (final url in _known?.photos ?? const <String>[]) SavedPhoto(url)];
  bool _isBusy = false;
  String? _problem;

  @override
  void dispose() {
    _comment.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    if (_rating == 0) return setState(() => _problem = 'Tap a star to give your rating.');
    setState(() {
      _isBusy = true;
      _problem = null;
    });
    try {
      await ref.read(ordersProvider.notifier).saveReview(
        productId: widget.purchase.productId,
        rating: _rating,
        comment: _comment.text.trim(),
        photos: [for (final photo in _photos) photo.forServer],
      );
      unawaited(ref.read(catalogProvider.notifier).refresh());
      if (!mounted) return;
      Navigator.pop(context);
      showMessage(null, _known == null ? 'Thank you for your review.' : 'Your review is updated.');
    } on AppProblem catch (problem) {
      if (mounted) {
        setState(() {
          _isBusy = false;
          _problem = problem.message;
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) => FormSheet(
        title: _known == null ? 'How is it?' : 'Change your review',
        text: widget.purchase.name,
        image: widget.purchase.image,
        children: [
          StarPicker(value: _rating, onChanged: (stars) => setState(() => _rating = stars)),
          const SizedBox(height: 14),
          TextBox(label: 'Your review', isOptional: true, controller: _comment, hint: 'How does it fit? How does the fabric feel?', maxLines: 4, maxLength: _longest, capitalization: TextCapitalization.sentences),
          PhotoPicker(photos: _photos, onChanged: (photos) => setState(() => _photos = photos)),
          FormProblem(_problem),
          GoldButton(label: _known == null ? 'Post review' : 'Save changes', isBusy: _isBusy, isWide: true, onPressed: _save),
        ],
      );
}
