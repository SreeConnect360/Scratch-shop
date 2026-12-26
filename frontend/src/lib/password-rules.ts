export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 15;

interface PasswordRule {
  label: string;
  isMet: (password: string) => boolean;
}

/** The same rules the server enforces in AccountService. */
export const PASSWORD_RULES: readonly PasswordRule[] = [
  {
    label: `${PASSWORD_MIN_LENGTH} to ${PASSWORD_MAX_LENGTH} characters`,
    isMet: (password) => password.length >= PASSWORD_MIN_LENGTH && password.length <= PASSWORD_MAX_LENGTH,
  },
  { label: "One lowercase letter", isMet: (password) => /[a-z]/.test(password) },
  { label: "One capital letter", isMet: (password) => /[A-Z]/.test(password) },
  { label: "One number", isMet: (password) => /[0-9]/.test(password) },
  { label: "One symbol, such as @ or #", isMet: (password) => /[^A-Za-z0-9]/.test(password) },
];

/** Returns what to fix, or null when the password can be used. */
export function getPasswordError(password: string, confirmation: string): string | null {
  const missing = PASSWORD_RULES.find((rule) => !rule.isMet(password));
  if (missing) return `Your password still needs: ${missing.label.toLowerCase()}.`;
  return password === confirmation ? null : "Passwords do not match.";
}
