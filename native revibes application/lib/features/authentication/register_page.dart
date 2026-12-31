import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../app/theme/brand.dart';
import '../../core/errors/app_problem.dart';
import '../../data/repositories/session.dart';
import '../../data/rules/passwords.dart';
import '../../shared/widgets/buttons.dart';
import '../../shared/widgets/fields.dart';
import '../../shared/widgets/messages.dart';
import 'auth_frame.dart';
import 'email_code_dialog.dart';
import 'login_page.dart';

class RegisterPage extends ConsumerStatefulWidget {
  const RegisterPage({super.key});

  @override
  ConsumerState<RegisterPage> createState() => _RegisterPageState();
}

class _RegisterPageState extends ConsumerState<RegisterPage> with GoogleSignInOnPage {
  final TextEditingController _name = TextEditingController();
  final TextEditingController _email = TextEditingController();
  final TextEditingController _password = TextEditingController();
  final TextEditingController _again = TextEditingController();

  /// The proof belongs to one email; another one has to be verified again.
  ({String email, String proof})? _verified;
  bool _isSending = false;
  bool _isBusy = false;
  String? _emailProblem;
  String? _problem;

  bool get _isVerified => _verified?.email == _email.text.trim();

  @override
  void dispose() {
    for (final field in [_name, _email, _password, _again]) {
      field.dispose();
    }
    super.dispose();
  }

  Future<void> _verify() async {
    final email = _email.text.trim();
    if (!isEmail(email)) return setState(() => _emailProblem = 'Enter a valid email address first.');
    setState(() {
      _isSending = true;
      _emailProblem = null;
    });
    final sessions = ref.read(sessionProvider.notifier);
    try {
      await sessions.sendCode(email);
      if (!mounted) return;
      final proof = await askForEmailCode(context, email: email, onResend: () => sessions.sendCode(email));
      if (proof != null && mounted) setState(() => _verified = (email: email, proof: proof));
    } on AppProblem catch (problem) {
      if (mounted) setState(() => _emailProblem = problem.message);
    } finally {
      if (mounted) setState(() => _isSending = false);
    }
  }

  Future<void> _create() async {
    if (_isBusy) return;
    if (_name.text.trim().isEmpty) return setState(() => _problem = 'Enter your name.');
    if (!_isVerified) return setState(() => _emailProblem = 'Verify your email to create the account.');
    final problem = passwordProblem(_password.text, _again.text);
    if (problem != null) return setState(() => _problem = problem);
    setState(() {
      _isBusy = true;
      _problem = null;
    });
    try {
      final session = await ref.read(sessionProvider.notifier).register(name: _name.text, email: _verified!.email, password: _password.text, proof: _verified!.proof);
      TextInput.finishAutofillContext();
      welcome(session);
    } on AppProblem catch (error) {
      if (mounted) {
        setState(() {
          _isBusy = false;
          _problem = error.message;
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final differs = _again.text.isNotEmpty && _password.text != _again.text;
    return AuthFrame(
      title: 'Create account',
      intro: 'Save pieces you love, track orders and check out faster.',
      children: [
        GoogleSection(isBusy: isGoogleBusy, problem: googleProblem, onPressed: _isBusy ? null : signInWithGoogle),
        TextBox(label: 'Full name', controller: _name, icon: Icons.person_outline_rounded, formatters: nameLetters, capitalization: TextCapitalization.words, autofill: const [AutofillHints.name]),
        TextBox(
          label: 'Email',
          controller: _email,
          icon: Icons.mail_outline_rounded,
          hint: 'you@example.com',
          keyboard: TextInputType.emailAddress,
          autofill: const [AutofillHints.email],
          problem: _emailProblem,
          onChanged: (_) => setState(() => _emailProblem = null),
          end: _isVerified
              ? Padding(
                  padding: const EdgeInsets.only(right: 14),
                  child: Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Icon(Icons.check_circle_outline_rounded, size: 17, color: context.brand.success),
                      const SizedBox(width: 5),
                      Text('Verified', style: context.texts.titleSmall?.copyWith(color: context.brand.success)),
                    ],
                  ),
                )
              : Padding(
                  padding: const EdgeInsets.only(right: 8),
                  child: TextLink(label: _isSending ? 'Sending…' : 'Verify', onPressed: _isSending ? null : _verify),
                ),
        ),
        TextBox(
          label: 'Password',
          controller: _password,
          icon: Icons.lock_outline_rounded,
          isPassword: true,
          maxLength: passwordMaxLength,
          autofill: const [AutofillHints.newPassword],
          onChanged: (_) => setState(() => _problem = null),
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
          onSubmitted: _create,
        ),
        FormProblem(_problem),
        GoldButton(label: _isBusy ? 'Creating account…' : 'Create account', isBusy: _isBusy, isWide: true, onPressed: isGoogleBusy ? null : _create),
        const SizedBox(height: 14),
        Wrap(
          alignment: WrapAlignment.center,
          crossAxisAlignment: WrapCrossAlignment.center,
          children: [
            const Text('Already have an account?'),
            TextLink(label: 'Sign in', onPressed: () => context.pushReplacement('/login')),
          ],
        ),
      ],
    );
  }
}
