import { Writable } from "node:stream";
import request from "supertest";
import { currentUserResponseSchema } from "@cwyd/shared";
import { describe, expect, it } from "vitest";
import { createLogger } from "./core/logger/create-logger.js";
import {
  buildTestApp,
  TEST_ACCESS_TOKEN,
  TEST_USER_ID,
  TEST_WEB_ORIGIN,
} from "./testing/build-test-app.js";

const ALLOWED_ORIGIN = TEST_WEB_ORIGIN;
const app = buildTestApp();

describe("api foundation", () => {
  it("reports health without authentication", async () => {
    const response = await request(app).get("/health");
    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: "ok" });
  });

  it("requires sign-in for every route except /health", async () => {
    const response = await request(app).get("/anything-else");
    expect(response.status).toBe(401);
    expect(response.body.code).toBe("UNAUTHENTICATED");
  });

  it("answers unknown routes with a typed 404 error and a request id", async () => {
    const response = await request(app)
      .get("/does-not-exist")
      .set("Authorization", `Bearer ${TEST_ACCESS_TOKEN}`);
    expect(response.status).toBe(404);
    expect(response.body.code).toBe("ROUTE_NOT_FOUND");
    expect(response.body.requestId).toBe(response.headers["x-request-id"]);
  });

  it("rejects malformed JSON with a validation error", async () => {
    const response = await request(app)
      .post("/does-not-exist")
      .set("Content-Type", "application/json")
      .send("{not json");
    expect(response.status).toBe(400);
    expect(response.body.code).toBe("VALIDATION_FAILED");
  });

  it("rejects a JSON body over the size limit with 413", async () => {
    const response = await request(app)
      .post("/does-not-exist")
      .set("Authorization", `Bearer ${TEST_ACCESS_TOKEN}`)
      .set("Content-Type", "application/json")
      .send(JSON.stringify({ padding: "x".repeat(40_000) }));
    expect(response.status).toBe(413);
    expect(response.body.code).toBe("PAYLOAD_TOO_LARGE");
  });

  it("throttles an IP after its per-minute limit but never throttles /health", async () => {
    const strictApp = buildTestApp({ environment: { RATE_LIMIT_REQUESTS_PER_MINUTE: "2" } });
    await request(strictApp).get("/anything");
    await request(strictApp).get("/anything");
    const throttled = await request(strictApp).get("/anything");
    const health = await request(strictApp).get("/health");

    expect(throttled.status).toBe(429);
    expect(throttled.body.code).toBe("RATE_LIMITED");
    expect(health.status).toBe(200);
  });

  it("gives CORS access only to the configured web origin", async () => {
    const allowed = await request(app).get("/health").set("Origin", ALLOWED_ORIGIN);
    const blocked = await request(app).get("/health").set("Origin", "https://evil.example.com");
    expect(allowed.headers["access-control-allow-origin"]).toBe(ALLOWED_ORIGIN);
    expect(blocked.headers["access-control-allow-origin"]).toBeUndefined();
  });

  it("refuses a CORS preflight from an unknown origin", async () => {
    const response = await request(app)
      .options("/documents")
      .set("Origin", "https://evil.example.com")
      .set("Access-Control-Request-Method", "POST");
    expect(response.headers["access-control-allow-origin"]).toBeUndefined();
  });

  it("replaces a malformed incoming request id with a fresh one", async () => {
    const response = await request(app).get("/health").set("X-Request-Id", "<script>");
    expect(response.headers["x-request-id"]).not.toBe("<script>");
  });

  it("keeps the body of a malformed JSON request out of the logs", async () => {
    const loggedLines: string[] = [];
    const capturingLogger = createLogger(
      "info",
      new Writable({
        write(chunk, _encoding, done) {
          loggedLines.push(String(chunk));
          done();
        },
      }),
    );
    const loggingApp = buildTestApp({ logger: capturingLogger });

    await request(loggingApp)
      .post("/chats")
      .set("Content-Type", "application/json")
      .send('{"question":"what is my salary at ACME-SENTINEL');

    expect(loggedLines.join("")).not.toContain("ACME-SENTINEL");
  });

  it("rejects /me without a bearer token", async () => {
    const response = await request(app).get("/me");
    expect(response.status).toBe(401);
    expect(response.body.code).toBe("UNAUTHENTICATED");
  });

  it("rejects /me with an invalid token", async () => {
    const response = await request(app).get("/me").set("Authorization", "Bearer forged");
    expect(response.status).toBe(401);
  });

  it("identifies the caller only from the verified token", async () => {
    const response = await request(app)
      .get("/me?userId=someone-else")
      .set("Authorization", `Bearer ${TEST_ACCESS_TOKEN}`)
      .set("X-User-Id", "someone-else");
    expect(response.status).toBe(200);
    expect(currentUserResponseSchema.parse(response.body)).toEqual({ userId: TEST_USER_ID });
  });
});
