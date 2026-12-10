const COMMIT_HEADER_PATTERN =
  /^CWYD-\d{3} (feat|fix|refactor|test|docs|chore|perf|ci|build)\([a-z0-9-]+\): .{10,72}$/;

const COMMIT_HEADER_EXAMPLE = "CWYD-007 feat(documents): validate uploads by magic bytes";

export default {
  plugins: [
    {
      rules: {
        "cwyd-header-format": ({ header }) => [
          COMMIT_HEADER_PATTERN.test(header ?? ""),
          `commit header must look like "${COMMIT_HEADER_EXAMPLE}"`,
        ],
      },
    },
  ],
  rules: {
    "cwyd-header-format": [2, "always"],
  },
};
