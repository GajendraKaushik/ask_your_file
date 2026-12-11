import { AppError } from "../errors/app-error.js";
import { createLazyModel } from "./lazy-model.js";
import { ModelUnavailableError } from "./model-unavailable-error.js";

/** Scores how well each passage answers the query; higher is better. */
export type PassageReranker = (query: string, passages: string[]) => Promise<number[]>;

/** The cross-encoder runs as a sequence classifier over (query, passage) pairs. */
export interface RerankingModel {
  tokenize: (queries: string[], passages: string[]) => unknown;
  classify: (inputs: unknown) => Promise<{ logits: { data: ArrayLike<number> } }>;
}

const RERANKER_MODEL_ID = "Xenova/ms-marco-MiniLM-L-6-v2";
const RERANKER_MODEL_DTYPE = "q8";

/** Imported on first use, so loading the API does not load the model runtime. */
async function loadRerankingModel(): Promise<RerankingModel> {
  const { AutoModelForSequenceClassification, AutoTokenizer } =
    await import("@huggingface/transformers");
  const tokenizer = await AutoTokenizer.from_pretrained(RERANKER_MODEL_ID);
  const model = await AutoModelForSequenceClassification.from_pretrained(RERANKER_MODEL_ID, {
    dtype: RERANKER_MODEL_DTYPE,
  });
  return {
    tokenize: (queries, passages) =>
      tokenizer(queries, { text_pair: passages, padding: true, truncation: true }),
    classify: (inputs) => model(inputs as Parameters<typeof model>[0]),
  };
}

/** A cross-encoder reranker whose model loads on the first call and is shared afterwards. */
export function createCrossEncoderReranker(
  loadModel: () => Promise<RerankingModel> = loadRerankingModel,
): PassageReranker {
  const getModel = createLazyModel(loadModel, (error) => new ModelUnavailableError(error));
  return async (query, passages) => {
    if (passages.length === 0) return [];
    const model = await getModel();
    const { logits } = await model.classify(
      model.tokenize(
        passages.map(() => query),
        passages,
      ),
    );
    const scores = Array.from(logits.data);
    // A score missing for a passage would silently grade it as irrelevant; fail loudly instead.
    if (scores.length !== passages.length) {
      throw new AppError("INTERNAL_ERROR", {
        internalDetail: `reranker returned ${scores.length} scores for ${passages.length} passages`,
      });
    }
    return scores;
  };
}
