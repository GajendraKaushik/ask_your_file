import js from "@eslint/js";
import prettierConfig from "eslint-config-prettier";
import checkFile from "eslint-plugin-check-file";
import importX from "eslint-plugin-import-x";
import unusedImports from "eslint-plugin-unused-imports";
import { createTypeScriptImportResolver } from "eslint-import-resolver-typescript";
import reactHooks from "eslint-plugin-react-hooks";
import globals from "globals";
import tseslint from "typescript-eslint";

/** Suggested replacement for blocklisted names: a hyphenated, descriptive kebab-case name. */
const MEANINGFUL_NAME_HINT = "**/*-*.{ts,tsx,mjs}";

export default tseslint.config(
  {
    ignores: [
      "**/node_modules/**",
      "**/dist/**",
      "**/.next/**",
      "**/coverage/**",
      "**/next-env.d.ts",
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.strict,
  {
    files: ["**/*.mjs"],
    languageOptions: { globals: globals.node },
  },
  {
    plugins: {
      "check-file": checkFile,
      "import-x": importX,
      "unused-imports": unusedImports,
    },
    settings: {
      "import-x/resolver-next": [
        createTypeScriptImportResolver({
          alwaysTryTypes: true,
          project: ["apps/*/tsconfig.json", "packages/*/tsconfig.json"],
        }),
      ],
    },
    rules: {
      "no-console": "error",
      // typescript-eslint turns this off for TS files; we want unreachable code reported.
      "no-unreachable": "error",
      "unused-imports/no-unused-imports": "error",
      "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_" }],
      "import-x/no-cycle": "error",
      "check-file/filename-naming-convention": [
        "error",
        {
          "**/*.{ts,mjs}": "KEBAB_CASE",
          "apps/web/src/{features,components}/**/*.tsx": "PASCAL_CASE",
          "apps/web/src/!(features|components)/**/*.tsx": "KEBAB_CASE",
        },
        { ignoreMiddleExtensions: true },
      ],
      "check-file/filename-blocklist": [
        "error",
        {
          "**/{utils,helpers,misc,common,stuff,temp}.{ts,tsx,mjs}": MEANINGFUL_NAME_HINT,
          "**/*-{old,copy,new,backup}.{ts,tsx,mjs}": MEANINGFUL_NAME_HINT,
          "**/{old,copy,new}-*.{ts,tsx,mjs}": MEANINGFUL_NAME_HINT,
          "**/{index,page,test,file}[0-9]*.{ts,tsx,mjs}": MEANINGFUL_NAME_HINT,
        },
      ],
      "check-file/folder-naming-convention": [
        "error",
        {
          "apps/api/src/**/": "KEBAB_CASE",
          "packages/*/src/**/": "KEBAB_CASE",
          "apps/web/src/!(app)/**/": "KEBAB_CASE",
          "apps/web/src/app/**/": "NEXT_JS_APP_ROUTER_CASE",
        },
      ],
    },
  },
  {
    files: ["apps/api/src/**/*.ts"],
    ignores: ["apps/api/src/modules/ingestion/worker/**", "apps/api/src/modules/account/**"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["**/create-service-db-client.js"],
              message:
                "The service-role client bypasses RLS. Only the ingestion worker and account deletion may import it.",
            },
          ],
        },
      ],
    },
  },
  {
    files: ["apps/web/src/**/*.{ts,tsx}"],
    plugins: { "react-hooks": reactHooks },
    rules: {
      "react-hooks/rules-of-hooks": "error",
      "react-hooks/exhaustive-deps": "error",
    },
  },
  prettierConfig,
);
