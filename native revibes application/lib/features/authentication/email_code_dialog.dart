import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../app/theme/brand.dart';
import '../../app/window.dart';
import '../../core/errors/app_problem.dart';
import '../../data/repositories/session.dart';
import '../../shared/widgets/buttons.dart';
import '../../shared/widgets/messages.dart';

/// Asks for the 6-digit code sent by email. Answers the proof of the email, or null when it was closed.
Future<String?> askForEmailCode(BuildContext context, {required String email, required Future<void> Function() onResend}) => showDialog<String>(
  context: context,
  anchorPoint: handSide,
  barrierDismissible: false,
  builder: (_) => _EmailCodeDialog(email: email, onResend: onResend),
);

class _EmailCodeDialog extends ConsumerStatefulWidget {
  const _EmailCodeDialog({required this.email, required this.onResend});

  final String email;
  final Future<void> Function() onResend;

  @override
  ConsumerState<_EmailCodeDialog> createState() => _EmailCodeDialogState();
}

class _EmailCodeDialogState extends ConsumerState<_EmailCodeDialog> {
  static const int _length = 6;
  static const int _resendAfter = 30;

  final TextEditingController _code = TextEditingController();
  int _wait = _resendAfter;
  bool _isBusy = false;
  bool _isSending = false;
  String? _problem;
  late final Timer _clock;

  @override
  void initState() {
    super.initState();
    _clock = Timer.periodic(const Duration(seconds: 1), (_) {
      if (_wait > 0) setState(() => _wait--);
    });
  }

  @override
  void dispose() {
    _clock.cancel();
    _code.dispose();
    super.dispose();
  }

  Future<void> _check() async {
    if (_code.text.length != _length || _isBusy) return;
    setState(() {
      _isBusy = true;
      _problem = null;
    });
    try {
      final proof = await ref.read(sessionProvider.notifier).checkCode(widget.email, _code.text);
      if (mounted) Navigator.pop(context, proof);
    } on AppProblem catch (problem) {
      if (mounted) {
        setState(() {
          _isBusy = false;
          _problem = problem.message;
        });
      }
    }
  }

  Future<void> _resend() async {
    setState(() {
      _isSending = true;
      _problem = null;
    });
    String? problem;
    try {
      await widget.onResend();
    } on AppProblem catch (error) {
      problem = error.message;
    }
    if (!mounted) return;
    setState(() {
      _isSending = false;
      _problem = problem;
      if (problem == null) _wait = _resendAfter;
    });
  }

  @override
  Widget build(BuildContext context) => Dialog(
    insetPadding: const EdgeInsets.all(20),
    child: SingleChildScrollView(
      padding: const EdgeInsets.fromLTRB(24, 16, 12, 20),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              Expanded(child: Text('Check your email', style: context.texts.headlineSmall)),
              RoundButton(icon: Icons.close_rounded, label: 'Close', onPressed: () => Navigator.pop(context)),
            ],
          ),
          Padding(
            padding: const EdgeInsets.only(right: 12),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Text.rich(
                  TextSpan(
                    text: 'Enter the $_length-digit code we sent to ',
                    style: context.texts.bodyMedium?.copyWith(color: context.brand.muted),
                    children: [
                      TextSpan(
                        text: widget.email,
                        style: TextStyle(color: context.brand.ink, fontWeight: FontWeight.w600),
                      ),
                      const TextSpan(text: '.'),
                    ],
                  ),
                ),
                const SizedBox(height: 18),
                TextField(
                  controller: _code,
                  autofocus: true,
                  enabled: !_isBusy,
                  textAlign: TextAlign.center,
                  keyboardType: TextInputType.number,
                  autofillHints: const [AutofillHints.oneTimeCode],
                  inputFormatters: [FilteringTextInputFormatter.digitsOnly, LengthLimitingTextInputFormatter(_length)],
                  style: context.texts.headlineSmall?.copyWith(letterSpacing: 10),
                  decoration: const InputDecoration(hintText: '000000'),
                  onChanged: (_) {
                    setState(() {});
                    unawaited(_check());
                  },
                ),
                const SizedBox(height: 16),
                FormProblem(_problem),
                GoldButton(label: _isBusy ? 'Checking…' : 'Verify code', isBusy: _isBusy, isWide: true, onPressed: _code.text.length == _length ? _check : null),
                const SizedBox(height: 4),
                Center(
                  child: TextLink(
                    label: _isSending ? 'Sending…' : (_wait > 0 ? 'Send again in ${_wait}s' : 'Send a new code'),
                    color: context.brand.muted,
                    onPressed: _wait > 0 || _isSending ? null : _resend,
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    ),
  );
}
