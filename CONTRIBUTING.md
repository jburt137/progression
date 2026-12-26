# Contributing to Progression

Submit an item or a new progression from **Get Help & Contribute** on the site, or open a pull request here.

- **Item:** pick catalog + dimension, add title, optional year/note/source. This opens a pull request for review.
- **Progression:** title, category, description, dimensions, starter items, and why it has a definable 100%. This opens an issue for review.

Nothing goes live automatically. The maintainer reviews everything.

## Rules

- Facts only: titles, years, order. No copied descriptions, artwork, or personal data.
- A dimension is a medium (books, movies, TV, games, comics). Era/format are fields, not dimensions.
- Accuracy over completeness. Unsure of a year? Leave it blank.
- By contributing you agree to the [CLA](CLA.md).

## Pull requests

Edit the JSON in `data/`, then run:

```
python3 tools/build_bundle.py
python3 tools/validate.py
```
