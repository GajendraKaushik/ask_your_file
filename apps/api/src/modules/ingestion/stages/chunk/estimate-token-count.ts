/** English text averages about four characters per token for the models we use. */
const CHARACTERS_PER_TOKEN = 4;

export function estimateTokenCount(text: string): number {
  return Math.ceil(text.length / CHARACTERS_PER_TOKEN);
}

export function tokensToCharacters(tokens: number): number {
  return tokens * CHARACTERS_PER_TOKEN;
}
