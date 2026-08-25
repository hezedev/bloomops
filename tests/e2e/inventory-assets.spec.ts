import { expect, test, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";

const PASSWORD = process.env.BLOOM_OPS_TEST_PASSWORD ?? "";
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const PUBLISHABLE_KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "";
const SERVICE_ROLE_KEY = process.env.BLOOM_OPS_LOCAL_SERVICE_ROLE_KEY ?? "";
if (!PASSWORD || !SUPABASE_URL || !PUBLISHABLE_KEY || !SERVICE_ROLE_KEY) {
  throw new Error("Run through npm run test:e2e:local.");
}

const accounts = { manager: "manager@bloom-ops.local", housekeeping: "housekeeping@bloom-ops.local" } as const;
const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, { auth: { autoRefreshToken: false, persistSession: false } });
const token = Date.now().toString().slice(-7);
const linenName = `E2E Bath towels ${token}`;
const linenSku = `E2E-TWL-${token}`;
const assetTag = `E2E-VAC-${token}`;
const keyTag = `E2E-KEY-${token}`;
const floorLocation = `E2E Floor store ${token}`;
const repairLocation = `E2E Repair bench ${token}`;

async function login(page: Page, email: string) {
  await page.goto("/login");
  await page.getByLabel("Work email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in to Bloom Ops" }).click();
  await expect(page).toHaveURL(/\/overview$/, { timeout: 30_000 });
}

test.describe.serial("Location-aware inventory and controlled assets", () => {
  test.beforeAll(async () => {
    const { error } = await admin.from("inventory_locations").insert([
      { name: floorLocation, location_type: "other" },
      { name: repairLocation, location_type: "repair" },
    ]);
    expect(error).toBeNull();
  });

  test("Gertraud distributes reusable linen and manages asset and key custody", async ({ page }) => {
    test.slow();
    await login(page, accounts.manager);
    await page.getByRole("link", { name: "Inventory", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Inventory", exact: true })).toBeVisible();

    await page.locator(".page-header").getByRole("link", { name: "Stock item" }).click();
    await page.getByLabel("Item name").fill(linenName);
    await page.getByLabel("SKU").fill(linenSku);
    await page.getByLabel("Category").selectOption("towels");
    await page.getByLabel("Stock type").selectOption("reusable");
    await page.getByLabel("Counting unit").selectOption("each");
    await page.getByLabel("Default location").selectOption({ label: "Housekeeping store" });
    await page.getByLabel("Low-stock level").fill("12");
    await page.getByRole("button", { name: "Create item" }).click();
    await page.locator("#movement-quantity").fill("30");
    await page.locator("#movement-reason").fill("Opening clean towel stock");
    await page.getByRole("button", { name: "Update stock" }).click();
    await page.locator("#transfer-from").selectOption({ label: "Housekeeping store" });
    await page.locator("#transfer-to").selectOption({ label: "Laundry" });
    await page.locator("#transfer-quantity").fill("10");
    await page.locator("#transfer-reason").fill("Sent to laundry cycle");
    await page.getByRole("button", { name: "Transfer stock" }).click();
    await expect(page.getByText("Stock transferred.")).toBeVisible();
    await expect(page.getByText("20 each", { exact: true })).toBeVisible();
    await expect(page.getByText("10 each", { exact: true })).toBeVisible();

    await page.getByRole("link", { name: "Inventory", exact: true }).click();
    await page.locator(".page-header").getByRole("link", { name: "Asset" }).click();
    await page.getByLabel("Asset ID").fill(assetTag);
    await page.getByLabel("Asset name").fill("Housekeeping vacuum");
    await page.getByLabel("Asset type").selectOption("equipment");
    await page.getByLabel("Category").selectOption("housekeeping_equipment");
    await page.getByLabel("Current location").selectOption({ label: floorLocation });
    await page.getByRole("button", { name: "Register asset" }).click();
    await expect(page.getByRole("heading", { name: "Housekeeping vacuum" })).toBeVisible();
    const { data: vacuum } = await admin.from("inventory_assets").select("id").eq("asset_tag", assetTag).single();
    expect(vacuum?.id).toBeTruthy();
    await page.goto(page.url(), { waitUntil: "domcontentloaded" });
    await page.getByLabel("Status").selectOption("in_repair");
    await page.getByLabel("Condition", { exact: true }).selectOption("poor");
    await page.getByLabel("Location Optional").selectOption({ label: repairLocation });
    await page.getByLabel("Movement / condition note").fill("Motor loses suction; sent for repair");
    await page.getByRole("button", { name: "Record update" }).click();
    await expect.poll(async () => {
      const { data } = await admin.from("inventory_assets").select("status").eq("id", vacuum?.id ?? "").single();
      return data?.status;
    }).toBe("in_repair");
    await page.goto(`/inventory/assets/${vacuum?.id}`, { waitUntil: "domcontentloaded" });
    await expect(page.getByText("Motor loses suction; sent for repair", { exact: true })).toBeVisible();

    await page.goto("/inventory/assets/new?type=key_access", { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("heading", { name: "Register key or fob" })).toBeVisible();
    await page.getByLabel("Asset ID").fill(keyTag);
    await page.getByLabel("Asset name").fill("A-101 spare key");
    await page.getByLabel("Key / fob code").fill("A101-SPARE");
    await page.getByLabel("Access scope").fill("Building entrance and Apartment A-101");
    await page.getByLabel("Current location").selectOption({ label: "Central warehouse" });
    await page.getByRole("button", { name: "Register key or fob" }).click();
    await expect(page.getByRole("heading", { name: "A-101 spare key" })).toBeVisible();
    const { data: key } = await admin.from("inventory_assets").select("id").eq("asset_tag", keyTag).single();
    expect(key?.id).toBeTruthy();
    await page.goto(page.url(), { waitUntil: "domcontentloaded" });
    await page.getByLabel("Holder Optional").selectOption({ label: "Elena Rossi" });
    await page.getByLabel("Movement / condition note").fill("Issued for housekeeping access");
    await page.getByRole("button", { name: "Record update" }).click();
    await expect.poll(async () => {
      const { data } = await admin.from("inventory_assets").select("assigned_employee_id").eq("id", key?.id ?? "").single();
      return data?.assigned_employee_id;
    }).not.toBeNull();
    await page.goto(`/inventory/assets/${key?.id}`, { waitUntil: "domcontentloaded" });
    await expect(page.getByText("Issued for housekeeping access", { exact: true })).toBeVisible();
    await expect(page.getByRole("definition").filter({ hasText: "Elena Rossi" })).toBeVisible();

    await page.goto("/inventory?view=keys", { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("link").filter({ hasText: keyTag })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  });

  test("frontline staff sees operational stock and assets but not key custody", async ({ page }) => {
    await login(page, accounts.housekeeping);
    await page.goto("/inventory?view=assets", { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("link").filter({ hasText: assetTag })).toBeVisible();
    await page.goto("/inventory?view=keys", { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("heading", { name: "Management access required" })).toBeVisible();

    const client = createClient(SUPABASE_URL, PUBLISHABLE_KEY, { auth: { autoRefreshToken: false, persistSession: false } });
    const { error: loginError } = await client.auth.signInWithPassword({ email: accounts.housekeeping, password: PASSWORD });
    if (loginError) throw loginError;
    const { data, error } = await client.from("inventory_assets").select("asset_tag").eq("asset_tag", keyTag);
    expect(error).toBeNull();
    expect(data).toHaveLength(0);
    await client.auth.signOut();
  });
});
