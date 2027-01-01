import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../app/theme/brand.dart';
import '../../core/errors/app_problem.dart';
import '../../data/repositories/orders.dart';
import '../../data/repositories/services.dart';
import '../home/shell.dart';
import '../../shared/widgets/buttons.dart';
import '../../shared/widgets/messages.dart';
import '../../shared/widgets/page_frame.dart';
import '../../shared/widgets/photo.dart';
import '../../shared/widgets/states.dart';

/// The invoice as the server made it, with a button that keeps it on the phone.
class InvoicePage extends ConsumerStatefulWidget {
  const InvoicePage({super.key, required this.orderId});

  final String orderId;

  @override
  ConsumerState<InvoicePage> createState() => _InvoicePageState();
}

class _InvoicePageState extends ConsumerState<InvoicePage> {
  static const int _sharpness = 1600;
  static const double _paperShape = 210 / 297;

  Uint8List? _file;
  List<Uint8List> _pages = const [];
  AppProblem? _problem;
  bool _isSaving = false;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    if (_problem != null) setState(() => _problem = null);
    try {
      final file = await ref.read(ordersProvider.notifier).invoice(widget.orderId);
      final pages = await ref.read(documentsProvider).pages(file, width: _sharpness);
      if (!mounted) return;
      setState(() {
        _file = file;
        _pages = pages;
      });
    } on AppProblem catch (problem) {
      if (mounted) setState(() => _problem = problem);
    }
  }

  Future<void> _download() async {
    setState(() => _isSaving = true);
    final documents = ref.read(documentsProvider);
    try {
      final saved = await documents.save(_file!, name: 'ReeVibes-invoice-${widget.orderId}.pdf');
      unawaited(HapticFeedback.mediumImpact());
      if (saved != null) showMessage(null, 'The invoice is in your Downloads.', action: 'Open', onAction: () => documents.open(saved));
    } on AppProblem catch (problem) {
      showMessage(null, problem.message, isProblem: true);
    } finally {
      if (mounted) setState(() => _isSaving = false);
    }
  }

  @override
  Widget build(BuildContext context) => PageFrame(
        tab: ShopTab.account,
        title: 'Invoice',
        bottom: _pages.isEmpty
            ? null
            : DecoratedBox(
                decoration: BoxDecoration(color: context.brand.background, border: Border(top: BorderSide(color: context.brand.border))),
                child: SafeArea(
                  top: false,
                  child: Padding(
                    padding: const EdgeInsets.symmetric(horizontal: pageMargin, vertical: 10),
                    child: GoldButton(label: 'Download', icon: const Icon(Icons.download_rounded), isBusy: _isSaving, isWide: true, onPressed: _download),
                  ),
                ),
              ),
        child: _problem != null
            ? Center(child: SingleChildScrollView(child: ProblemNotice(_problem!, onRetry: _load)))
            : NarrowList(
                children: [
                  if (_pages.isEmpty)
                    Semantics(label: 'Loading the invoice', child: const AspectRatio(aspectRatio: _paperShape, child: Shimmer(radius: 10)))
                  else
                    for (final (index, page) in _pages.indexed)
                      Container(
                        margin: const EdgeInsets.only(bottom: 14),
                        clipBehavior: Clip.antiAlias,
                        decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(10), border: Border.all(color: context.brand.border)),
                        child: InteractiveViewer(maxScale: 4, child: Image.memory(page, semanticLabel: 'Page ${index + 1} of the invoice', gaplessPlayback: true)),
                      ),
                ],
              ),
      );
}
