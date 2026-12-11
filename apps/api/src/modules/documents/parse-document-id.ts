import { z } from "zod";
import { AppError } from "../../core/errors/app-error.js";

const documentIdSchema = z.uuid();

/** A malformed id can never name a document, so it gets the same answer as a missing one. */
export function parseDocumentId(rawDocumentId: string | undefined): string {
  const parsed = documentIdSchema.safeParse(rawDocumentId);
  if (!parsed.success) throw new AppError("DOCUMENT_NOT_FOUND");
  return parsed.data;
}
