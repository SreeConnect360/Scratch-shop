import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:intl/intl.dart';

import '../../app/navigation.dart';
import '../../app/theme/brand.dart';
import '../../core/errors/app_problem.dart';
import '../../data/models/account.dart';
import '../../data/repositories/customer.dart';
import '../../data/repositories/session.dart';
import '../../data/rules/regions.dart';
import '../home/shell.dart';
import '../../shared/widgets/buttons.dart';
import '../../shared/widgets/fields.dart';
import '../../shared/widgets/messages.dart';
import '../../shared/widgets/page_frame.dart';
import '../../shared/widgets/states.dart';
import 'account_tab.dart';
import 'delete_account_sheet.dart';
import 'email_sheet.dart';

class ProfilePage extends ConsumerWidget {
  const ProfilePage({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final userId = ref.watch(sessionProvider.select((session) => session?.userId));
    return PageFrame(
      tab: ShopTab.account,
      title: 'Profile',
      child: userId == null
          ? const SignInNotice(icon: Icons.person_outline_rounded, title: 'Your profile', text: 'Sign in to see and change your details.')
          : _ProfileForm(key: ValueKey(userId)),
    );
  }
}

class _ProfileForm extends ConsumerStatefulWidget {
  const _ProfileForm({super.key});

  @override
  ConsumerState<_ProfileForm> createState() => _ProfileFormState();
}

class _ProfileFormState extends ConsumerState<_ProfileForm> {
  static const List<String> _genders = ['Female', 'Male', 'Other', ''];
  static const int _oldest = 1920;
  static const int _longestName = 60;

  late final Profile _saved = ref.read(customerProvider).profile;
  late final TextEditingController _first = TextEditingController(text: _saved.firstName);
  late final TextEditingController _last = TextEditingController(text: _saved.lastName);
  late final TextEditingController _number = TextEditingController(text: splitPhone(_saved.phone).number);
  late String _code = splitPhone(_saved.phone).code;
  late String _gender = _saved.gender;
  late String _birthday = _saved.dob;
  late String _country = _saved.country.isEmpty ? 'India' : _saved.country;
  bool _isBusy = false;
  String? _problem;

  @override
  void dispose() {
    for (final field in [_first, _last, _number]) {
      field.dispose();
    }
    super.dispose();
  }

  Future<void> _chooseBirthday() async {
    FocusManager.instance.primaryFocus?.unfocus();
    final now = DateTime.now();
    final day = await showDatePicker(
      context: context,
      initialDate: DateTime.tryParse(_birthday) ?? DateTime(now.year - 25),
      firstDate: DateTime(_oldest),
      lastDate: now,
      helpText: 'Birthday',
    );
    if (day != null && mounted) setState(() => _birthday = DateFormat('yyyy-MM-dd').format(day));
  }

  String? _check() {
    if (_first.text.trim().isEmpty) return 'Enter your first name.';
    final digits = digitsOf(_code);
    return _number.text.isEmpty || _number.text.length == digits ? null : 'Enter all $digits digits of your phone number.';
  }

  Future<void> _save() async {
    final wrong = _check();
    if (wrong != null) return setState(() => _problem = wrong);
    setState(() {
      _isBusy = true;
      _problem = null;
    });
    String? problem;
    try {
      await ref.read(customerProvider.notifier).saveProfile(Profile(
            firstName: _first.text.trim(),
            lastName: _last.text.trim(),
            email: ref.read(customerProvider).profile.email,
            phone: _number.text.isEmpty ? '' : '$_code ${_number.text}',
            gender: _gender,
            dob: _birthday,
            country: _country,
          ));
      showMessage(null, 'Your details are saved.');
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
  Widget build(BuildContext context) {
    final email = ref.watch(customerProvider.select((account) => account.profile.email));
    final birthday = DateTime.tryParse(_birthday);
    return NarrowList(
      children: [
        TextBox(label: 'First name', controller: _first, formatters: nameLetters, maxLength: _longestName, capitalization: TextCapitalization.words, autofill: const [AutofillHints.givenName]),
        TextBox(label: 'Last name', controller: _last, formatters: nameLetters, maxLength: _longestName, isOptional: true, capitalization: TextCapitalization.words, autofill: const [AutofillHints.familyName]),
        const FieldLabel('Email'),
        InputDecorator(
          decoration: const InputDecoration(contentPadding: EdgeInsets.fromLTRB(16, 2, 8, 2)),
          child: Row(children: [Expanded(child: Text(email, style: context.texts.bodyLarge)), TextLink(label: 'Change', onPressed: () => showEmailSheet(context))]),
        ),
        const SizedBox(height: 16),
        Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            SizedBox(
              width: 112,
              child: ChoiceBox(
                label: 'Code',
                value: _code,
                options: [for (final code in {for (final entry in dialingCodes) entry.code}) code],
                shownAs: (code) => '$code ${_countriesOf(code)}',
                shortAs: (code) => code,
                onChanged: (code) => setState(() => _code = code),
              ),
            ),
            const SizedBox(width: 10),
            Expanded(
              child: TextBox(
                label: 'Phone number',
                controller: _number,
                keyboard: TextInputType.phone,
                formatters: [FilteringTextInputFormatter.digitsOnly, LengthLimitingTextInputFormatter(digitsOf(_code))],
                autofill: const [AutofillHints.telephoneNumberNational],
              ),
            ),
          ],
        ),
        const FieldLabel('Birthday', isOptional: true),
        InkWell(
          borderRadius: BorderRadius.circular(14),
          onTap: _chooseBirthday,
          child: InputDecorator(
            decoration: const InputDecoration(),
            child: Row(
              children: [
                Expanded(child: Text(birthday == null ? 'Choose a day' : DateFormat('d MMMM yyyy').format(birthday), style: context.texts.bodyLarge?.copyWith(color: birthday == null ? context.brand.muted : null))),
                Icon(Icons.calendar_today_outlined, size: 18, color: context.brand.muted),
              ],
            ),
          ),
        ),
        const SizedBox(height: 16),
        ChoiceBox(label: 'Gender', isOptional: true, value: _gender, hint: 'Not given', options: _genders, shownAs: (gender) => gender.isEmpty ? 'Not given' : gender, onChanged: (gender) => setState(() => _gender = gender)),
        ChoiceBox(label: 'Country', value: _country, options: countries, onChanged: (country) => setState(() => _country = country)),
        FormProblem(_problem),
        GoldButton(label: 'Save', isBusy: _isBusy, isWide: true, onPressed: _save),
        const SizedBox(height: 28),
        const Divider(),
        const SizedBox(height: 8),
        TextLink(label: 'Read our privacy policy', color: context.brand.ink, onPressed: () => context.openPage('/privacy')),
        TextLink(label: 'Sign out', icon: Icons.logout_rounded, color: context.brand.ink, onPressed: () => signOut(context, ref)),
        TextLink(label: 'Delete my account', icon: Icons.delete_outline_rounded, color: context.brand.danger, onPressed: () => showDeleteAccount(context)),
      ],
    );
  }

  /// The United States and Canada share a code.
  static String _countriesOf(String code) => [for (final entry in dialingCodes) if (entry.code == code) entry.country].join(', ');
}
