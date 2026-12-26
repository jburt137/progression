# Database setup (dev first - do not push to prod until Jared says)

## Existing `progression-dev` database (already ran 0001 + 0002)

Run the additive v2 migration only:

```sh
npx wrangler d1 execute progression-dev --remote --file=migrations/0003_groups_v2.sql
```

This keeps all existing tables intact, adds `join_mode`, `invite_code`, and `updated_at` to `groups`, creates the normalized `accounts`, `group_memberships`, and `group_join_requests` tables, and backfills existing `user_data` / `groups` / `group_members` / `join_requests` rows automatically.

## Fresh D1 database (e.g. new dev or future prod)

1. `npx wrangler login`
2. `npx wrangler d1 create progression-dev` (or `progression-prod`)
3. Run all migrations in order:
   ```sh
   npx wrangler d1 execute progression-dev --remote --file=migrations/0001_init.sql
   npx wrangler d1 execute progression-dev --remote --file=migrations/0002_user_data.sql
   npx wrangler d1 execute progression-dev --remote --file=migrations/0003_groups_v2.sql
   ```
4. Cloudflare Pages project (`progression-9ma` for dev): Settings -> Functions / Bindings -> Add D1 database binding: Variable name `DB` -> `progression-dev`. Redeploy.
5. Optional import from `progression-private-data`:
   ```sh
   node tools/migrate_private_data_to_sql.mjs ../progression-private-data > import.sql
   npx wrangler d1 execute progression-dev --remote --file=import.sql
   ```
   Delete `import.sql` afterwards.
6. Verify create, invite link join, rotate invite, approve/reject, kick, leave, delete, and private-group sharing on dev before pushing to prod.
