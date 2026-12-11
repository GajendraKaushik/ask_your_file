/**
 * A model (embedding or reranking) could not be downloaded or loaded. The failure is transient:
 * the next call tries the load again.
 */
export class ModelUnavailableError extends Error {
  constructor(cause: unknown) {
    super("the model could not be loaded", { cause });
    this.name = "ModelUnavailableError";
  }
}
