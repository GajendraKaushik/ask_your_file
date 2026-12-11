import { join, resolve } from "node:path";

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

/** Reads the eval settings from EVAL_* variables; paths default to the committed corpus under eval/. */
export function readEvalEnvironment(environment: NodeJS.ProcessEnv = process.env): EvalEnvironment {
  const required = (name: string): string => {
    const value = environment[name];
    if (!value) throw new Error(`${name} must be set to run the evaluation`);
    return value;
  };
  const evalRoot = resolve(process.cwd(), "../../eval");
  return {
    apiUrl: required("EVAL_API_URL"),
    supabaseUrl: required("EVAL_SUPABASE_URL"),
    supabasePublishableKey: required("EVAL_SUPABASE_PUBLISHABLE_KEY"),
    supabaseSecretKey: required("EVAL_SUPABASE_SECRET_KEY"),
    documentsDir: environment.EVAL_DOCUMENTS_DIR ?? join(evalRoot, "documents"),
    questionsPath: environment.EVAL_QUESTIONS ?? join(evalRoot, "questions.json"),
    reportPath: environment.EVAL_REPORT ?? join(evalRoot, "report.md"),
    corpusName: environment.EVAL_CORPUS_NAME ?? "committed corpus (eval/documents)",
  };
}
