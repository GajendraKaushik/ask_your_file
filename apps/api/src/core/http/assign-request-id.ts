import { randomUUID } from "node:crypto";
import type { RequestHandler } from "express";

export const REQUEST_ID_HEADER = "x-request-id";
const SAFE_INCOMING_REQUEST_ID = /^[A-Za-z0-9-]{8,64}$/;

/** Reuses a well-formed incoming request id (e.g. from a proxy) or creates one. */
export const assignRequestId: RequestHandler = (request, response, next) => {
  const incoming = request.get(REQUEST_ID_HEADER);
  request.requestId = incoming && SAFE_INCOMING_REQUEST_ID.test(incoming) ? incoming : randomUUID();
  response.setHeader(REQUEST_ID_HEADER, request.requestId);
  next();
};
