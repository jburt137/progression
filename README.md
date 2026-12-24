# Progression (working name for now)

> **In work:** Facebook and Google login, and private data storage for people's checklists/preferences (see SETUP-AUTH.md and TODOS.md). Apple login is deferred. Machine Learning features (recommendation algorithms: bandit, neural, etc.) are still in prototyping.

Track your progress, share it with friends. Progression is a free,
open-source, fan-made completion tracker built as a small ontology:
**Progression → domain → topic/catalog → dimension → item**. Pick a
domain (currently Saga for long story worlds; future progress
categories may be added), pick a
catalog inside it, check off what you've watched/read/played across its
**dimensions** — books, movies, TV, video games, comic books, short
stories — and see your percentage per dimension, per catalog, and per
domain. See [docs/ontology.md](docs/ontology.md).

**Unofficial fan project.** Not affiliated with or endorsed by Marvel, Disney,
Lucasfilm, the Tolkien Estate, or any other rights holder. The data is titles
and facts only — no posters, covers, logos, or other artwork.

## How it works (and why it costs ~zero to run)

- **Data lives as files in this repo.** Domains are declared in
  `data/index.json`; each topic/catalog is a folder under `data/` whose
  `universe.json` manifest names its domain(s) and lists its dimensions;
  each dimension is one JSON file. The site discovers domains, catalogs,
  and dimensions from the data, not from code — adding any of them is
  adding files (see CONTRIBUTING.md). A catalog can sit in more than one
  domain (each catalog has exactly one category) without
  double-counting anyone's progress.
- **The website is a static viewer** (`index.html` + generated `data.js`)
  with optional Cloudflare Pages Function backend endpoints:
  `functions/api/submit-profile.js` writes consented profiles to GitHub,
  `functions/api/profiles.js` reads them for the People section, and
  `functions/api/propose-item.js` creates item-addition pull requests and
  `functions/api/propose-progression.js` creates new-progression issues. No
  database or build step. Host the site free on GitHub Pages or
  Cloudflare Pages; only Cloudflare Pages can run the backend.
- **Progress stays in your browser** (localStorage), with an export/import
  code and CSV download/upload to move it between devices. There are no
  accounts or tracking. The only logging path is the explicit profile
  submission described next.
- **Optional profile, consent choice + badges.** A display name, city, and
  state/region/country — like the location shown next to a runner on
  speedrun.com — plus a **“Yes, store the above info”** checkbox. The note
  under it says: “This data will be logged and shared as part of this open
  source application. If you do not select yes, you can download your data
  as a CSV and upload it later.” Checking the box enables **Store my
  info**; clicking it posts the profile, consent, checked progress, and
  summary to `/api/submit-profile`. On Cloudflare Pages with the GitHub
  secret configured (see DEPLOY.md), that Function commits one JSON file
  per profile to `data/profiles/<profile-id>.json` in the public
  `jburt137/progression` repository, updating the same file on resubmit.
  **Stored profile files are public** because the repository is public.
  On GitHub Pages, from `file://`, or before the secret is configured,
  the site says the backend is not configured and nothing was stored.
  Leaving the box unchecked makes no submission; CSV download/upload
  carries the profile, consent choice, profile ID, and checked entries to
  another browser. The **People** section shows public summaries without
  ranking: display name, city/region, overall and per-catalog percentages,
  and earned badges. On Cloudflare it loads stored profiles from
  `/api/profiles`; in preview, from `file://`, or on GitHub Pages it falls
  back to the demo profiles bundled in `data.js` (stored profiles are
  runtime data served by `/api/profiles`, never bundled, so a profile
  sync cannot make the bundle stale). Three clearly tagged demo people
  — Demo Bookwyrm, Demo Kent Completionist, and Demo Galaxy Reader — are
  included under `data/profiles/` for testing; delete those files before
  a real launch if unwanted. The summary card and export code include the profile
  and consent choice. Badges are participation titles computed
  from your progress: per-catalog milestones (25/50/75/100%),
  per-dimension completion, and a few just-for-fun ones. Gentle by design:
  no ranks, no leaderboard, compared against nobody. There is no
  email/IP/full-name field anywhere.
- **The community maintains the data** through pull requests, issues, and
  the site's Contribute forms. “Add an item” creates a GitHub pull request
  adding the item on a proposal branch; “Add a new progression” creates a
  structured GitHub issue for moderator design. Nothing is committed
  directly to `main`. Without the backend, contributors can download the
  proposal JSON instead. CI validates data contributions
  (`tools/validate.py`).

Why JSON instead of CSV: entries nest cleanly (manifest → dimensions →
entries), optional fields like `format`/`notes` don't force empty columns, and
both the validator and the site parse it with zero dependencies. The one
downside — harder to eyeball in a spreadsheet — is outweighed by validation.

