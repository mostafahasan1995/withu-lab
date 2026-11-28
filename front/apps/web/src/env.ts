import { z } from "zod";

const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  /** Backend origin as seen from this server, without `/api/v1`. */
  API_URL: z.url(),
  /** Public origin of this app. */
  APP_URL: z.url(),
  /** iron-session password; must differ from the admin app's. */
  SESSION_SECRET: z.string().min(32, "SESSION_SECRET must be at least 32 characters"),
});

export type Env = z.infer<typeof schema>;

let cached: Env | undefined;

/** Server-side environment, validated once. Throws with every problem listed. */
export function env(): Env {
  if (!cached) {
    const result = schema.safeParse(process.env);
    if (!result.success) {
      const problems = result.error.issues.map((i) => `  - ${i.path.join(".")}: ${i.message}`);
      throw new Error(`Invalid environment variables:\n${problems.join("\n")}`);
    }
    cached = result.data;
  }
  return cached;
}
