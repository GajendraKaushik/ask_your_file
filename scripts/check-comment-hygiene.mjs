import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, extname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const REPO_ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const SCANNED_ROOTS = ["apps", "packages", "eval", "scripts", "supabase"];
const SKIPPED_DIRECTORIES = new Set(["node_modules", "dist", ".next", "coverage", "__fixtures__"]);
const LINE_COMMENT_TOKEN_BY_EXTENSION = new Map([
  [".ts", "//"],
  [".tsx", "//"],
  [".mjs", "//"],
  [".js", "//"],
  [".cjs", "//"],
  [".css", null],
  [".sql", "--"],
]);

const UNTRACKED_TASK_MARKER = /\b(TODO|FIXME|HACK)\b(?!\(CWYD-\d{3}\))/i;
const SINGLE_LINE_STRING_LITERAL = /(["'`])(?:\\.|(?!\1).)*\1/g;
const AI_ARTEFACT_PATTERNS = [
  /\.\.\.\s*rest of (the )?code/i,
  /as an AI\b/i,
  /here is the (updated|modified|complete) code/i,
];

function listScannedFiles(directory) {
  return readdirSync(directory).flatMap((entryName) => {
    const entryPath = join(directory, entryName);
    if (statSync(entryPath).isDirectory()) {
      return SKIPPED_DIRECTORIES.has(entryName) ? [] : listScannedFiles(entryPath);
    }
    return LINE_COMMENT_TOKEN_BY_EXTENSION.has(extname(entryName)) ? [entryPath] : [];
  });
}

function extractCommentLines(sourceText, lineCommentToken) {
  const commentLines = [];
  let isInsideBlockComment = false;
  sourceText.split("\n").forEach((line, index) => {
    let remaining = isInsideBlockComment ? line : line.replace(SINGLE_LINE_STRING_LITERAL, '""');
    let commentText = "";
    while (remaining.length > 0) {
      if (isInsideBlockComment) {
        const blockEnd = remaining.indexOf("*/");
        commentText += blockEnd === -1 ? remaining : remaining.slice(0, blockEnd);
        isInsideBlockComment = blockEnd === -1;
        remaining =
          blockEnd === -1
            ? ""
            : remaining.slice(blockEnd + 2).replace(SINGLE_LINE_STRING_LITERAL, '""');
        continue;
      }
      const blockStart = remaining.indexOf("/*");
      const lineStart = lineCommentToken ? remaining.indexOf(lineCommentToken) : -1;
      if (lineStart !== -1 && (blockStart === -1 || lineStart < blockStart)) {
        commentText += remaining.slice(lineStart + lineCommentToken.length);
        break;
      }
      if (blockStart === -1) break;
      isInsideBlockComment = true;
      remaining = remaining.slice(blockStart + 2);
    }
    if (commentText.trim()) commentLines.push({ lineNumber: index + 1, text: commentText });
  });
  return commentLines;
}

function findCommentViolations(filePath) {
  const lineCommentToken = LINE_COMMENT_TOKEN_BY_EXTENSION.get(extname(filePath));
  const relativePath = relative(REPO_ROOT, filePath);
  return extractCommentLines(readFileSync(filePath, "utf8"), lineCommentToken).flatMap(
    ({ lineNumber, text }) => {
      const location = `${relativePath}:${lineNumber}`;
      if (UNTRACKED_TASK_MARKER.test(text)) {
        return [`${location}  task marker without a task id, use TODO(CWYD-xxx)`];
      }
      if (AI_ARTEFACT_PATTERNS.some((pattern) => pattern.test(text))) {
        return [`${location}  leftover AI or tool artefact`];
      }
      return [];
    },
  );
}

function isExistingDirectory(path) {
  try {
    return statSync(path).isDirectory();
  } catch {
    return false;
  }
}

const violations = SCANNED_ROOTS.map((root) => join(REPO_ROOT, root))
  .filter(isExistingDirectory)
  .flatMap(listScannedFiles)
  .flatMap(findCommentViolations);

if (violations.length > 0) {
  process.stderr.write(`Comment hygiene check failed:\n${violations.join("\n")}\n`);
  process.exit(1);
}
