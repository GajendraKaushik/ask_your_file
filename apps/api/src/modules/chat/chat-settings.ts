/**
 * Answer pipeline knobs. Changing them changes what users are allowed to see, so they move only with
 * an eval run (CWYD-022) and a note in docs/decisions.md.
 */

/** Similarity a quote needs against its chunk when it is not an exact substring. */
export const FUZZY_QUOTE_THRESHOLD = 0.9;
/** Claims kept from one model reply; anything beyond this is cut before verification. */
export const MAX_CLAIMS_PER_ANSWER = 6;
/** Characters of each passage shown as a "closest passage" preview. */
export const PASSAGE_EXCERPT_LENGTH = 300;
/** Earlier questions in the same chat are only merged into short follow-ups up to this many words. */
export const FOLLOW_UP_MAX_WORDS = 6;
