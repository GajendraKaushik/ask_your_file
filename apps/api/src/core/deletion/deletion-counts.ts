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

export const NOTHING_REMAINING: DeletionCounts = {
  documents: 0,
  versions: 0,
  chunks: 0,
  ingestionJobs: 0,
  chats: 0,
  citingAnswers: 0,
  storedFiles: 0,
  authAccounts: 0,
};
