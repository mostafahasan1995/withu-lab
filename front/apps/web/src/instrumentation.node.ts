import { env } from "./env";

// Refuse to start with a missing or bad environment variable.
try {
  env();
} catch (error) {
  console.error((error as Error).message);
  process.exit(1);
}
