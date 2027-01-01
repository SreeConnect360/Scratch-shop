import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../../app/theme/brand.dart';
import '../../app/window.dart';
import 'buttons.dart';

/// Names hold letters of any language, spaces and marks as in "O'Neil-Rao Jr.", but no digits.
final List<TextInputFormatter> nameLetters = [FilteringTextInputFormatter.allow(RegExp(r"[\p{L}\p{M}\s.'’-]", unicode: true))];

/// A labelled text field.
class TextBox extends StatefulWidget {
  const TextBox({
    super.key,
    required this.label,
    required this.controller,
    this.icon,
    this.hint,
    this.isOptional = false,
    this.isPassword = false,
    this.isEnabled = true,
    this.problem,
    this.keyboard,
    this.action = TextInputAction.next,
    this.autofill,
    this.formatters,
    this.capitalization = TextCapitalization.none,
    this.maxLength,
    this.maxLines = 1,
    this.end,
    this.onChanged,
    this.onSubmitted,
    this.autofocus = false,
  });

  final String label;
  final TextEditingController controller;
  final IconData? icon;
  final String? hint;
  final bool isOptional;
  final bool isPassword;
  final bool isEnabled;
  final String? problem;
  final TextInputType? keyboard;
  final TextInputAction action;
  final Iterable<String>? autofill;
  final List<TextInputFormatter>? formatters;
  final TextCapitalization capitalization;
  final int? maxLength;
  final int maxLines;
  final Widget? end;
  final ValueChanged<String>? onChanged;
  final VoidCallback? onSubmitted;
  final bool autofocus;

  @override
  State<TextBox> createState() => _TextBoxState();
}

class _TextBoxState extends State<TextBox> {
  late bool _isHidden = widget.isPassword;

  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.only(bottom: 16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            FieldLabel(widget.label, isOptional: widget.isOptional),
            Semantics(
              label: widget.label,
              child: TextField(
                controller: widget.controller,
                enabled: widget.isEnabled,
                obscureText: _isHidden,
                autocorrect: !widget.isPassword && widget.keyboard != TextInputType.emailAddress,
                enableSuggestions: !widget.isPassword,
                keyboardType: widget.keyboard,
                textInputAction: widget.maxLines > 1 ? TextInputAction.newline : widget.action,
                autofillHints: widget.autofill,
                inputFormatters: widget.formatters,
                textCapitalization: widget.capitalization,
                maxLength: widget.maxLength,
                maxLines: widget.maxLines,
                autofocus: widget.autofocus,
                onChanged: widget.onChanged,
                onSubmitted: widget.onSubmitted == null ? null : (_) => widget.onSubmitted!(),
                style: context.texts.bodyLarge,
                decoration: InputDecoration(
                  hintText: widget.hint,
                  errorText: widget.problem,
                  counterText: '',
                  prefixIcon: widget.icon == null ? null : Icon(widget.icon, size: 19, color: context.brand.muted),
                  suffixIcon: widget.isPassword
                      ? RoundButton(
                          icon: _isHidden ? Icons.visibility_outlined : Icons.visibility_off_outlined,
                          label: _isHidden ? 'Show password' : 'Hide password',
                          onPressed: () => setState(() => _isHidden = !_isHidden),
                        )
                      : widget.end,
                  suffixIconConstraints: const BoxConstraints(minHeight: 44),
                ),
              ),
            ),
          ],
        ),
      );
}

class FieldLabel extends StatelessWidget {
  const FieldLabel(this.text, {super.key, this.isOptional = false});

  final String text;
  final bool isOptional;

  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.only(bottom: 7),
        child: ExcludeSemantics(
          child: Text.rich(TextSpan(text: text, style: context.texts.titleSmall, children: [if (isOptional) TextSpan(text: '  optional', style: context.texts.bodySmall)])),
        ),
      );
}

/// Opens a searchable list to choose one from.
class ChoiceBox extends StatelessWidget {
  const ChoiceBox({super.key, required this.label, required this.value, required this.options, required this.onChanged, this.hint = 'Choose', this.isOptional = false, this.shownAs, this.shortAs});

  final String label;
  final String value;
  final List<String> options;
  final ValueChanged<String> onChanged;
  final String hint;
  final bool isOptional;

  /// The words of an option in the list.
  final String Function(String option)? shownAs;

  /// Fewer words for the chosen one, so that it fits in the box.
  final String Function(String option)? shortAs;

  @override
  Widget build(BuildContext context) {
    final text = value.isEmpty ? hint : (shortAs ?? shownAs)?.call(value) ?? value;
    return Padding(
      padding: const EdgeInsets.only(bottom: 16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          FieldLabel(label, isOptional: isOptional),
          Semantics(
            button: true,
            label: '$label, $text',
            excludeSemantics: true,
            child: InkWell(
              borderRadius: BorderRadius.circular(14),
              onTap: () async {
                FocusManager.instance.primaryFocus?.unfocus();
                final chosen = await chooseOne(context, title: label, options: options, value: value, shownAs: shownAs);
                if (chosen != null) onChanged(chosen);
              },
              child: InputDecorator(
                decoration: const InputDecoration(),
                child: Row(
                  children: [
                    Expanded(child: Text(text, maxLines: 1, overflow: TextOverflow.ellipsis, style: context.texts.bodyLarge?.copyWith(color: value.isEmpty ? context.brand.muted : null))),
                    Icon(Icons.expand_more_rounded, size: 20, color: context.brand.muted),
                  ],
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }
}

const int _searchFrom = 12;

Future<String?> chooseOne(BuildContext context, {required String title, required List<String> options, String value = '', String Function(String option)? shownAs}) =>
    showModalBottomSheet<String>(
      context: context,
      anchorPoint: handSide,
      isScrollControlled: true,
      useSafeArea: true,
      builder: (_) => _Options(title: title, options: options, value: value, shownAs: shownAs ?? (option) => option),
    );

class _Options extends StatefulWidget {
  const _Options({required this.title, required this.options, required this.value, required this.shownAs});

  final String title;
  final List<String> options;
  final String value;
  final String Function(String option) shownAs;

  @override
  State<_Options> createState() => _OptionsState();
}

class _OptionsState extends State<_Options> {
  String _wanted = '';

  @override
  Widget build(BuildContext context) {
    final shown = widget.options.where((option) => widget.shownAs(option).toLowerCase().contains(_wanted.toLowerCase())).toList();
    return ConstrainedBox(
      constraints: BoxConstraints(maxHeight: MediaQuery.sizeOf(context).height * .75),
      child: Padding(
        padding: EdgeInsets.only(bottom: context.coveredBelow),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Padding(padding: const EdgeInsets.fromLTRB(20, 0, 20, 10), child: Text(widget.title, style: context.texts.titleLarge)),
            if (widget.options.length > _searchFrom)
              Padding(
                padding: const EdgeInsets.fromLTRB(20, 0, 20, 8),
                child: TextField(onChanged: (text) => setState(() => _wanted = text.trim()), decoration: const InputDecoration(hintText: 'Search', prefixIcon: Icon(Icons.search_rounded, size: 20))),
              ),
            Flexible(
              child: ListView.builder(
                shrinkWrap: true,
                itemCount: shown.length,
                itemBuilder: (_, index) => ListTile(
                  title: Text(widget.shownAs(shown[index])),
                  selected: shown[index] == widget.value,
                  selectedColor: context.brand.accent,
                  trailing: shown[index] == widget.value ? const Icon(Icons.check_rounded, size: 20) : null,
                  onTap: () => Navigator.pop(context, shown[index]),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
