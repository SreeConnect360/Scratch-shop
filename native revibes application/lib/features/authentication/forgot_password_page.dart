import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../app/navigation.dart';
import '../../core/errors/app_problem.dart';
import '../../data/repositories/session.dart';
import '../../data/rules/passwords.dart';
import '../../shared/widgets/buttons.dart';
import '../../shared/widgets/fields.dart';
import '../../shared/widgets/messages.dart';
import 'auth_frame.dart';
import 'email_code_dialog.dart';

class ForgotPasswordPage extends ConsumerStatefulWidget {
  const ForgotPasswordPage({super.key, this.email = ''});

  /// What was already typed on the sign-in page.
  final String email;

  @override
  ConsumerState<ForgotPasswordPage> createState() => _ForgotPasswordPageState();
}

class _ForgotPasswordPageState extends ConsumerState<ForgotPasswordPage> {
  late final TextEditingController _email = TextEditingController(text: widget.email);
  final TextEditingController _password = TextEditingController();
  final TextEditingController _again = TextEditingController();
  String? _proof;
  bool _isBusy = false;
  String? _problem;

  @override
  void dispose() {
    for (final field in [_email, _password, _again]) {
      field.dispose();
    }
    super.dispose();
  }

  Future<void> _run(Future<void> Function() job) async {
    if (_isBusy) return;
    setState(() {
      _isBusy = true;
      _problem = null;
    });
    try {
      await job();
    } on AppProblem catch (problem) {
      // The proof can expire while the form is open; the typed password is kept.
      if (mounted) {
        setState(() {
          _problem = problem.message;
          _proof = problem.message.toLowerCase().contains('verif') ? null : _proof;
        });
      }
    } finally {
      if (mounted) setState(() => _isBusy = false);
    }
  }

  Future<void> _sendCode() => _run(() async {
    final email = _email.text.trim();
    if (!isEmail(email)) throw const AppProblem('Please enter a valid email address.');
    final sessions = ref.read(sessionProvider.notifier);
    await sessions.sendResetCode(email);
    if (!mounted) return;
    final proof = await askForEmailCode(context, email: email, onResend: () => sessions.sendResetCode(email));
    if (proof != null && mounted) setState(() => _proof = proof);
  });

  Future<void> _reset() => _run(() async {
    final problem = passwordProblem(_password.text, _again.text);
    if (problem != null) throw AppProblem(problem);
    await ref.read(sessionProvider.notifier).resetPassword(email: _email.text, password: _password.text, proof: _proof!);
    if (!mounted) return;
    context.leavePage();
    showMessage(null, 'Password updated. Sign in with the new one.');
  });

  @override
  Widget build(BuildContext context) {
    if (_proof == null) {
      return AuthFrame(
        title: 'Recover password',
        intro: "Enter the email you registered with and we'll send a code to confirm it's you.",
        children: [
          TextBox(
            label: 'Email',
            controller: _email,
            icon: Icons.mail_outline_rounded,
            hint: 'you@example.com',
            keyboard: TextInputType.emailAddress,
            action: TextInputAction.done,
            autofill: const [AutofillHints.email],
            onSubmitted: _sendCode,
          ),
          FormProblem(_problem),
          GoldButton(label: _isBusy ? 'Sending…' : 'Send code', isBusy: _isBusy, isWide: true, onPressed: _sendCode),
        ],
      );
    }
    final differs = _again.text.isNotEmpty && _password.text != _again.text;
    return AuthFrame(
      title: 'New password',
      intro: 'Choose a new password for ${_email.text.trim()}.',
      children: [
        TextBox(
          label: 'New password',
          controller: _password,
          icon: Icons.lock_outline_rounded,
          isPassword: true,
          maxLength: passwordMaxLength,
          autofill: const [AutofillHints.newPassword],
          onChanged: (_) => setState(() {}),
        ),
        PasswordChecklist(_password.text),
        TextBox(
          label: 'Confirm password',
          controller: _again,
          icon: Icons.lock_outline_rounded,
          isPassword: true,
          maxLength: passwordMaxLength,
          action: TextInputAction.done,
          problem: differs ? 'Passwords do not match' : null,
          onChanged: (_) => setState(() {}),
          onSubmitted: _reset,
        ),
        FormProblem(_problem),
        GoldButton(label: _isBusy ? 'Updating…' : 'Update password', isBusy: _isBusy, isWide: true, onPressed: _reset),
      ],
    );
  }
}
