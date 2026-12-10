import { execFileSync } from "node:child_process";

const commitSubjects = execFileSync("git", ["log", "--format=%s"], { encoding: "utf8" })
  .split("\n")
  .filter(Boolean);

const occurrencesBySubject = new Map();
for (const subject of commitSubjects) {
  occurrencesBySubject.set(subject, (occurrencesBySubject.get(subject) ?? 0) + 1);
}

const duplicatedSubjects = [...occurrencesBySubject].filter(([, count]) => count > 1);

if (duplicatedSubjects.length > 0) {
  const report = duplicatedSubjects.map(([subject, count]) => `  ${count}x  ${subject}`).join("\n");
  process.stderr.write(`Every commit subject must be unique. Duplicates found:\n${report}\n`);
  process.exit(1);
}
