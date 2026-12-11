/** A failed database call. Callers decide whether it is retryable; the message stays internal. */
class DatabaseError extends Error {
  constructor(operation: string, cause: { message: string }) {
    super(`${operation}: ${cause.message}`);
    this.name = "DatabaseError";
  }
}

/** Throws a DatabaseError when a database call returned an error; does nothing otherwise. */
export function throwIfDatabaseFailed(error: { message: string } | null, operation: string): void {
  if (error) throw new DatabaseError(operation, error);
}
