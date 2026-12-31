import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/errors/app_problem.dart';
import '../../data/repositories/customer.dart';
import '../../data/repositories/session.dart';
import '../../shared/widgets/buttons.dart';
import '../../shared/widgets/fields.dart';
import '../../shared/widgets/form_sheet.dart';
import '../../shared/widgets/messages.dart';
import '../authentication/email_code_dialog.dart';

Future<void> showEmailSheet(BuildContext context) => showFormSheet<void>(context, const _EmailSheet());

/// Another email for the account. A code sent to it proves that it belongs to the customer.
class _EmailSheet extends ConsumerStatefulWidget {
  const _EmailSheet();

  @override
  ConsumerState<_EmailSheet> createState() => _EmailSheetState();
}

class _EmailSheetState extends ConsumerState<_EmailSheet> {
  static final RegExp _email = RegExp(r'^[^\s@]+@[^\s@]+\.[^\s@]{2,}$');

  final TextEditingController _address = TextEditingController();
  bool _isBusy = false;
  String? _problem;

  @override
  void dispose() {
    _address.dispose();
    super.dispose();
  }

  Future<void> _change() async {
    final wanted = _address.text.trim();
    if (!_email.hasMatch(wanted)) return setState(() => _problem = 'Enter a full email address.');
    if (wanted.toLowerCase() == ref.read(customerProvider).profile.email.toLowerCase()) return setState(() => _problem = 'This is already your email.');
    setState(() {
      _isBusy = true;
      _problem = null;
    });
    final session = ref.read(sessionProvider.notifier);
    String? problem;
    try {
      await session.sendCode(wanted);
      if (!mounted) return;
      final proof = await askForEmailCode(context, email: wanted, onResend: () => session.sendCode(wanted));
      if (proof != null) {
        await session.changeEmail(wanted, proof);
        if (mounted) Navigator.pop(context);
        return showMessage(null, 'Your email is changed.');
      }
    } on AppProblem catch (error) {
      problem = error.message;
    }
    if (!mounted) return;
    setState(() {
      _isBusy = false;
      _problem = problem;
    });
  }

  @override
  Widget build(BuildContext context) => FormSheet(
        title: 'Change your email',
        text: 'We send a code to the new address to make sure it is yours.',
        children: [
          TextBox(
            label: 'New email',
            controller: _address,
            keyboard: TextInputType.emailAddress,
            action: TextInputAction.done,
            autofill: const [AutofillHints.email],
            autofocus: true,
            isEnabled: !_isBusy,
            onSubmitted: _change,
          ),
          FormProblem(_problem),
          GoldButton(label: 'Send code', isBusy: _isBusy, isWide: true, onPressed: _change),
        ],
      );
}
