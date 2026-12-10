export const MIN_PASSWORD_LENGTH = 8;

/** Returns why a new password is unacceptable, or null when it is fine. */
export function findNewPasswordProblem(password: string): string | null {
  if (password.length < MIN_PASSWORD_LENGTH) {
    return `Use at least ${MIN_PASSWORD_LENGTH} characters.`;
  }
  return null;
}
