/// The same rules the server enforces.
const int passwordMaxLength = 15;

final List<({String label, bool Function(String password) isMet})> passwordRules = [
  (label: '8 to $passwordMaxLength characters', isMet: (password) => password.length >= 8 && password.length <= passwordMaxLength),
  (label: 'One lowercase letter', isMet: (password) => password.contains(RegExp('[a-z]'))),
  (label: 'One capital letter', isMet: (password) => password.contains(RegExp('[A-Z]'))),
  (label: 'One number', isMet: (password) => password.contains(RegExp('[0-9]'))),
  (label: 'One symbol, such as @ or #', isMet: (password) => password.contains(RegExp('[^A-Za-z0-9]'))),
];

/// What to fix, or null when the password can be used.
String? passwordProblem(String password, String confirmation) {
  for (final rule in passwordRules) {
    if (!rule.isMet(password)) return 'Your password still needs: ${rule.label.toLowerCase()}.';
  }
  return password == confirmation ? null : 'Passwords do not match.';
}

bool isEmail(String text) => RegExp(r'^[^\s@]+@[^\s@]+\.[^\s@]+$').hasMatch(text.trim());
