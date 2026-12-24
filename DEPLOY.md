# Publish Progression

Progression's site is static: `index.html`, `data.js`, and the data files.
No database, package install, or build step is required to host it.
GitHub Pages or Cloudflare Pages can serve it for free. The optional
profile/proposal backend is Cloudflare Pages Functions:
`functions/api/submit-profile.js` commits one JSON file per consented
profile to GitHub, `functions/api/profiles.js` reads those files for
the People section, and `functions/api/propose-item.js` /
`propose-progression.js` create contribution pull requests/issues.
GitHub Pages alone cannot run those Functions; it shows the bundled demo
people and offers downloadable proposal JSON instead.

## 1. Push it to GitHub

Create a new **empty** public repository named `progression` under your own
GitHub account. Do not add a README, license, or `.gitignore` during creation;
those files are already in this download.

Then unzip this project, open a terminal in the unzipped `progression`
folder, and run:

```sh
git init -b main
git add .
git commit -m "Initial Progression site"
git remote add origin https://github.com/YOUR-USERNAME/progression.git
git push -u origin main
```

Replace `YOUR-USERNAME` with your GitHub username. The repository name only
has to be unique inside your account, so `progression` is the natural name
unless you already have a repository with that name.

## Option A: GitHub Pages (site only, no profile backend)

1. Open the repository on GitHub.
2. Go to **Settings → Pages**.
3. Under **Build and deployment**, choose **Deploy from a branch**.
4. Select branch `main` and folder `/ (root)`.
5. Save.

The site will be published at:

```text
https://YOUR-USERNAME.github.io/progression/
```

Future pushes to `main` update the site. On GitHub Pages,
`/api/submit-profile`, `/api/profiles`, `/api/propose-item`, and
`/api/propose-progression` do not exist, so “Store my info” and proposal
submissions will honestly report that the backend is not configured.
People can use CSV download/upload for their own data and download a
proposal JSON for a contribution. The People section falls back to
the demo profiles bundled in `data.js` (the three labeled demo people;
real stored profiles are served only by `/api/profiles` and are never
bundled, so profile syncs cannot make `data.js` stale in CI).

## Option B: free Cloudflare Pages frontend + backend

This is the setup that makes both the website and automatic GitHub
profile storage work on free tiers.

### 1. Push the repository

Push this project to the public GitHub repository
`jburt137/progression`, branch `main`, using GitHub Desktop or the git
commands above. Include `index.html`, `data.js`, `data/`, and
`functions/`; Cloudflare deploys the Functions from the repository root.

### 2. Create the Cloudflare Pages project

1. Sign in to Cloudflare and open **Workers & Pages**.
2. Choose **Create → Pages → Connect to Git**.
3. Connect GitHub if prompted, then select **`jburt137/progression`**.
4. Use these settings:
   - **Production branch:** `main`
   - **Framework preset:** `None`
   - **Build command:** leave blank
   - **Build output directory:** `/`
5. Choose **Save and Deploy**.

Cloudflare assigns a free `*.pages.dev` address. If the project name
`progression` is available in Cloudflare, the address will be
`https://progression.pages.dev/`; otherwise Cloudflare will require a
different project name. Availability can only be confirmed during setup.
Future pushes to `main` redeploy the frontend and Functions.

### 3. Create the GitHub token

In GitHub, create a **fine-grained personal access token** restricted to
only the `jburt137/progression` repository, with these repository
permissions:

- **Contents: Read and write** — stored profile files and proposal branches.
- **Pull requests: Read and write** — item-addition pull requests.
- **Issues: Read and write** — new-progression issues and item fallbacks.

Do not grant access to other repositories. Copy the token once; never
commit it to the repo or put it in client code.

### 4. Add the token to Cloudflare and redeploy

In **Cloudflare → Workers & Pages → your Pages project → Settings →
Variables and secrets**, add these for the **Production** environment:

