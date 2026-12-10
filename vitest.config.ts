import { configDefaults, defineConfig } from "vitest/config";

const ISOLATION_TESTS = "apps/api/src/testing/isolation/**";
const isIsolationRun = process.env.CWYD_TEST_SUITE === "isolation";

/**
 * `npm test` runs fast, self-contained tests. The tenant-isolation suite needs a real Supabase
 * stack, so it runs only through `npm run test:isolation`.
 */
export default defineConfig({
  test: {
    include: isIsolationRun ? [`${ISOLATION_TESTS}/*.test.ts`] : ["**/*.test.{ts,tsx}"],
    exclude: isIsolationRun ? configDefaults.exclude : [...configDefaults.exclude, ISOLATION_TESTS],
  },
});
