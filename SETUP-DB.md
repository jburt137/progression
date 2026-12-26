# Database setup (dev first — do not push to prod until Jared says)

1. `npx wrangler login`
2. `npx wrangler d1 create progression-dev`
3. `npx wrangler d1 execute progression-dev --remote --file=migrations/0001_init.sql`
4. Cloudflare Pages dev project (progression-9ma): Settings → Functions / Bindings → Add D1 database binding: Variable name `DB` → `progression-dev`. Redeploy dev.
5. Optional import: `node tools/migrate_private_data_to_sql.mjs ../progression-private-data > import.sql` then `npx wrangler d1 execute progression-dev --remote --file=import.sql` — delete import.sql afterwards.
6. Verify dev groups create/join/approve/leave, then ask Jared before prod.