| Name | Value |
|---|---|
| `GITHUB_TOKEN` | **Secret.** The fine-grained token from step 3. |
| `GITHUB_OWNER` | `jburt137` (optional; this is the default) |
| `GITHUB_REPO` | `progression` (optional; this is the default) |
| `GITHUB_BRANCH` | `main` (optional; this is the default) |
| `GITHUB_PROFILES_DIR` | `data/profiles` (optional; this is the default) |

Save, then redeploy the Production deployment so the Functions receive
the secret.

### 5. Test both directions

1. Open the Cloudflare `*.pages.dev` site.
2. Confirm the **People** section shows Demo Bookwyrm, Demo Kent
   Completionist, and Demo Galaxy Reader with **Demo** tags.
3. Enter a display name/city/region, check **“Yes, store the above
   info,”** and click **Store my info**.
4. Confirm GitHub gains or updates `data/profiles/<profile-id>.json`.
5. Refresh the site. The People section should load stored profiles from
   `GET /api/profiles`, including the new person beside the demos.
6. To pretend to be a second person, repeat in a private/incognito
   window or another browser; that browser gets a different profile ID
   and creates a second file.
7. Test **Contribute → Add an item**. Confirm it returns a GitHub pull
   request link, the PR branch adds the item to the correct dimension
   JSON/manifest/`data.js`, and `main` is unchanged until you merge.
8. Test **Contribute → Add a new progression**. Confirm it returns a
   structured GitHub issue link for moderator design/review.

Sync safety: when sharing is on, the browser pulls the stored profile
for its Profile ID on startup and merges before any push. With no trusted
baseline it unions checked entries; after a baseline is recorded it does a
three-way merge, so additions from either device survive and an explicit
uncheck wins over the other device merely keeping that entry. Auto-sync
never pushes empty local progress over a non-empty stored profile. The
backend also returns `409 empty_overwrite_blocked` for that case unless the
user explicitly confirms clearing (`allowEmptyOverwrite`), and
`409 stale_profile` when a stale browser would remove entries from a newer
stored profile. Load by Profile ID adopts/merges the stored profile locally
before any later push.

When a visitor checks **“Yes, store the above info”** and clicks
**Store my info**, `POST /api/submit-profile` validates the submission
and uses the GitHub Contents API to create or update
`data/profiles/<profile-id>.json`. The profile ID is a random ID stored
in that visitor's browser, so resubmitting from the same browser updates
the same file. `GET /api/profiles` lists up to 100 JSON files in that
folder and returns only whitelisted public summary fields.

Contribution submissions follow the moderator model. **Add an item**
posts to `/api/propose-item`; the backend reads the catalog index,
manifest, and dimension file, creates a `progression-proposal/item-*`
branch, adds the item to the dimension JSON, updates the manifest count
and `data.js` on that branch, and opens a pull request against `main`
with the catalog/dimension/title/year/note/source and a moderator
checklist. If the catalog file shape cannot be edited safely, it creates
a structured GitHub issue instead. **Add a new progression** posts to
`/api/propose-progression` and creates a structured GitHub issue with
the title, category/domain suggestion, description, dimensions, starter
items, why-it-fits, and moderator checklist. Nothing is committed
directly to `main`; the maintainer merges/closes PRs and issues.

**Public-repo warning:** `jburt137/progression` is public, so every stored
profile file is public too — display name, city, state/region/country,
consent flag, checked progress keys, summary percentages, and timestamps.
That is why submission requires the explicit checkbox and button. The
endpoint rejects email, IP-address, and full-name fields. People who do
not select yes can download a CSV and upload it later; no submission is
made for them.

**Demo people:** `data/profiles/demo-bookwyrm-reader.json`,
`data/profiles/demo-kent-completionist.json`, and
`data/profiles/demo-galaxy-reader.json` are sample data for testing the
People view. Delete those three files before a real launch if you do not
want demo people shown, then run `python3 tools/build_bundle.py` and push.

This stays on free tiers: Cloudflare Pages/Functions for the frontend
and endpoints, GitHub for the stored files. No custom domain, database,
or paid plan is required.

## Custom domain later

No custom domain is required. If you buy one later, either GitHub Pages or
Cloudflare Pages can attach it without changing the project structure.
