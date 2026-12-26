# Cloudflare D1 (SQLite) Database Setup

Progression uses **Cloudflare D1** (managed SQLite on the free tier: 5M reads/day, 100k writes/day, 5 GB storage) for:
- **Private per-account sync** (`/api/private` → `users` table)
- **Server-authoritative groups, memberships, invite links, and join requests** (`/api/groups` → `groups`, `group_members`, `group_requests` tables)
- **True "My groups only" privacy** (group members' progress is joined server-side from `users` only for fellow members, without publishing to the public GitHub repo)

Public catalog JSON files stay in GitHub as static data (`data/` + `data.js`).

---

## 1. Create the D1 database(s)

You can create separate databases for **dev** and **prod** (recommended) using either the Cloudflare dashboard or Wrangler CLI.

### Option A: Wrangler CLI (fastest)

```sh
npx wrangler login
npx wrangler d1 create progression-dev
npx wrangler d1 create progression-prod
```

### Option B: Cloudflare Dashboard

1. Open **Cloudflare Dashboard → Storage & Databases → D1 SQL Database**.
2. Click **Create** → name it `progression-dev` (and later `progression-prod`).

---

## 2. Apply the schema migration

Run [migrations/0001_init.sql](migrations/0001_init.sql) against your database:

```sh
npx wrangler d1 execute progression-dev --remote --file=migrations/0001_init.sql
```

*(Or open the database's **Console** tab in the Cloudflare Dashboard and paste the contents of `migrations/0001_init.sql`.)*

When deploying to production later:

```sh
npx wrangler d1 execute progression-prod --remote --file=migrations/0001_init.sql
```

---

## 3. Bind `DB` to your Cloudflare Pages project(s)

1. Open **Cloudflare Dashboard → Workers & Pages → your dev Pages project (`progression-9ma`)**.
2. Go to **Settings → Functions → D1 database bindings** (or **Settings → Bindings**).
3. Click **Add binding → D1 database**:
   - **Variable name:** `DB` (must be exact)
   - **D1 database:** `progression-dev`
4. Save and **redeploy** (or push to `dev` to trigger a new deployment).
5. Repeat on the production project (`progressionapp`) using `progression-prod`.

> **Note on `/api/private` fallback:** If `DB` is not bound yet, `/api/private` falls back to `PRIVATE_DATA_TOKEN` (GitHub private repo). As soon as `DB` is bound, both `/api/private` and `/api/groups` automatically use D1 SQLite.

---

## 4. (Optional) Migrate existing JSON data from `progression-private-data`

If you want to carry over existing user checklists/prefs from your local `progression-private-data` clone into D1:

```sh
node tools/migrate_private_data_to_sql.mjs ../progression-private-data > import-private-data.sql
npx wrangler d1 execute progression-dev --remote --file=import-private-data.sql
```

Delete `import-private-data.sql` afterwards (never commit private user data to the public repo).

---

## 5. Verify on Dev

1. Sign in with Google or Facebook on your dev site.
2. Open **Settings → Manage Groups**:
   - Create a private group → reload the page → confirm it persists and shows your live name/percentage.
   - Click **Copy invite link** and open it in another browser/account → click **Join group** → confirm both users immediately see each other in **My Groups** and **Manage Groups**.
   - Test **Privacy choices → My groups only** → confirm fellow group members see your stats while **Community** does not list you.
   - Test **Delete group**, **Leave group**, **Public group discovery**, and **Join request → Approve / Reject**.
