#!/usr/bin/env python3
"""Validate Progression data files. No dependencies beyond the standard library.

Checks: ontology domains are well-formed; catalogs reference known domains;
index/manifest references resolve; dimension files match their manifest;
entry ids are unique and slug-shaped; required fields present and sane;
no personal-progress fields sneak into shared data.
Exit code 0 = valid, 1 = problems (printed, one per line).
"""
import json, re, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SLUG = re.compile(r'^[a-z0-9][a-z0-9-]*$')
FORMATS = {'single-issue', 'graphic-novel', 'collected-edition', 'story-arc', 'series'}
FORBIDDEN = {'status', 'watched', 'read', 'rating', 'date_finished', 'date_started', 'my_rating'}
problems = []
catalog_keys = set()
catalog_ids = set()
key_aliases = []  # (catalog, from_dim, [to_dims]) legacy progress-key aliases

def load(p):
    try:
        return json.loads(p.read_text(encoding='utf-8'))
    except Exception as e:
        problems.append(f'{p.relative_to(ROOT)}: invalid JSON ({e})')
        return None

index = load(ROOT / 'data' / 'index.json')
domain_ids = set()
if index:
    domains = index.get('domains')
    if not isinstance(domains, list) or not domains:
        problems.append('index: domains must be a non-empty list (see docs/ontology.md)')
        domains = []
    for d in domains:
        did = d.get('id', '') if isinstance(d, dict) else ''
        if not SLUG.match(str(did)):
            problems.append(f'index: domain id not a slug: {did!r}')
        if did in domain_ids:
            problems.append(f'index: duplicate domain {did}')
        domain_ids.add(did)
        if not str(d.get('name', '')).strip():
            problems.append(f'index: domain {did!r} missing name')
        if not str(d.get('description', '')).strip():
            problems.append(f'index: domain {did!r} missing description')
    seen_universes = set()
    for u in index.get('universes', []):
        if u.get('id') in seen_universes:
            problems.append(f"index: duplicate catalog id {u.get('id')!r}")
        seen_universes.add(u.get('id'))
        man_path = ROOT / u.get('manifest', '')
        if not man_path.exists():
            problems.append(f"index: manifest missing: {u.get('manifest')}")
            continue
        man = load(man_path)
        if not man:
            continue
        if man.get('id') != u.get('id'):
            problems.append(f"{man_path.relative_to(ROOT)}: id {man.get('id')!r} != index id {u.get('id')!r}")
        catalog_ids.add(man.get('id'))
        man_domains = man.get('domains')
        if not isinstance(man_domains, list) or not man_domains:
            problems.append(f"{man['id']}: domains must be a non-empty list of domain ids")
        else:
            if len(set(man_domains)) != len(man_domains):
                problems.append(f"{man['id']}: duplicate domain in domains list")
            for did in man_domains:
                if did not in domain_ids:
                    problems.append(f"{man['id']}: unknown domain {did!r} (not in data/index.json domains)")
        version = man.get('version', 1)
        if not isinstance(version, int) or version < 1:
            problems.append(f"{man['id']}: version must be a positive int")
            version = 1
        versions = man.get('versions')
        if versions is not None:
            if not isinstance(versions, list) or not versions:
                problems.append(f"{man['id']}: versions must be a non-empty list")
            else:
                vnums = [v.get('version') for v in versions if isinstance(v, dict)]
                if len(vnums) != len(set(vnums)) or any(not isinstance(v, int) or v < 1 for v in vnums):
                    problems.append(f"{man['id']}: version numbers must be unique positive ints")
                if version not in vnums:
                    problems.append(f"{man['id']}: current version {version} not in versions list")
                for v in versions:
                    if isinstance(v, dict) and not str(v.get('label', '')).strip():
                        problems.append(f"{man['id']}: version {v.get('version')} missing label")
        for alias in man.get('keyAliases', []) or []:
            if isinstance(alias, dict) and alias.get('from') and isinstance(alias.get('to'), list):
                key_aliases.append((man['id'], alias['from'], alias['to']))
            else:
                problems.append(f"{man['id']}: keyAliases entries need from + to list")
        seen_dims = set()
        for dim in man.get('dimensions', []):
            did = dim.get('id', '')
            if not SLUG.match(did):
                problems.append(f"{man['id']}: dimension id not a slug: {did!r}")
            if did in seen_dims:
                problems.append(f"{man['id']}: duplicate dimension {did}")
            seen_dims.add(did)
            fpath = man_path.parent / dim.get('file', '')
            if not fpath.exists():
                problems.append(f"{man['id']}/{did}: file missing: {dim.get('file')}")
                continue
            doc = load(fpath)
            if not doc:
                continue
            if doc.get('dimension') != did:
                problems.append(f"{fpath.relative_to(ROOT)}: dimension field != {did!r}")
            entries = doc.get('entries')
            if not isinstance(entries, list):
                problems.append(f"{fpath.relative_to(ROOT)}: entries must be a list")
                continue
            if dim.get('count') != len(entries):
                problems.append(f"{man['id']}/{did}: manifest count {dim.get('count')} != {len(entries)} entries (run tools/build_bundle.py)")
            ids, orders = set(), set()
            for e in entries:
                where = f"{man['id']}/{did}/{e.get('id', '?')}"
                if not SLUG.match(str(e.get('id', ''))):
                    problems.append(f'{where}: id missing or not a slug')
                if e.get('id') in ids:
                    problems.append(f'{where}: duplicate id')
                ids.add(e.get('id'))
                catalog_keys.add(where)
                if not str(e.get('title', '')).strip():
                    problems.append(f'{where}: title missing')
                y = e.get('year')
                if y is not None and not (isinstance(y, int) and 1000 <= y <= 2100):
                    problems.append(f'{where}: year must be an int 1000-2100 or null, got {y!r}')
                if not str(e.get('type', '')).strip():
                    problems.append(f'{where}: type missing')
                if not isinstance(e.get('order'), int):
                    problems.append(f'{where}: order must be an int')
                elif e['order'] in orders:
                    problems.append(f'{where}: duplicate order {e["order"]}')
                orders.add(e.get('order'))
                if 'format' in e and e['format'] not in FORMATS:
                    problems.append(f"{where}: format {e['format']!r} not one of {sorted(FORMATS)}")
                bad = FORBIDDEN & {k.lower().replace(' ', '_') for k in e}
                if bad:
                    problems.append(f'{where}: personal-progress fields not allowed in shared data: {sorted(bad)}')


