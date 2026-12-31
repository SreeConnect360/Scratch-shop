import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../app/theme/brand.dart';
import '../../core/errors/app_problem.dart';
import '../../data/repositories/session.dart';
import '../../shared/widgets/buttons.dart';
import '../../shared/widgets/fields.dart';
import '../../shared/widgets/form_sheet.dart';
import '../../shared/widgets/messages.dart';

Future<void> showDeleteAccount(BuildContext context) => showFormSheet<void>(context, const _DeleteAccountSheet());

class _DeleteAccountSheet extends ConsumerStatefulWidget {
  const _DeleteAccountSheet();

  @override
  ConsumerState<_DeleteAccountSheet> createState() => _DeleteAccountSheetState();
}

class _DeleteAccountSheetState extends ConsumerState<_DeleteAccountSheet> {
  static const String _word = 'DELETE';

  final TextEditingController _typed = TextEditingController();
  bool _isBusy = false;
  String? _problem;

  @override
  void dispose() {
    _typed.dispose();
    super.dispose();
  }

  Future<void> _delete() async {
    setState(() {
      _isBusy = true;
      _problem = null;
    });
    final router = GoRouter.of(context);
    try {
      await ref.read(sessionProvider.notifier).deleteAccount();
      if (mounted) Navigator.pop(context);
      router.go('/');
      showMessage(null, 'Your account is deleted.');
    } on AppProblem catch (error) {
      if (!mounted) return;
      setState(() {
        _isBusy = false;
        _problem = error.message;
      });
    }
  }

  @override
  Widget build(BuildContext context) => FormSheet(
        title: 'Delete your account?',
        text: 'This removes your profile, addresses, wishlist, bag and wallet balance. It cannot be undone.',
        children: [
          TextBox(label: 'Type $_word to confirm', controller: _typed, capitalization: TextCapitalization.characters, action: TextInputAction.done, isEnabled: !_isBusy, onChanged: (_) => setState(() {})),
          FormProblem(_problem),
          LineButton(label: 'Delete my account', icon: Icon(Icons.delete_outline_rounded, color: context.brand.danger), isBusy: _isBusy, isWide: true, onPressed: _typed.text.trim() == _word ? _delete : null),
          const SizedBox(height: 8),
          GoldButton(label: 'Keep my account', isWide: true, onPressed: _isBusy ? null : () => Navigator.pop(context)),
        ],
      );
}
