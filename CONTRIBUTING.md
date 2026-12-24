# Contributing

Thanks for helping map a topic. Progression is an ontology —
Progression → domain → topic/catalog → dimension → item — explained in
[docs/ontology.md](docs/ontology.md). Everything here is data files and pull
requests — no build tools, no accounts on the site itself.

By contributing you agree to the [Contributor License Agreement](CLA.md),
which lets the maintainer relicense and commercialize contributions.

## Propose from the website

The site's **Contribute** section has two simple forms:

- **Add an item:** choose a saga/catalog and dimension, then enter a title
  and optional year, note, and source.
- **Add a new progression:** enter a title, category/domain suggestion,
  description, dimensions, optional starter items, and why it has a
  definable 100%.

On the Cloudflare deployment, **Add an item** creates a GitHub pull
request against `main` that adds the item to the correct dimension JSON,
updates the manifest count and `data.js` on a proposal branch, and
includes the note/source plus a moderator checklist. If that file cannot
be edited safely, the backend creates a structured GitHub issue instead.
**Add a new progression** creates a structured GitHub issue because a new
catalog needs moderator design. Nothing is committed directly to `main`;
the maintainer merges or closes the PR/issue. Without the backend, the
form honestly says it is not configured and offers a downloadable
proposal JSON so the contribution is not lost.

## The one design rule

A **dimension is a medium**: books, movies, TV, video games, comic books,
short stories. Format, era, and canon are fields within a dimension, not new
dimensions. Graphic novels, for example, live in comic books with
`"format": "graphic-novel"` so a collection and its issues don't double-count.

## Data rules

- **Facts only:** title, year, type, order, short factual notes. No posters,
  covers, logos, screenshots, or other artwork. No plot summaries copied from
  wikis — a one-line factual note ("Connected to: Loki") is fine.
- **No personal data:** never commit anyone's watched/read status, ratings,
  dates, or notes about themselves. The validator rejects those fields.
- **Accuracy over exhaustiveness:** a short correct list beats a long
  speculative one. If you're unsure of a year, use `null`.

## Add a title

1. Open the dimension file, e.g. `data/star-wars/books.json`.
2. Append an entry:
   ```json
   {"id": "heir-to-the-empire", "title": "Heir to the Empire — Timothy Zahn",
    "year": 1991, "type": "book", "order": 21}
   ```
   `id` is a unique lowercase slug; `order` is display order within the
   dimension; `notes` and (for comics) `format` are optional.
3. Run `python3 tools/build_bundle.py` then `python3 tools/validate.py`.
4. Open a pull request. CI runs the validator automatically.

## Add a whole new dimension

Say Marvel prose novels should exist (the empty `books` dimension is waiting),
or you want "audio dramas" for Star Wars:

1. Create `data/<universe>/<dimension-id>.json`:
   ```json
   {"dimension": "audio-dramas", "name": "Audio Dramas",
    "description": "What belongs here, in one sentence.",
    "entries": [ /* entries as above */ ]}
   ```
2. Add it to that universe's `universe.json` manifest `dimensions` list:
   `{"id": "audio-dramas", "name": "Audio Dramas", "file": "audio-dramas.json", "count": 0}`
3. Run `python3 tools/build_bundle.py` (refreshes counts + the site bundle)
   and `python3 tools/validate.py`. No code changes — the site picks the new
   dimension up from the manifest.
4. Open a pull request describing the dimension and your sources.

Icons are optional and per dimension *type*, never per title: a new
dimension automatically gets a plain generic marker. If you want a proper
one, add a tiny hand-drawn inline SVG (16×16, black + the green accent)
to the `ICONS` map in `index.html`, keyed by dimension id — one line,
no image files.

## Add a catalog (topic)

Anything with a definable "all of it" works — a franchise, an author's
whole shelf, the Bible (already in `data/bible/` as the worked example:
Old Testament and New Testament dimensions, standard Protestant canon as
the starter set). There is a copy-me template so you don't start from a
blank page:

1. Copy the template folder and rename it:
   `cp -r data/_template data/<your-universe-id>`
   (lowercase slug, e.g. `data/discworld`). The template itself is never
   listed on the site — only universes registered in `data/index.json`
   appear — but CI validates it, so you start from a known-good example.
2. Edit `data/<your-universe-id>/universe.json`: set `id` (same slug as
   the folder), `name`, a plain `description` of what counts toward
   100%, and `domains` — the domain id(s) from `data/index.json` it
   belongs to (`saga-progress`, `scripture-progress`, `topic-progress`,
   `place-progress`). Exactly one category per catalog (Bible and LDS Scripture are Scripture, not Saga). List each dimension there.
3. Replace the placeholder entries in `books.json` with real titles, and
   add more dimension files as needed (copy `books.json`, rename it,
   change its `dimension`/`name`, and add it to the manifest). Delete
   dimensions you don't need. Facts only — see Data rules above.
4. Register the universe in `data/index.json`:
   `{"id": "<your-universe-id>", "manifest": "data/<your-universe-id>/universe.json"}`
5. Run `python3 tools/build_bundle.py` (refreshes counts + the site
   bundle) and `python3 tools/validate.py`. Fix anything it flags.
6. Open a pull request describing the catalog, its domain, what counts
   as complete, and your sources. A maintainer reviews and merges —
   that's the whole moderation model.

## Add a domain

Domains are the named front doors under Progression. Saga is
the currently shown category; Scripture, Topic, and
Place remain declared as future categories but are not shown as
cards yet. Future progress categories may be added through
contribution. They are few and broad on purpose. To propose one: add it to `domains` in `data/index.json`
(`id`, `name` in the `SomethingProgress` pattern, one-sentence
`description`) together with at least one real catalog that belongs to
it, and make the case in the PR for why existing domains don't cover it.
See docs/ontology.md.

Canon variants are normal contributions, not arguments to settle first:
the Bible seed uses the Protestant canon, and Catholic deuterocanon,
Orthodox canons, LDS standard works, etc. can arrive as additional
dimensions or a `canon` field on entries, reviewed in the PR like
anything else.

## Canon arguments

Legends vs. canon, extended vs. theatrical, which order — note it in the
entry's `notes` or the dimension `description` rather than forking dimensions.
Maintainers may ask for a source link in the PR description for contested
entries.

## Data sourcing rule

Facts are free; copied text is not. Titles, years, counts, and ordering may
be gathered from any source. Descriptions, summaries, and notes must be
written in your own words — do not copy prose from Fandom, Wikipedia, or
other CC BY-SA sites, because share-alike terms would attach to that data
and conflict with this project's license (see LICENSE). Record each
catalog's sources in its pull request. If CC-licensed text is ever imported
deliberately, keep it in clearly marked files with attribution, segregated
from the owned catalog compilation, and flag it for the maintainer first.
