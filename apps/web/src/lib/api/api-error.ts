import { ERROR_MESSAGES, apiErrorSchema, type ErrorCode } from "@cwyd/shared";

/** The server answered with an error code. */
export class ApiRequestError extends Error {
  constructor(
    readonly code: ErrorCode,
    readonly status: number,
  ) {
    super(ERROR_MESSAGES[code]);
    this.name = "ApiRequestError";
  }
}

/** The server could not be reached at all: offline, DNS failure, or a cold start that never answers. */
export class ApiUnreachableError extends Error {
  constructor() {
    super("We can't reach the server.");
    this.name = "ApiUnreachableError";
  }
}

/** The session could not be refreshed, so the user must sign in again. */
export class SessionExpiredError extends Error {
  constructor() {
    super("Your session has ended.");
    this.name = "SessionExpiredError";
  }
}

/** The error code in a response body, or INTERNAL_ERROR when the body is not an API error. */
export function codeFromErrorBody(body: unknown): ErrorCode {
  const parsed = apiErrorSchema.safeParse(body);
  return parsed.success ? parsed.data.code : "INTERNAL_ERROR";
}

/** The sentence shown to the user, always taken from the shared message table. */
export function messageForError(error: unknown): string {
  if (error instanceof ApiUnreachableError) {
    return "We can't reach the server. Check your connection and try again.";
  }
  if (error instanceof SessionExpiredError) return ERROR_MESSAGES.UNAUTHENTICATED;
  if (error instanceof ApiRequestError) return ERROR_MESSAGES[error.code];
  return ERROR_MESSAGES.INTERNAL_ERROR;
}
