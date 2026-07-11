import { config } from "dotenv";

config({ path: [".env.local", ".env"] });

/**
 * Set publicMetadata.role for a Clerk user by email, via Clerk's Backend API
 * directly (no SDK, so it works standalone without a Next.js runtime).
 * Usage: tsx scripts/set-clerk-role.ts <email> <student|staff|admin>
 */
async function main() {
  const [email, role] = process.argv.slice(2);
  if (!email || !["student", "staff", "admin"].includes(role ?? "")) {
    console.error("Usage: tsx scripts/set-clerk-role.ts <email> <student|staff|admin>");
    process.exit(1);
  }

  const secretKey = process.env.CLERK_SECRET_KEY;
  if (!secretKey || secretKey.includes("...")) {
    console.error("✗ CLERK_SECRET_KEY is unset or a placeholder in .env.local");
    process.exit(1);
  }

  const findRes = await fetch(
    `https://api.clerk.com/v1/users?email_address[]=${encodeURIComponent(email)}`,
    { headers: { Authorization: `Bearer ${secretKey}` } },
  );
  if (!findRes.ok) {
    console.error(`✗ Clerk API ${findRes.status}:`, await findRes.text());
    process.exit(1);
  }
  const users = (await findRes.json()) as { id: string; email_addresses: { email_address: string }[] }[];
  if (users.length === 0) {
    console.error(`✗ No Clerk user found with email ${email}`);
    process.exit(1);
  }
  const user = users[0];

  const patchRes = await fetch(`https://api.clerk.com/v1/users/${user.id}/metadata`, {
    method: "PATCH",
    headers: {
      Authorization: `Bearer ${secretKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ public_metadata: { role } }),
  });
  if (!patchRes.ok) {
    console.error(`✗ Clerk API ${patchRes.status}:`, await patchRes.text());
    process.exit(1);
  }

  console.log(`✓ Set publicMetadata.role = "${role}" for ${email} (user id: ${user.id})`);
  console.log("  Sign out and back in (or wait for the session to refresh) for the new role claim to take effect.");
}

main().catch((e) => {
  console.error("✗ failed:", e.message);
  process.exit(1);
});