# Legacy progress keys (e.g. marvel/movies-tv/<id> before the Movies /
# TV-Streaming split) stay valid in stored profiles; the client migrates
# them to the new dimension on load.
for cat, from_dim, to_dims in key_aliases:
    for k in list(catalog_keys):
        parts = k.split('/')
        if len(parts) == 3 and parts[0] == cat and parts[1] in to_dims:
            catalog_keys.add(f'{cat}/{from_dim}/{parts[2]}')

# Consented public profiles (including clearly labeled demos) live as one
# JSON file per person under data/profiles/. Validate their public schema.
# Stored (non-demo) profiles are runtime user data committed by the backend:
# catalogs get renamed, split, or removed after a profile syncs (e.g. a
# summary still naming the pre-split combined catalog), so legacy/unknown
# catalog references in a stored profile must not fail validation for the
# whole repo or force deleting that person's profile. The client ignores or
# migrates references it no longer knows. Demo profiles are curated repo
# content, so they stay strict: every reference must be a known catalog.
# Schema, privacy, and summary-number checks apply to every profile.
profiles_dir = ROOT / 'data' / 'profiles'
if profiles_dir.exists():
    seen_profile_ids = set()
    for profile_path in sorted(profiles_dir.glob('*.json')):
        rec = load(profile_path)
        where = str(profile_path.relative_to(ROOT))
        if not isinstance(rec, dict):
            problems.append(f'{where}: profile must be a JSON object')
            continue
        pid = rec.get('profileId')
        if not isinstance(pid, str) or not re.match(r'^[A-Za-z0-9_-]{16,80}$', pid):
            problems.append(f'{where}: profileId missing or invalid')
        elif pid in seen_profile_ids:
            problems.append(f'{where}: duplicate profileId {pid!r}')
        else:
            seen_profile_ids.add(pid)
            if profile_path.stem != pid:
                problems.append(f'{where}: filename must match profileId {pid!r}')
        if rec.get('schemaVersion') != 1:
            problems.append(f'{where}: schemaVersion must be 1')
        if rec.get('consent') is not True:
            problems.append(f'{where}: consent must be true')
        if 'demo' in rec and not isinstance(rec.get('demo'), bool):
            problems.append(f'{where}: demo must be true or false')
        profile = rec.get('profile')
        if not isinstance(profile, dict):
            problems.append(f'{where}: profile must be an object')
        else:
            for field, limit in (('name', 40), ('city', 60), ('region', 60)):
                value = profile.get(field, '')
                if not isinstance(value, str) or len(value) > limit:
                    problems.append(f'{where}: profile.{field} must be text up to {limit} characters')
            forbidden_profile = {'email', 'ip', 'ipaddress', 'fullname', 'full_name'} & {
                str(k).lower().replace(' ', '') for k in profile}
            if forbidden_profile:
                problems.append(f'{where}: forbidden profile fields {sorted(forbidden_profile)}')
        is_demo = rec.get('demo') is True
        progress = rec.get('progress')
        if not isinstance(progress, list):
            problems.append(f'{where}: progress must be a list of catalog keys')
        else:
            text_keys = [k for k in progress if isinstance(k, str)]
            if len(text_keys) != len(set(text_keys)):
                problems.append(f'{where}: progress contains duplicate keys')
            for progress_key in progress:
                if not isinstance(progress_key, str) or not progress_key:
                    problems.append(f'{where}: progress keys must be non-empty text')
                elif is_demo and progress_key not in catalog_keys:
                    problems.append(f'{where}: unknown progress key {progress_key!r}')
                # Stored profiles may keep keys for renamed/removed
                # catalogs; tolerated above, migrated/ignored by client.
        summary = rec.get('summary')
        if not isinstance(summary, list):
            problems.append(f'{where}: summary must be a list')
        else:
            for item in summary:
                universe = item.get('universe') if isinstance(item, dict) else None
                if not isinstance(universe, str) or not universe.strip() or len(universe) > 100:
                    problems.append(f'{where}: summary universe must be a catalog id')
                    continue
                if is_demo and universe not in catalog_ids:
                    problems.append(f'{where}: summary universe must be a known catalog')
                    continue
                # Stored profiles may summarize a legacy/unknown catalog
                # (renamed, split, or removed since sync); allow it and
                # still validate the numbers below.
                done, total, pct = item.get('done'), item.get('total'), item.get('pct')
                if (not isinstance(done, int) or not isinstance(total, int) or
                        done < 0 or total < 0 or done > total or
                        not isinstance(pct, (int, float)) or not 0 <= pct <= 100):
                    problems.append(f"{where}: invalid summary numbers for {item.get('universe')!r}")
        for field in ('submittedAt', 'updatedAt'):
            if not isinstance(rec.get(field), str) or not rec.get(field):
                problems.append(f'{where}: {field} must be a timestamp string')

