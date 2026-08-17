import { spawn } from "node:child_process";

import { getLocalSupabaseEnvironment } from "./local-supabase.mjs";

const local = getLocalSupabaseEnvironment();
const childEnvironment = {
  ...process.env,
  NEXT_PUBLIC_SUPABASE_URL: local.apiUrl,
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: local.publishableKey,
};
delete childEnvironment.BLOOM_OPS_LOCAL_SERVICE_ROLE_KEY;
delete childEnvironment.BLOOM_OPS_TEST_PASSWORD;

const child = spawn("npm", ["run", "dev", "--", "--webpack", "--port", "3100"], {
  cwd: process.cwd(),
  stdio: "inherit",
  env: childEnvironment,
});

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => child.kill(signal));
}

child.on("exit", (code, signal) => {
  if (signal) process.kill(process.pid, signal);
  else process.exit(code ?? 1);
});
