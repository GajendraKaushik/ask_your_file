import type { AuthContext } from "../modules/auth/require-auth.js";

declare global {
  namespace Express {
    interface Request {
      requestId: string;
      /** Set by requireAuth; read it through getAuthContext(). */
      auth?: AuthContext;
    }
  }
}
