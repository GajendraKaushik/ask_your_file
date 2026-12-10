import type { CurrentUserResponse } from "@cwyd/shared";
import { Router } from "express";
import { getAuthContext } from "./require-auth.js";

export function createAuthRouter(): Router {
  const router = Router();

  router.get("/me", (request, response) => {
    const body: CurrentUserResponse = { userId: getAuthContext(request).userId };
    response.json(body);
  });

  return router;
}