# Also validate the copy-me template (data/_template/) so contributors start
# from a known-good example. It is deliberately NOT in data/index.json, so it
# never appears on the site; this pass only checks its internal consistency.
tpl_path = ROOT / 'data' / '_template' / 'universe.json'
if tpl_path.exists():
    man = load(tpl_path)
    if man:
        tpl_domains = man.get('domains')
        if not isinstance(tpl_domains, list) or not tpl_domains:
            problems.append('_template: domains must be a non-empty list of domain ids')
        else:
            for did in tpl_domains:
                if domain_ids and did not in domain_ids:
                    problems.append(f'_template: unknown domain {did!r}')
        for dim in man.get('dimensions', []):
            did = dim.get('id', '')
            if not SLUG.match(did):
                problems.append(f"_template: dimension id not a slug: {did!r}")
            fpath = tpl_path.parent / dim.get('file', '')
            if not fpath.exists():
                problems.append(f"_template/{did}: file missing: {dim.get('file')}")
                continue
            doc = load(fpath)
            if not doc:
                continue
            if doc.get('dimension') != did:
                problems.append(f"{fpath.relative_to(ROOT)}: dimension field != {did!r}")
            entries = doc.get('entries')
            if not isinstance(entries, list):
                problems.append(f"{fpath.relative_to(ROOT)}: entries must be a list")
                continue
            if dim.get('count') != len(entries):
                problems.append(f"_template/{did}: manifest count {dim.get('count')} != {len(entries)} entries")
            ids, orders = set(), set()
            for e in entries:
                where = f"_template/{did}/{e.get('id', '?')}"
                if not SLUG.match(str(e.get('id', ''))):
                    problems.append(f'{where}: id missing or not a slug')
                if e.get('id') in ids:
                    problems.append(f'{where}: duplicate id')
                ids.add(e.get('id'))
                if not str(e.get('title', '')).strip():
                    problems.append(f'{where}: title missing')
                y = e.get('year')
                if y is not None and not (isinstance(y, int) and 1000 <= y <= 2100):
                    problems.append(f'{where}: year must be an int 1000-2100 or null, got {y!r}')
                if not str(e.get('type', '')).strip():
                    problems.append(f'{where}: type missing')
                if not isinstance(e.get('order'), int):
                    problems.append(f'{where}: order must be an int')
                elif e['order'] in orders:
                    problems.append(f'{where}: duplicate order {e["order"]}')
                orders.add(e.get('order'))

if problems:
    print(f'INVALID: {len(problems)} problem(s)')
    for p in problems:
        print(' -', p)
    sys.exit(1)
print('OK: all data files valid')
