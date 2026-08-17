import { spawnSync } from "node:child_process";

import { bootstrapLocalTestUsers } from "./bootstrap-local-test-users.mjs";
import {
  getLocalSupabaseEnvironment,
  getTestPassword,
} from "./local-supabase.mjs";

const password = getTestPassword();
const local = getLocalSupabaseEnvironment();
await bootstrapLocalTestUsers({ password });

const childEnvironment = {
  ...process.env,
  NEXT_PUBLIC_SUPABASE_URL: local.apiUrl,
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: local.publishableKey,
  BLOOM_OPS_LOCAL_SERVICE_ROLE_KEY: local.serviceRoleKey,
  BLOOM_OPS_TEST_PASSWORD: password,
};
delete childEnvironment.NO_COLOR;

const result = spawnSync("npx", ["playwright", "test", ...process.argv.slice(2)], {
  cwd: process.cwd(),
  stdio: "inherit",
  env: childEnvironment,
});

process.exit(result.status ?? 1);
