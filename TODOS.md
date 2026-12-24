# Progression TODOS — security, data integrity, accounts

Prototype v23 is local/preview only. Do not move to dev until Jared approves the prototype.

## Accounts (Google / Apple / Facebook)
- [ ] Create OAuth apps: Google Cloud, Apple Developer (Sign in with Apple), Meta for Developers (Facebook Login). Jared owns these accounts/keys.
- [ ] Backend auth on Cloudflare Pages Functions/Workers: authorization-code + PKCE where supported, verify ID tokens server-side (issuer, audience, expiry, signature), never trust client-supplied identity.
- [ ] Sessions: httpOnly, Secure, SameSite cookies; short-lived access + rotating refresh; CSRF tokens on state-changing requests.
- [ ] Account linking: same verified email across providers = one account only after explicit confirmation; prevent account takeover via unverified email.
- [ ] Rate-limit auth + API endpoints; bot/abuse protection (Cloudflare Turnstile on sensitive forms).
- [ ] Delete-account + export-my-data flows; Apple requires account deletion in-app if accounts exist.

## Private data store
- [ ] Jared creates new private repo (e.g. `progression-private`) for people's checklist/preference data. Public catalog repo never holds private checklists.
- [ ] Server-side token scoped ONLY to private repo, stored as encrypted Cloudflare secret, rotated; never in client code.
- [ ] Per-user file/object keyed by opaque user ID (not email/name). Schema-version every record.
- [ ] Optimistic concurrency (ETag/version check) + three-way merge like current sync; empty-overwrite and stale-write guards (already prototyped in v15/v16 — keep).
- [ ] Backups: scheduled export/snapshot of private store; test restore. Git history alone is not a backup plan.
- [ ] Consider real DB (Cloudflare D1/KV) when user count grows; GitHub-as-DB has rate limits and commit-per-write cost.

## Privacy / consent
- [ ] Click agreement versioned; store version + timestamp per user; re-prompt on material changes.
- [ ] Separate opt-ins, all off by default: (1) public summary, (2) data-sharing/sale to companies/data brokers to support app. Never bundle with account creation.
- [ ] Revocation stops future sharing; document what already-shared data can/cannot be recalled.
- [ ] Privacy policy + terms pages; data inventory (what, why, retention); GDPR/CCPA rights: access, delete, opt out of sale, Do Not Sell link if applicable.
- [ ] Minors: age gate / no data sale for minors; COPPA review before launch.
- [ ] No ads planned; premium plan later (payments via Stripe/etc., never store card data).

## Web security
- [ ] CSP, HSTS, X-Content-Type-Options, Referrer-Policy, frame protection headers on Cloudflare.
- [ ] Escape all user content (names, city, titles) — XSS tests for profile/community/contribute fields.
- [ ] Validate/sanitize every API input server-side: size limits, field allowlists, reject email/IP/full-name in public records (current backend does this — keep).
- [ ] Contribution PR/issue endpoints: auth or Turnstile + rate limits + spam moderation queue; never auto-merge.
- [ ] Secrets: GitHub tokens least-privilege, expiry, rotation calendar; branch protection on main+dev (done); required checks (done).
- [ ] Dependency/CI: pin actions, Dependabot, secret scanning, CodeQL if available.
- [ ] Audit log for admin/moderation actions; 2FA on GitHub/Cloudflare/Google/Apple/Meta accounts.

## Data corruption
- [ ] Catalog data: validator in CI (done), bundle-freshness check (done), duplicate-ID/order checks (done).
- [ ] Profile writes: schema validation, max size, progress keys must exist in catalog, reject unknown fields.
- [ ] Idempotent writes + retry safety; partial-failure rollback; conflict UI instead of silent overwrite.
- [ ] Migration scripts versioned + tested on copies before prod; never hand-edit user records.
- [ ] Monitoring: error alerts on API failures, failed Validate runs, unusual write volume.

## Product
- [ ] Feature-request button drafts a GitHub issue (repo is GitHub; switch to GitLab only if Jared moves it).
- [ ] Preferences sync: catalog order, theme, default view, privacy toggles.
- [ ] Premium design: what is free forever vs premium; grandfather early users?
- [ ] Saga expansion: see SAGA-IDEAS.md.

## Data provenance

- [ ] Keep the data sourcing rule (CONTRIBUTING.md): facts from anywhere,
      descriptions in our own words, no copied CC BY-SA prose (Fandom/
      Wikipedia) in the owned catalog compilation; record sources per
      catalog; segregate + attribute any deliberate CC import.
