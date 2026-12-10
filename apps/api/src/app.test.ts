import { Writable } from "node:stream";
import express from "express";
import { pinoHttp } from "pino-http";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { buildApp } from "./app.js";
import { loadConfig } from "./core/config/load-config.js";
import { AppError } from "./core/errors/app-error.js";
import { createErrorMiddleware } from "./core/errors/error-middleware.js";
import { createLogger } from "./core/logger/create-logger.js";
import { assignRequestId } from "./core/http/assign-request-id.js";

const ALLOWED_ORIGIN = "http://localhost:3000";
const silentLogger = createLogger("silent");
const app = buildApp({
  config: loadConfig({ WEB_ORIGINS: ALLOWED_ORIGIN, NODE_ENV: "test" }),
  logger: silentLogger,
});

function buildAppThatThrows(error: unknown) {
  return express()
    .use(assignRequestId)
    .use(pinoHttp({ logger: silentLogger }))
    .get("/explode", () => {
      throw error;
    })
    .use(createErrorMiddleware());
}

describe("api foundation", () => {
  it("reports health without authentication", async () => {
    const response = await request(app).get("/health");
    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: "ok" });
  });

  it("answers unknown routes with a typed 404 error and a request id", async () => {
    const response = await request(app).get("/does-not-exist");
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
      .set("Content-Type", "application/json")
      .send(JSON.stringify({ padding: "x".repeat(40_000) }));
    expect(response.status).toBe(413);
    expect(response.body.code).toBe("PAYLOAD_TOO_LARGE");
  });

  it("throttles an IP after its per-minute limit but never throttles /health", async () => {
    const strictApp = buildApp({
      config: loadConfig({ WEB_ORIGINS: ALLOWED_ORIGIN, RATE_LIMIT_REQUESTS_PER_MINUTE: "2" }),
      logger: silentLogger,
    });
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
    const loggingApp = buildApp({
      config: loadConfig({ WEB_ORIGINS: ALLOWED_ORIGIN }),
      logger: capturingLogger,
    });

    await request(loggingApp)
      .post("/chats")
      .set("Content-Type", "application/json")
      .send('{"question":"what is my salary at ACME-SENTINEL');

    expect(loggedLines.join("")).not.toContain("ACME-SENTINEL");
  });

  it("never leaks internal error details or stack traces", async () => {
    const response = await request(buildAppThatThrows(new Error("db password is hunter2"))).get(
      "/explode",
    );
    expect(response.status).toBe(500);
    expect(response.body.code).toBe("INTERNAL_ERROR");
    expect(JSON.stringify(response.body)).not.toContain("hunter2");
  });

  it("maps an AppError to its status and user-facing message", async () => {
    const error = new AppError("DOCUMENT_NOT_FOUND", { internalDetail: "row missing for id 42" });
    const response = await request(buildAppThatThrows(error)).get("/explode");
    expect(response.status).toBe(404);
    expect(response.body.message).toMatch(/couldn't find that document/);
    expect(JSON.stringify(response.body)).not.toContain("row missing");
  });
});
