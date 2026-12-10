import { z } from "zod";

export const isoTimestampSchema = z.iso.datetime({ offset: true });
