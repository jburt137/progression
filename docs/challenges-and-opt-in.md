# Challenges, opt-in sharing, and the public/private split (design doc)

**Status: consent UI + GitHub-file backend built; deployment secret
required.** As of v10 this project has no accounts or database. The
profile form has a **“Yes, store the above info”** checkbox with the
disclosure: “This data will be logged and shared as part of this open
source application. If you do not select yes, you can download your data
as a CSV and upload it later.” Checking it enables **Store my info**;
clicking that posts to the Cloudflare Pages Function at
`/api/submit-profile`, which commits one JSON file per consented profile
to `data/profiles/<profile-id>.json` in the public
`jburt137/progression` GitHub repository. That only works after the
maintainer configures the server-side `GITHUB_TOKEN` secret on Cloudflare
Pages (see DEPLOY.md); GitHub Pages alone cannot run the Function, and
the client says nothing was stored when the backend is unavailable.
CSV download/upload is the working no-consent path for moving profile +
progress between browsers. The guiding stance: borrow the *shape* of
speedrun.com challenges without making this commercialized or
cutthroat.

## What we're borrowing from speedrun.com

Speedrun.com challenges are time-limited leaderboards with a defined
category, written rules, sometimes a sponsor-funded prize pool, a
participation title for everyone who takes part (e.g. "Gunslinger"), and
each runner's location shown next to their name. The mapping to this
project:

| speedrun.com | Progression |
|---|---|
| Game + category | Domain + catalog + its moderated dimension definitions (what counts toward 100%) |
| Category rules | The data files in this repo, reviewed via pull requests |
| Run time | Completion percentage |
| Participation title | Badges (already in v2, computed locally) |
| Runner location | Optional display name + city, private by default (v2 profile) |
| Prize pool | Optional sponsor-funded benefit for opt-in participants — never required, never pay-to-win |

What we are **not** borrowing: ranking people against each other as the
point of the site, cash competition, or pressure to share personal data.
Badges and percentages are about your own progress. If a leaderboard ever
exists, it's a summarized, opt-in view (see below), not a ladder.

## How a challenge could work later

1. **Time-boxed and themed.** E.g. "Finish any 10 short stories in
   October" or "Marvel Movies & TV month." A challenge names a domain or catalog
   (or dimension), a goal, and a window.
2. **Rules = the catalog.** What counts is exactly the entries in the
   public data files at challenge start. Category disputes are data
   pull requests, moderated the same way as everything else.
3. **Everyone who participates earns the badge.** Participation titles,
   not first-place trophies. Maybe a special badge at 100% of the
   challenge goal; never a rank ordering as the reward.
4. **Optional sponsor benefit.** A company could fund a perk (discount,
   free month, swag) for participants. The sponsor gets aggregate,
   opt-in numbers — never a raw dump of user data (see opt-in model).
   Challenges must work fine with no sponsor at all.
5. **No verification burden.** This is honor-system fan fun. Nobody
   audits whether you really read the book. That keeps moderation about
   the *catalog*, not about policing people.

## Opt-in data-sharing model

Three tiers, and the defaults matter:

- **Private by default (today).** Progress, display name, city,
  state/region/country, and the consent choice live only in the user's
  browser. Nothing is sent anywhere because there is nowhere to send it.
  The export code and CSV contain the profile, consent choice, and
  checked entries.
- **Logged/shared profile (built, opt-in).** Only users who select
  “Yes, store the above info” and click **Store my info** have the above
  profile info logged and shared as part of the open-source application,
  as a public JSON file in the GitHub repository, under the disclosure
  shown beside the checkbox. The endpoint rejects email, IP-address, and
  full-name fields. Users who do not select yes use CSV
  download/upload instead, and no submission is made for them.
- **Public summary (possible later, opt-in).** If accounts ever exist,
  the only public view is summarized completion: display name (a
  nickname), city-level location if the user chose to show it,
  per-catalog percentages, badges. Never shown publicly, to anyone:
  IP address, full name, email address, or entry-by-entry history.
- **Sharing with companies (possible later, explicit opt-in only).**
  A separate, plain-language statement the user must affirmatively
  accept, per company or per challenge, stating exactly what would be
  shared (e.g. display name, city, completion summary), with whom, and
  for what benefit. Requirements if this is ever built:
  - Opt-in is never bundled into sign-up or pre-checked.
  - Each company/challenge is a separate choice; declining costs
    nothing and blocks nothing.
  - Consent is revocable, and revoking stops future sharing.
  - The benefit (if any) is stated up front; "share your data, get
    nothing" is not an offer this project makes.
  - Private-tier data (IP, full name, email) is never part of any
    sharing statement, even with consent — the site simply doesn't
    trade in it.

## Public repo vs. private repo

- **Public repo:** the catalog data, the site code, the validator, the
  contribution docs. This is what makes the project open source and
  self-maintaining — anyone can propose a title or a whole new
  dimension by pull request, CI validates the format, and the
  maintainer (or trusted contributors with merge rights) moderates.
- **Private repo (if needed later):** anything that shouldn't be
  public — moderation notes, unvetted data still being checked,
  maintainer's own progress/profile exports, and operational material.
  Consented profile submissions are the deliberate exception: they are
  stored as files in the public repo, which is exactly what the checkbox
  disclosure says. Anything not consented for public storage must not be
  put there.
- The catalog itself stays public. A private catalog would cut off
  contributors and put all maintenance back on one person — the exact
  thing this design avoids.

## Non-goals

- No ads, no selling data, no dark patterns around consent.
- No competitive ranking as the core loop.
- No copyrighted artwork, posters, or logos — titles and facts only.
- No accounts until there's a feature that genuinely needs them
  (synced progress, public summary page, challenges), and even then
  the no-account local mode stays fully functional.