`data.js` is generated from the JSON by `tools/build_bundle.py` because
browsers block `fetch()` of local files from `file://` pages; the bundle lets
the site work by double-clicking `index.html`, offline, and on GitHub Pages.
Run the script after editing data; CI checks the bundle is fresh.

## Design

Simple and maintainable, styled like a comic checklist: halftone-dot
background, bordered cards with hard offset shadows, uppercase display
headings (Oswald if you have it, system fallbacks otherwise — no web
fonts, no CDNs, works offline from `file://`), red-filled active tabs,
and pill tags. A Light/Dark toggle sits in the header; the first visit
follows your system setting and a manual choice is remembered in this
browser only. No hero section, no marketing copy. The only decoration
is one small icon per dimension type (film strip, TV, book spines,
speech bubble, pixel controller, stacked pages) in headings and badge
tags — never per title, so adding data never means adding artwork. A
new dimension type without an icon just gets a plain generic marker.

## Dimensions vs. formats (the one design rule)

A **dimension is a medium**: books, movies, TV, video games, comic books,
short stories. Format, era, and canon are *fields/filters within* a dimension,
not new dimensions. Example: graphic novels are **not** a separate dimension —
they're entries in comic books with `"format": "graphic-novel"` (other values:
`single-issue`, `collected-edition`, `story-arc`, `series`). That way a
collected edition and its constituent issues don't double-count toward 100%.

## Seed data

Starter sets, accurate rather than exhaustive, meant to grow by
contribution. All four seed catalogs live in **Saga**; the Bible
is classified under Scripture; each catalog has exactly one category.
Scripture, Topic, and Place are not currently shown
as domain cards. Instead, the site shows one placeholder: “Future
progress categories may be added, see CONTRIBUTING.md to contribute
ideas and new options.”

- **Marvel** — Movies & TV (97: MCU + Fox X-Men, release order), Video Games
  (167), Comic Books (299 mapped arcs), plus empty Books and Short Stories
  dimensions demonstrating the add-a-dimension path.
- **Star Wars** — Movies (12), TV (19), Books (20), Comic Books (9),
  Video Games (18), Short Stories (8).
- **Lord of the Rings** — Movies (10), TV (1), Books (23), Short Stories (5),
  Video Games (13), Comic Books (1).
- **The Bible** — Old Testament (39), New Testament (27), standard
  Protestant canon as the starter set. Proof the pattern isn't only for
  fiction franchises: anything with a definable "all of it" can be a
  universe. Canon variants (Catholic deuterocanon, Orthodox, LDS standard
  works, …) are welcome as extra dimensions or a canon field, via PR.

Adding a catalog of your own is copy-and-edit: `data/_template/` is a
blank catalog with placeholder entries, and CONTRIBUTING.md walks through
it step by step, including choosing its domain. The template never
appears on the site.

## Run it locally

Open `index.html` in a browser. That's it. (Optionally:
`python3 -m http.server` and visit localhost.)

## Publish it free

See [DEPLOY.md](DEPLOY.md) for exact first-push commands and settings for
both GitHub Pages and Cloudflare Pages. No custom domain or build step is
required.

## Roadmap

Design direction is written up in
[docs/challenges-and-opt-in.md](docs/challenges-and-opt-in.md): borrow the
shape of speedrun.com challenges (defined categories, participation
titles, location shown) without making it commercialized or competitive.
That doc also covers the opt-in data-sharing model (public summaries only;
IP/full name/email never public; sharing with companies only under an
explicit, revocable, per-company opt-in statement, possibly for a stated
benefit) and the public-repo/private-repo split (catalog public;
personal/moderation data private).

- **Worldwide view:** the People section is a summarized public view of
  who's completed how much, where, built from consented profile files
  under `data/profiles/` on GitHub. Accounts/sign-in are still not built;
  the no-account/CSV mode stays fully functional regardless.
- **Challenges (later):** time-boxed, themed goals with participation
  badges for everyone who takes part; optional sponsor-funded benefit
  under the opt-in model above. See the design doc.
- Filters by format/era/canon within a dimension.
- More catalogs, dimensions, and eventually domains, contributed by fans
  (see CONTRIBUTING.md and docs/ontology.md).
- Edit-voting for data changes, MusicBrainz-style, if contribution volume
  ever outgrows maintainer review.

## License

Business Source License 1.1 (see LICENSE): free for personal, educational,
and other non-commercial use and self-hosting; commercial use needs a
separate license from Jared B. Kunz. Each version converts to Apache 2.0 on
its Change Date (2030-12-24 for this version). Versions released under MIT
before 2026-12-24 remain MIT. The catalog compilation is part of the
Licensed Work; titles and trademarks belong to their owners. Contributions
are under the [CLA](CLA.md).
