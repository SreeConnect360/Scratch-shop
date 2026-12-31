import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../app/navigation.dart';
import '../../core/errors/app_problem.dart';
import '../../data/models/session.dart';
import '../../data/repositories/services.dart';
import '../../data/repositories/session.dart';
import '../../data/rules/passwords.dart';
import '../../shared/widgets/buttons.dart';
import '../../shared/widgets/fields.dart';
import '../../shared/widgets/messages.dart';
import 'auth_frame.dart';

class LoginPage extends ConsumerStatefulWidget {
  const LoginPage({super.key});

  @override
  ConsumerState<LoginPage> createState() => _LoginPageState();
}

class _LoginPageState extends ConsumerState<LoginPage> with GoogleSignInOnPage {
  final TextEditingController _email = TextEditingController();
  final TextEditingController _password = TextEditingController();
  bool _isBusy = false;
  String? _problem;

  @override
  void dispose() {
    _email.dispose();
    _password.dispose();
    super.dispose();
  }

  Future<void> _signIn() async {
    if (_isBusy) return;
    if (!isEmail(_email.text)) return setState(() => _problem = 'Enter your full email address.');
    if (_password.text.isEmpty) return setState(() => _problem = 'Enter your password.');
    FocusManager.instance.primaryFocus?.unfocus();
    setState(() {
      _isBusy = true;
      _problem = null;
    });
    try {
      final session = await ref.read(sessionProvider.notifier).signIn(_email.text, _password.text);
      TextInput.finishAutofillContext();
      welcome(session);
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
  Widget build(BuildContext context) => AuthFrame(
    title: 'Sign in',
    intro: 'Welcome back. Pick up where you left off.',
    children: [
      GoogleSection(isBusy: isGoogleBusy, problem: googleProblem, onPressed: _isBusy ? null : signInWithGoogle),
      TextBox(
        label: 'Email',
        controller: _email,
        icon: Icons.mail_outline_rounded,
        hint: 'you@example.com',
        keyboard: TextInputType.emailAddress,
        autofill: const [AutofillHints.email],
      ),
      TextBox(
        label: 'Password',
        controller: _password,
        icon: Icons.lock_outline_rounded,
        isPassword: true,
        action: TextInputAction.done,
        autofill: const [AutofillHints.password],
        onSubmitted: _signIn,
      ),
      Align(
        alignment: Alignment.centerRight,
        child: TextLink(
          label: 'Forgot password?',
          onPressed: () => context.push('/forgot-password', extra: _email.text.trim()),
        ),
      ),
      const SizedBox(height: 6),
      FormProblem(_problem),
      GoldButton(label: _isBusy ? 'Signing in…' : 'Sign in', isBusy: _isBusy, isWide: true, onPressed: isGoogleBusy ? null : _signIn),
      const SizedBox(height: 14),
      Wrap(
        alignment: WrapAlignment.center,
        crossAxisAlignment: WrapCrossAlignment.center,
        children: [
          const Text('New to ReeVibes?'),
          TextLink(label: 'Create an account', onPressed: () => context.pushReplacement('/register')),
        ],
      ),
    ],
  );
}

/// Signing in with Google works the same on the sign-in and the register page.
mixin GoogleSignInOnPage<T extends ConsumerStatefulWidget> on ConsumerState<T> {
  bool isGoogleBusy = false;
  String? googleProblem;

  Future<void> signInWithGoogle() async {
    setState(() {
      isGoogleBusy = true;
      googleProblem = null;
    });
    String? problem;
    try {
      final proof = await ref.read(googleAccountProvider).choose();
      if (proof != null) return welcome(await ref.read(sessionProvider.notifier).signInWithGoogle(proof));
    } on AppProblem catch (error) {
      problem = error.message;
    }
    if (mounted) {
      setState(() {
        isGoogleBusy = false;
        googleProblem = problem;
      });
    }
  }

  void welcome(Session session) {
    if (!mounted) return;
    unawaited(HapticFeedback.mediumImpact());
    context.leavePage();
    showMessage(null, session.firstName.isEmpty ? 'Welcome!' : 'Welcome, ${session.firstName}!');
  }
}
