import 'package:flutter/material.dart';

import '../../app/theme/brand.dart';
import '../../app/window.dart';

/// Reaches messages from places that have no screen of their own.
final GlobalKey<ScaffoldMessengerState> messengerKey = GlobalKey();

const Duration _shortly = Duration(seconds: 3);
const Duration _longer = Duration(seconds: 6);

/// A short note at the bottom of the screen. The newest replaces the one before.
void showMessage(BuildContext? context, String text, {String? action, VoidCallback? onAction, bool isProblem = false}) {
  final messenger = messengerKey.currentState ?? (context == null ? null : ScaffoldMessenger.maybeOf(context));
  if (messenger == null) return;
  messenger
    ..clearSnackBars()
    ..showSnackBar(SnackBar(
      duration: action != null || isProblem ? _longer : _shortly,
      persist: false,
      content: Row(
        children: [
          Icon(isProblem ? Icons.error_outline_rounded : Icons.check_circle_outline_rounded, size: 20, color: isProblem ? const Color(0xFFFB7185) : Gold.soft),
          const SizedBox(width: 10),
          Expanded(child: Text(text)),
        ],
      ),
      action: action == null ? null : SnackBarAction(label: action, onPressed: onAction ?? () {}),
    ));
}

/// Asks before something that can't be taken back. Answers true only for a clear yes.
Future<bool> askToConfirm(BuildContext context, {required String title, required String text, required String confirm, String cancel = 'Keep it', bool isDanger = true}) async {
  final answer = await showDialog<bool>(
    context: context,
    anchorPoint: handSide,
    builder: (dialog) => AlertDialog(
      title: Text(title),
      content: Text(text),
      actions: [
        TextButton(onPressed: () => Navigator.pop(dialog, false), child: Text(cancel, style: TextStyle(color: context.brand.ink))),
        TextButton(onPressed: () => Navigator.pop(dialog, true), child: Text(confirm, style: TextStyle(color: isDanger ? context.brand.danger : context.brand.accent, fontWeight: FontWeight.w700))),
      ],
    ),
  );
  return answer ?? false;
}

/// A red note inside a form.
class FormProblem extends StatelessWidget {
  const FormProblem(this.message, {super.key});

  final String? message;

  @override
  Widget build(BuildContext context) => AnimatedSize(
        duration: Motion.base,
        curve: Motion.enter,
        alignment: Alignment.topCenter,
        child: message == null
            ? const SizedBox(width: double.infinity)
            : Semantics(
                liveRegion: true,
                child: Container(
                  width: double.infinity,
                  margin: const EdgeInsets.only(bottom: 14),
                  padding: const EdgeInsets.all(14),
                  decoration: BoxDecoration(
                    color: context.brand.danger.withValues(alpha: .08),
                    borderRadius: BorderRadius.circular(16),
                    border: Border.all(color: context.brand.danger.withValues(alpha: .3)),
                  ),
                  child: Row(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Icon(Icons.error_outline_rounded, size: 19, color: context.brand.danger),
                      const SizedBox(width: 10),
                      Expanded(child: Text(message!, style: context.texts.bodyMedium?.copyWith(color: context.brand.danger))),
                    ],
                  ),
                ),
              ),
      );
}
