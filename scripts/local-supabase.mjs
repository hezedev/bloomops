import { execFileSync } from "node:child_process";

function parseEnvironment(output) {
  return Object.fromEntries(
    output
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => {
        const separator = line.indexOf("=");
        const key = line.slice(0, separator);
        const value = line.slice(separator + 1).replace(/^"|"$/g, "");
        return [key, value];
      }),
  );
}

export function getLocalSupabaseEnvironment() {
  const output = execFileSync("supabase", ["status", "-o", "env"], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "inherit"],
  });
  const values = parseEnvironment(output);
  const apiUrl = values.API_URL;

  if (!apiUrl) {
    throw new Error("Local Supabase did not provide an API URL.");
  }

  const url = new URL(apiUrl);
  if (!["127.0.0.1", "localhost"].includes(url.hostname)) {
    throw new Error("Refusing to bootstrap users outside local Supabase.");
  }

  if (!values.PUBLISHABLE_KEY || !values.SERVICE_ROLE_KEY) {
    throw new Error("Local Supabase did not provide the required runtime keys.");
  }

  return {
    apiUrl,
    publishableKey: values.PUBLISHABLE_KEY,
    serviceRoleKey: values.SERVICE_ROLE_KEY,
  };
}

export function getTestPassword() {
  const password = process.env.BLOOM_OPS_TEST_PASSWORD;
  if (!password || password.length < 12) {
    throw new Error(
      "Set BLOOM_OPS_TEST_PASSWORD to a local-only password of at least 12 characters.",
    );
  }
  return password;
}
