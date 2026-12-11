import { join } from "node:path";
import { fileURLToPath } from "node:url";

export interface EvalEnvironment {
  apiUrl: string;
  supabaseUrl: string;
  supabasePublishableKey: string;
  supabaseSecretKey: string;
  documentsDir: string;
  questionsPath: string;
  reportPath: string;
  corpusName: string;
}

/** The committed eval/ folder, found from this file so the default paths hold whatever the working directory. */
const EVAL_ROOT = fileURLToPath(new URL("../../../../eval", import.meta.url));
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

/**
 * Reads the eval settings from EVAL_* variables. Only a local stack is accepted, because the run creates
 * users. A custom documents folder is usually personal, so its report goes to the ignored eval/local folder
 * rather than the committed eval/report.md.
 */
export function readEvalEnvironment(environment: NodeJS.ProcessEnv = process.env): EvalEnvironment {
  const required = (name: string): string => {
    const value = environment[name];
    if (!value) throw new Error(`${name} must be set to run the evaluation`);
    return value;
  };
  const supabaseUrl = required("EVAL_SUPABASE_URL");
  if (!LOCAL_HOSTS.has(new URL(supabaseUrl).hostname)) {
    throw new Error("the evaluation creates users, so it only runs against a local Supabase stack");
  }
  const customDocuments = environment.EVAL_DOCUMENTS_DIR;
  return {
    apiUrl: required("EVAL_API_URL"),
    supabaseUrl,
    supabasePublishableKey: required("EVAL_SUPABASE_PUBLISHABLE_KEY"),
    supabaseSecretKey: required("EVAL_SUPABASE_SECRET_KEY"),
    documentsDir: customDocuments ?? join(EVAL_ROOT, "documents"),
    questionsPath: environment.EVAL_QUESTIONS ?? join(EVAL_ROOT, "questions.json"),
    reportPath:
      environment.EVAL_REPORT ??
      (customDocuments ? join(EVAL_ROOT, "local", "report.md") : join(EVAL_ROOT, "report.md")),
    corpusName:
      environment.EVAL_CORPUS_NAME ??
      (customDocuments ? "custom corpus" : "committed corpus (eval/documents)"),
  };
}
