import type { CurrentUserResponse } from "@cwyd/shared";
import { Router, type RequestHandler } from "express";
import { getAuthContext } from "./require-auth.js";

export function createAuthRouter(requireAuth: RequestHandler): Router {
  const router = Router();

  router.get("/me", requireAuth, (request, response) => {
    const body: CurrentUserResponse = { userId: getAuthContext(request).userId };
    response.json(body);
  });

  return router;
}
