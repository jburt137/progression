# Database setup (dev first - do not push to prod until Jared says)

## Existing `progression-dev` database (already ran 0001 + 0002)

Run the additive migrations in order:

```sh
npx wrangler d1 execute progression-dev --remote --file=migrations/0003_groups_v2.sql
npx wrangler d1 execute progression-dev --remote --file=migrations/0004_auth_metadata.sql
npx wrangler d1 execute progression-dev --remote --file=migrations/0005_help_tickets.sql
```

- `0003_groups_v2.sql` keeps all existing tables intact, adds `join_mode`, `invite_code`, and `updated_at` to `groups`, creates `accounts`, `group_memberships`, and `group_join_requests`, and backfills existing `user_data` / `groups` / `group_members` / `join_requests` rows.
- `0004_auth_metadata.sql` adds privacy-safe sign-in and session metadata (`provider`, `first_sign_in_at`, `first_sign_in_date`, `last_sign_in_at`, `last_sign_in_date`, `last_seen_at`, `sign_in_count`, `total_session_seconds`, `last_session_seconds`, `last_device_type`, `last_client`, `last_ip_hash`, and Cloudflare rough location `last_city` / `last_region` / `last_country` / `last_timezone`) on `accounts`, plus an `auth_sessions` history table. Raw IPs are never stored: only a keyed HMAC-SHA256 hash (salted with the `IP_HASH_SALT` secret).

### Required secret: `IP_HASH_SALT`

In Cloudflare Pages -> Settings -> Variables and Secrets, add an **encrypted** secret `IP_HASH_SALT` (a long random string, e.g. `openssl rand -hex 32`) for each environment. Keep it secret and stable: changing it changes all future hashes (old ones won't match). If it ever leaks, rotate it. Without it, the code falls back to `SESSION_SECRET` / `GOOGLE_CLIENT_SECRET`.

## Fresh D1 database (e.g. new dev or future prod)

1. `npx wrangler login`
2. `npx wrangler d1 create progression-dev` (or `progression-prod`)
3. Run all migrations in order:
   ```sh
   npx wrangler d1 execute progression-dev --remote --file=migrations/0001_init.sql
   npx wrangler d1 execute progression-dev --remote --file=migrations/0002_user_data.sql
   npx wrangler d1 execute progression-dev --remote --file=migrations/0003_groups_v2.sql
   npx wrangler d1 execute progression-dev --remote --file=migrations/0004_auth_metadata.sql
   npx wrangler d1 execute progression-dev --remote --file=migrations/0005_help_tickets.sql
   ```
4. Cloudflare Pages project (`progression-9ma` for dev): Settings -> Functions / Bindings -> Add D1 database binding: Variable name `DB` -> `progression-dev`. Redeploy.
5. Optional import from `progression-private-data`:
   ```sh
   node tools/migrate_private_data_to_sql.mjs ../progression-private-data > import.sql
   npx wrangler d1 execute progression-dev --remote --file=import.sql
   ```
   Delete `import.sql` afterwards.
6. Verify create, invite link join, rotate invite, approve/reject, kick, leave, delete, private-group sharing, and sign-in/session metadata on dev before pushing to prod.
