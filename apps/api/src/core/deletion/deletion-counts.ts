/** Rows and files still left behind for the deleted subject; counts that do not apply are always 0. */
export interface DeletionCounts {
  documents: number;
  versions: number;
  chunks: number;
  ingestionJobs: number;
  chats: number;
  citingAnswers: number;
  storedFiles: number;
  authAccounts: number;
}
