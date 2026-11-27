import dotenv from "dotenv";
import { z } from "zod";

dotenv.config();

const envSchema = z.object({
  PORT: z.coerce.number().default(3000),
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
  LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace"]).default("debug"),
  CORS_ORIGIN: z.string().default("*"),
  DATABASE_URL: z.string().optional(),
  DIRECT_URL: z.string().optional(),
  GEMINI_API_KEY: z.string().optional(),
  GEMINI_MODEL: z.string().default("gemini-2.5-flash"),
  WISPR_FLOW_API_KEY: z.string().optional(),
  SWIGGY_MCP_MODE: z.enum(["live", "mock"]).default("mock"),
  SWIGGY_MCP_COMMAND: z.string().optional(),
  SWIGGY_MCP_ARGS: z.string().optional(),
  DEFAULT_HOUSEHOLD_ID: z.string().default("default_household"),
  DEFAULT_APPROVAL_LIMIT: z.coerce.number().default(500),
  DEFAULT_ELDER_NAME: z.string().default("Mummy/Papa"),
  DEFAULT_LANGUAGE: z.string().default("hi-IN"),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error("❌ Invalid environment variables:", parsed.error.format());
  process.exit(1);
}

export const env = parsed.data;
