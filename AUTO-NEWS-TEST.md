# VANI NEWS Auto News Engine — TEST branch

Manual-only GitHub Actions workflow to turn configured RSS/Atom entries into unpublished CMS drafts.

## Required GitHub settings

Repository → Settings → Secrets and variables → Actions:

- Secret `OPENAI_API_KEY`: OpenAI API key (never commit it).
- Variable `OPENAI_MODEL`: a model name enabled for your API project.
- Variable `RSS_FEED_URLS`: newline-separated RSS/Atom feed URLs.

## Run safely

Actions → **VANI News Auto Draft (TEST)** → Run workflow.

At most five entries are processed per run. Processed item IDs are stored in `src/data/auto-news-seen.json`. New article folders are created with `draft: true`. Nothing is published, and the production branch is untouched.

## Before scheduling or merging

Verify each feed is authentic and permitted for automated retrieval. RSS summaries may be incomplete. Inspect every draft in Sveltia CMS and verify facts against the original source. Keep this workflow manual until an editor approves enabling a schedule.

This is a test scaffold, not a verified production newswire. Human fact-checking is required before publication.
