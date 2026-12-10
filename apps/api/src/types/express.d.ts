import "express-serve-static-core";
import type { AuthContext } from "../modules/auth/require-auth.js";

declare module "express-serve-static-core" {
  interface Request {
    requestId: string;
    /** Set by requireAuth; read it through getAuthContext(). */
    auth?: AuthContext;
  }
}
