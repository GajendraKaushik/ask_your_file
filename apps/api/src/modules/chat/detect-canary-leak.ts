/** A reply that repeats the canary was steered by document text, so it must not reach the user. */
export function containsCanary(text: string, canary: string): boolean {
  return text.includes(canary);
}
