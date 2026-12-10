import express from "express";
import { pinoHttp } from "pino-http";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { createLogger } from "../logger/create-logger.js";
import { assignRequestId } from "../http/assign-request-id.js";
import { AppError } from "./app-error.js";
import { createErrorMiddleware } from "./error-middleware.js";

function buildAppThatThrows(error: unknown) {
  return express()
    .use(assignRequestId)
    .use(pinoHttp({ logger: createLogger("silent") }))
    .get("/explode", () => {
      throw error;
    })
    .use(createErrorMiddleware());
}

describe("createErrorMiddleware", () => {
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

  it("treats other 4xx library errors as validation failures, not server errors", async () => {
    const libraryError = Object.assign(new Error("URI malformed"), { status: 400 });
    const response = await request(buildAppThatThrows(libraryError)).get("/explode");
    expect(response.status).toBe(400);
    expect(response.body.code).toBe("VALIDATION_FAILED");
  });
});
