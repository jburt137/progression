# The Progression ontology

Progression answers one question: **how much of a topic have you
completed?** Everything in the project hangs off a five-level hierarchy:

```
Progression            the platform / ontology
└── domain             a named front door (Saga, Topic, …)
    └── topic/catalog  one definable "all of it" (Marvel, the Bible, …)
        └── dimension  a medium or part (Movies & TV, Old Testament, …)
            └── item   one checkable entry (a film, a book, a park, …)
```

## Levels

### 1. Progression

The top level. One tracker, one completion engine, one set of badges,
one contributor pattern. Progression itself is not a catalog; it is the
thing catalogs live inside.

### 2. Domain

A **domain** is a named subcategory of Progression — a front door for a
kind of topic. Domains are views, not separate sites: same data, same
progress, same badges, filtered and framed differently. Current domains
(declared in `data/index.json`):

| Domain | For | Seed catalogs |
|---|---|---|
| **Saga** | Long story worlds: franchises, series, scripture read as one big saga | Marvel, Star Wars, Lord of the Rings, the Bible |
| **Scripture** | Complete works and canons: scripture, an author's whole shelf, a defined body of work | the Bible |
| **Topic** | Subjects and study catalogs | — none yet |
| **Place** | Places to visit: parks, landmarks, states | — none yet |

Scripture, Topic, and Place remain declared in the
underlying ontology, but they are not currently shown as domain cards.
The site shows All of Progression and Saga, followed by one
placeholder: "Future progress categories may be added, see
CONTRIBUTING.md to contribute ideas and new options." Future categories
can be proposed by pull request; we do not invent placeholder catalogs
to fill a domain.

A catalog may belong to **more than one domain**. The Bible is in both
Saga (it is one of the biggest sagas there is) and Scripture
(it is a canon with variants). Progress is stored per catalog, never per
domain, so multi-domain membership cannot double-count a person's
entries; domain percentages are computed views over member catalogs.

### 3. Topic / catalog

One definable whole with an agreed denominator: Marvel, Star Wars, Lord
of the Rings, the Bible. In the repo these are still the folders under
`data/` with a `universe.json` manifest (the word "universe" is the
original name for this level and the ids are kept stable so saved
progress never breaks). A catalog declares its domain(s) in the
manifest's `domains` list.

The hard, valuable work at this level is defining what 100% means: what
counts, what doesn't, and which canon/era/format variants are in or out.
That definition is community-maintained and moderated by pull request.

### 4. Dimension

A medium or a major part of the catalog: Movies & TV, Books, Comic
Books, Video Games, Short Stories — or Old Testament / New Testament
for the Bible. The standing rule: **a dimension is a medium** (or an
equally major partition). Format, era, and canon are fields/filters
within a dimension, not new dimensions — graphic novels live in comic
books with `"format": "graphic-novel"` so a collection and its issues
don't double-count.

### 5. Item

One checkable entry: a title, a year (or `null`), a type, a display
order, optional factual notes. Facts only — no artwork, no copied
summaries, and never anyone's personal progress.

## List versioning

Each catalog manifest carries `version` (current, default 1) and may
carry `versions[]`: dated revisions with a label and notes. Users pick a
version per catalog in List Controls (`prefs.listVersions`); the default
is the current version. A version may declare `mergeDimensions` to
recombine current dimensions into an older layout (Marvel v1 recombines
Movies + TV / Streaming; v2 keeps them separate). Entries always keep
their canonical dimension in progress keys, so progress carries across
versions. When a dimension is split or renamed, declare `keyAliases`
(`from` old dimension, `to` new dimensions) in the manifest: the client
migrates saved progress/meta keys on load, and stored public profiles
with legacy keys stay valid.

## Adding things

- **An item:** append it to the dimension file. See CONTRIBUTING.md.
- **A dimension:** add a JSON file to the catalog folder and list it in
  the manifest. No code changes; the site discovers it from data.
- **A catalog/topic:** copy `data/_template/`, set its `domains`, fill
  in dimensions, register it in `data/index.json`. Pick the domain whose
  front door a stranger would walk through to find it; add a second
  category only; scripture catalogs go under Scripture.
- **A domain:** add an entry to `domains` in `data/index.json` (id,
  name, one-sentence description) **together with at least one real
  catalog that belongs to it**, or make the case in the PR for why the
  empty front door should exist first. Domain names follow the
  `SomethingProgress` pattern and should describe a kind of topic, not a
  single franchise. A new domain is an ontology change, so expect
  maintainer discussion — domains are few and broad on purpose.

## Moderation

Same model at every level: contributions arrive as pull requests,
`tools/validate.py` checks structure (including that every catalog
references known domains), and a maintainer merges. Nothing goes live
unreviewed, and the catalog data stays public while personal progress
stays in each person's browser (see
[challenges-and-opt-in.md](challenges-and-opt-in.md) for the later,
opt-in public layer).
