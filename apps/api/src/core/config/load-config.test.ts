import { describe, expect, it } from "vitest";
import { TEST_ENVIRONMENT } from "../../testing/build-test-app.js";
import { InvalidConfigError, loadConfig } from "./load-config.js";

describe("loadConfig", () => {
  it("parses a comma-separated list of web origins", () => {
    const config = loadConfig({
      ...TEST_ENVIRONMENT,
      WEB_ORIGINS: "http://localhost:3000, https://cwyd.example.com",
    });
    expect(config.WEB_ORIGINS).toEqual(["http://localhost:3000", "https://cwyd.example.com"]);
  });

  it("normalises origins with a trailing slash or path to their bare origin", () => {
    const config = loadConfig({
      ...TEST_ENVIRONMENT,
      WEB_ORIGINS: "https://cwyd.example.com/, http://localhost:3000/app",
    });
    expect(config.WEB_ORIGINS).toEqual(["https://cwyd.example.com", "http://localhost:3000"]);
  });

  it("rejects origins that are not http or https", () => {
    const loadWithMailtoOrigin = () =>
      loadConfig({ ...TEST_ENVIRONMENT, WEB_ORIGINS: "mailto:team@example.com" });
    expect(loadWithMailtoOrigin).toThrow(/WEB_ORIGINS/);
  });

  it("strips a trailing slash from the Supabase url", () => {
    const config = loadConfig({ ...TEST_ENVIRONMENT, SUPABASE_URL: "https://abc.supabase.co/" });
    expect(config.SUPABASE_URL).toBe("https://abc.supabase.co");
  });

  it("applies defaults for optional variables", () => {
    const config = loadConfig({
      SUPABASE_URL: TEST_ENVIRONMENT.SUPABASE_URL,
      SUPABASE_PUBLISHABLE_KEY: TEST_ENVIRONMENT.SUPABASE_PUBLISHABLE_KEY,
      SUPABASE_SECRET_KEY: TEST_ENVIRONMENT.SUPABASE_SECRET_KEY,
      WEB_ORIGINS: "http://localhost:3000",
    });
    expect(config.PORT).toBe(4000);
    expect(config.NODE_ENV).toBe("development");
  });

  it("names every missing or invalid variable without exposing values", () => {
    const loadWithBadEnvironment = () =>
      loadConfig({ ...TEST_ENVIRONMENT, WEB_ORIGINS: undefined, PORT: "not-a-port" });
    expect(loadWithBadEnvironment).toThrow(InvalidConfigError);
    expect(loadWithBadEnvironment).toThrow(/WEB_ORIGINS/);
    expect(loadWithBadEnvironment).toThrow(/PORT/);
    expect(loadWithBadEnvironment).not.toThrow(/not-a-port/);
  });

  it("treats an empty LLM key as not configured and strips the base url's trailing slash", () => {
    const config = loadConfig({
      ...TEST_ENVIRONMENT,
      GEMINI_API_KEY: "",
      OPENAI_COMPATIBLE_BASE_URL: "https://api.example.test/v1/",
    });
    expect(config.GEMINI_API_KEY).toBeUndefined();
    expect(config.OPENAI_COMPATIBLE_BASE_URL).toBe("https://api.example.test/v1");
  });
});
