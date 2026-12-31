import 'package:flutter/material.dart';

import '../../app/navigation.dart';
import '../../app/theme/brand.dart';
import '../../data/rules/passwords.dart';
import '../../shared/animations/reveal.dart';
import '../../shared/widgets/buttons.dart';
import '../../shared/widgets/messages.dart';
import '../../shared/widgets/states.dart';

/// Shared frame for sign in, register and password recovery.
class AuthFrame extends StatelessWidget {
  const AuthFrame({super.key, required this.title, required this.intro, required this.children});

  final String title;
  final String intro;
  final List<Widget> children;

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(
      leading: RoundButton(icon: Icons.arrow_back_rounded, label: 'Back', onPressed: context.leavePage),
      title: Image.asset('assets/images/logo.webp', height: 24, semanticLabel: 'ReeVibes'),
      centerTitle: true,
    ),
    body: SafeArea(
      top: false,
      child: Column(
        children: [
          Expanded(
            child: Center(
              child: SingleChildScrollView(
                keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
                padding: const EdgeInsets.fromLTRB(22, 12, 22, 28),
                child: ConstrainedBox(
                  constraints: const BoxConstraints(maxWidth: 440),
                  child: Reveal(
                    child: AutofillGroup(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        children: [
                          Semantics(header: true, child: Text(title, style: context.texts.displaySmall)),
                          const SizedBox(height: 8),
                          Text(intro, style: context.texts.bodyMedium?.copyWith(color: context.brand.muted)),
                          const SizedBox(height: 26),
                          ...children,
                        ],
                      ),
                    ),
                  ),
                ),
              ),
            ),
          ),
          const OfflineBar(),
        ],
      ),
    ),
  );
}

/// The quickest way in, so it stands above the email form.
class GoogleSection extends StatelessWidget {
  const GoogleSection({super.key, required this.isBusy, required this.problem, required this.onPressed});

  final bool isBusy;
  final String? problem;
  final VoidCallback? onPressed;

  @override
  Widget build(BuildContext context) => Column(
    children: [
      LineButton(
        label: isBusy ? 'Signing in…' : 'Continue with Google',
        isBusy: isBusy,
        isWide: true,
        icon: const CustomPaint(size: Size.square(18), painter: _GoogleMark()),
        onPressed: onPressed,
      ),
      const SizedBox(height: 16),
      FormProblem(problem),
      Row(
        children: [
          const Expanded(child: Divider()),
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 14),
            child: Text('or use your email', style: context.texts.bodySmall),
          ),
          const Expanded(child: Divider()),
        ],
      ),
      const SizedBox(height: 18),
    ],
  );
}

/// Google's four-colour G.
class _GoogleMark extends CustomPainter {
  const _GoogleMark();

  static const double _degree = 3.14159265 / 180;

  @override
  void paint(Canvas canvas, Size size) {
    final width = size.width * .2;
    final ring = (Offset.zero & size).deflate(width / 2);
    void arc(double from, double sweep, Color color) => canvas.drawArc(
      ring,
      from * _degree,
      sweep * _degree,
      false,
      Paint()
        ..color = color
        ..style = PaintingStyle.stroke
        ..strokeWidth = width,
    );
    arc(-150, 108, const Color(0xFFEA4335));
    arc(150, 62, const Color(0xFFFBBC05));
    arc(42, 110, const Color(0xFF34A853));
    arc(-4, 48, const Color(0xFF4285F4));
    canvas.drawRect(Rect.fromLTWH(size.width * .5, size.height * .5 - width / 2, size.width * .5, width), Paint()..color = const Color(0xFF4285F4));
  }

  @override
  bool shouldRepaint(_GoogleMark old) => false;
}

/// What the password still needs. A rule leaves when it is met, and the box with the last one.
class PasswordChecklist extends StatelessWidget {
  const PasswordChecklist(this.password, {super.key});

  final String password;

  @override
  Widget build(BuildContext context) {
    final missing = [
      if (password.isNotEmpty)
        for (final rule in passwordRules)
          if (!rule.isMet(password)) rule.label,
    ];
    return AnimatedSize(
      duration: context.isStill ? Duration.zero : Motion.base,
      curve: Motion.enter,
      alignment: Alignment.topCenter,
      child: missing.isEmpty
          ? const SizedBox(width: double.infinity)
          : Container(
              width: double.infinity,
              margin: const EdgeInsets.only(bottom: 16),
              padding: const EdgeInsets.all(14),
              decoration: BoxDecoration(color: context.brand.surface, borderRadius: BorderRadius.circular(14)),
              child: Semantics(
                liveRegion: true,
                child: Column(
                  children: [
                    for (final rule in missing)
                      Padding(
                        padding: const EdgeInsets.symmetric(vertical: 2.5),
                        child: Row(
                          children: [
                            Icon(Icons.circle_outlined, size: 15, color: context.brand.muted, semanticLabel: 'Still needed'),
                            const SizedBox(width: 8),
                            Expanded(child: Text(rule, style: context.texts.bodySmall)),
                          ],
                        ),
                      ),
                  ],
                ),
              ),
            ),
    );
  }
}
