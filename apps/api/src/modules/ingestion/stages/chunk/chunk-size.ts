/** English text averages about four characters per token for the models we use. */
const CHARACTERS_PER_TOKEN = 4;
const TARGET_CHUNK_TOKENS = 500;

/** The longest chunk text allowed; also the cut-off for a single table row. */
export const MAX_CHUNK_CHARACTERS = TARGET_CHUNK_TOKENS * CHARACTERS_PER_TOKEN;

/** Share of a finished chunk that is repeated at the start of the next one. */
export const OVERLAP_RATIO = 0.15;
