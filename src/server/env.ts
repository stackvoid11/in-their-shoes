import { z } from "zod";

const envSchema = z.object({
  DATABASE_URL: z.url(),
  LLM_PROVIDER: z.enum(["gemini", "groq"]).default("gemini"),
  LLM_MODEL: z.string().min(1),
  LLM_API_KEY: z.string().min(1),
  AI_HOURLY_LIMIT_PER_PLAYER: z.coerce.number().int().positive().default(30),
  AI_DAILY_LIMIT_GLOBAL: z.coerce.number().int().positive().default(300),
});

export type ServerEnv = z.infer<typeof envSchema>;

export function readServerEnv(source: NodeJS.ProcessEnv = process.env): ServerEnv {
  const result = envSchema.safeParse(source);
  if (!result.success) {
    const fields = result.error.issues.map((issue) => issue.path.join(".")).join(", ");
    throw new Error(`Missing or invalid environment variables: ${fields}. See .env.example.`);
  }
  return result.data;
}
