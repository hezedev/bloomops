import { expect, test, type Page } from "@playwright/test";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const PASSWORD = process.env.BLOOM_OPS_TEST_PASSWORD ?? "";
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const PUBLISHABLE_KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "";
const SERVICE_ROLE_KEY = process.env.BLOOM_OPS_LOCAL_SERVICE_ROLE_KEY ?? "";

if (!PASSWORD || !SUPABASE_URL || !PUBLISHABLE_KEY || !SERVICE_ROLE_KEY) {
  throw new Error("Run acceptance tests through npm run test:e2e:local.");
}

const managerEmail = "manager@bloom-ops.local";
const housekeepingEmail = "housekeeping@bloom-ops.local";
const employeeEmail = "staff-record@e2e.bloom-ops.local";
let admin: SupabaseClient;
let employeeId = "";

async function login(page: Page, email: string) {
  await page.goto("/login");
  await page.getByLabel("Work email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in to Bloom Ops" }).click();
  await expect(page).toHaveURL(/\/overview$/);
}

test.describe.configure({ mode: "serial" });

test.beforeAll(async () => {
  admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  await admin.from("employees").delete().eq("email", employeeEmail);
  const { data, error } = await admin.from("employees").insert({
    first_name: "Gertraud",
    last_name: "Weiss",
    email: employeeEmail,
    phone: null,
    department: "management",
    job_title: "Operations Manager",
    start_date: "2024-02-01",
    date_of_birth: null,
    nationality: null,
    sex: null,
    notes: null,
    profile_id: null,
    is_active: true,
  }).select("id").single();
  if (error) throw error;
  employeeId = data.id;
});

test.afterAll(async () => {
  if (!employeeId) return;
  const { data: files } = await admin.from("employee_files").select("storage_path").eq("employee_id", employeeId);
  const paths = (files ?? []).map((file) => file.storage_path);
  if (paths.length) await admin.storage.from("employee-files").remove(paths);
  await admin.from("employees").delete().eq("id", employeeId);
});

test("management builds and opens a protected staff record with photo and HR files", async ({ page }) => {
  await login(page, managerEmail);
  await page.goto(`/staff/${employeeId}`);
  await expect(page.getByRole("heading", { name: "Gertraud Weiss" })).toBeVisible();

  await expect(page.getByRole("link", { name: "Edit record" })).toHaveAttribute("href", `/staff/${employeeId}/edit`);
  await page.goto(`/staff/${employeeId}/edit`, { waitUntil: "domcontentloaded" });
  await page.getByLabel("Date of birth").fill("1984-06-12");
  await page.getByLabel("Nationality").fill("Austrian");
  await page.getByLabel("Sex").selectOption("female");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("12/06/1984")).toBeVisible();
  await expect(page.getByText("Austrian", { exact: true })).toBeVisible();
  await expect(page.getByText("Female", { exact: true })).toBeVisible();

  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=", "base64");
  await page.locator("#employee-profile-photo").setInputFiles({ name: "gertraud.png", mimeType: "image/png", buffer: png });
  await page.getByRole("button", { name: "Upload photo" }).click();
  await expect(page.getByText("Profile photo updated.")).toBeVisible();
  await expect(page.locator(".employee-profile-photo.has-photo").first()).toHaveCSS("background-image", /employee-files/);

  const pdf = Buffer.from("%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF", "utf8");
  await page.getByLabel("Document type").selectOption("residence_permit");
  await page.locator("#employee-document").setInputFiles({ name: "residence-permit.pdf", mimeType: "application/pdf", buffer: pdf });
  await page.getByRole("button", { name: "Upload document" }).click();
  await expect(page.getByRole("article").getByText("Residence permit", { exact: true })).toBeVisible();
  await expect(page.getByText("residence-permit.pdf", { exact: true })).toBeVisible();

  await page.getByLabel("Document type").selectOption("bank_details");
  await page.locator("#employee-document").setInputFiles({ name: "bank-details.pdf", mimeType: "application/pdf", buffer: pdf });
  await page.getByRole("button", { name: "Upload document" }).click();
  await expect(page.getByRole("article").getByText("Bank details", { exact: true })).toBeVisible();
  const secureLinks = page.getByRole("link", { name: "View securely" });
  await expect(secureLinks).toHaveCount(2);
  await expect(secureLinks.first()).toHaveAttribute("href", /\/storage\/v1\/object\/sign\/employee-files\//);

  await page.goto("/staff");
  const employeeRow = page.getByRole("link", { name: /Gertraud Weiss/ });
  await expect(employeeRow).toBeVisible();
  await expect(employeeRow.locator(".staff-avatar.has-photo")).toHaveCSS("background-image", /employee-files/);

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(1);
});

test("frontline staff cannot read another employee's identity or private files", async ({ page }) => {
  const client = createClient(SUPABASE_URL, PUBLISHABLE_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { error: loginError } = await client.auth.signInWithPassword({ email: housekeepingEmail, password: PASSWORD });
  if (loginError) throw loginError;

  const { data: employeeRows, error: employeeError } = await client.from("employees").select("id").eq("id", employeeId);
  expect(employeeError).toBeNull();
  expect(employeeRows).toHaveLength(0);
  const { data: fileRows, error: fileError } = await client.from("employee_files").select("storage_path").eq("employee_id", employeeId);
  expect(fileError).toBeNull();
  expect(fileRows).toHaveLength(0);

  await login(page, housekeepingEmail);
  await page.goto(`/staff/${employeeId}`);
  await expect(page).toHaveURL(/\/access-denied$/);
  await client.auth.signOut();
});
