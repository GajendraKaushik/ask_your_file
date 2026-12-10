import { z } from "zod";

export const currentUserResponseSchema = z.object({
  userId: z.uuid(),
});

export type CurrentUserResponse = z.infer<typeof currentUserResponseSchema>;
