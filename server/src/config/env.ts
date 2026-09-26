import { z } from "zod";

const boolean = z.enum(["true", "false"]).default("false").transform(value => value === "true");

const schema = z.object({
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  CLIENT_ORIGINS: z.string().default("http://localhost:5173"),
  ASSIGNMENT_INTERVIEWS_ENABLED: boolean,
  ENABLE_LEGACY_CV: boolean,
});

export const config = schema.parse(process.env);
export const clientOrigins = config.CLIENT_ORIGINS.split(",").map(origin => origin.trim()).filter(Boolean);
