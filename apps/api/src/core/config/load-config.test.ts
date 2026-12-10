import { describe, expect, it } from "vitest";
import { InvalidConfigError, loadConfig } from "./load-config.js";

describe("loadConfig", () => {
  it("parses a comma-separated list of web origins", () => {
    const config = loadConfig({ WEB_ORIGINS: "http://localhost:3000, https://cwyd.example.com" });
    expect(config.WEB_ORIGINS).toEqual(["http://localhost:3000", "https://cwyd.example.com"]);
  });

  it("normalises origins with a trailing slash or path to their bare origin", () => {
    const config = loadConfig({
      WEB_ORIGINS: "https://cwyd.example.com/, http://localhost:3000/app",
    });
    expect(config.WEB_ORIGINS).toEqual(["https://cwyd.example.com", "http://localhost:3000"]);
  });

  it("rejects origins that are not http or https", () => {
    expect(() => loadConfig({ WEB_ORIGINS: "mailto:team@example.com" })).toThrow(/WEB_ORIGINS/);
  });

  it("applies defaults for optional variables", () => {
    const config = loadConfig({ WEB_ORIGINS: "http://localhost:3000" });
    expect(config.PORT).toBe(4000);
    expect(config.NODE_ENV).toBe("development");
  });

  it("names every missing or invalid variable without exposing values", () => {
    const loadWithBadEnvironment = () => loadConfig({ PORT: "not-a-port" });
    expect(loadWithBadEnvironment).toThrow(InvalidConfigError);
    expect(loadWithBadEnvironment).toThrow(/WEB_ORIGINS/);
    expect(loadWithBadEnvironment).toThrow(/PORT/);
    expect(loadWithBadEnvironment).not.toThrow(/not-a-port/);
  });
});
