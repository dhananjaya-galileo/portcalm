import { randomBytes } from "crypto";

// Letters and digits only, so the password can be typed or pasted anywhere.
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";

export const generatePassword = (length = 16): string => {
  const bytes = randomBytes(length);
  let out = "";
  for (let i = 0; i < length; i++) out += ALPHABET[bytes[i] % ALPHABET.length];
  return out;
};

/** Returns the reasons the seed must not run; empty when it is safe. */
export const seedBlockers = (env: NodeJS.ProcessEnv): string[] => {
  const problems: string[] = [];
  if (env.NODE_ENV !== "development") {
    problems.push(
      `NODE_ENV is "${env.NODE_ENV ?? ""}". The seed only runs with NODE_ENV=development (local setup).`,
    );
  }
  if (!env.BACKEND_BASE_URL) problems.push("BACKEND_BASE_URL is not set.");
  if (!env.ADMIN_EMAIL) problems.push("ADMIN_EMAIL is not set.");
  if (!env.ADMIN_PASSWORD) problems.push("ADMIN_PASSWORD is not set.");
  return problems;
};
