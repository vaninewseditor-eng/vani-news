# VANI NEWS AI Press Note Desk

Cloudflare Pages Function at /api/generate-news and admin page at /admin/press-note.html.

## Cloudflare Pages settings
In Cloudflare Dashboard → Workers & Pages → your Pages project → Settings → Variables and Secrets, add:
- Secret OPENAI_API_KEY: OpenAI API key.
- Secret VANI_AI_ADMIN_TOKEN: long random password (at least 32 characters).
- Variable OPENAI_MODEL: gpt-4.1-mini (or a model enabled for your API project).

GitHub Actions secrets do not automatically become Cloudflare Pages secrets. Never commit either secret or put them in browser code.

## Use
Open /admin/press-note.html, enter the admin token, upload PDF/JPG/PNG/WEBP (max 12 MB) or paste text, and click Generate. Review and choose CMS Draft. Nothing is published automatically.

## Limits
Word files are not parsed yet; copy/paste their text. Requires Cloudflare Pages deployment with Functions support. Consider Cloudflare Access/rate limiting before broad rollout. Human fact-checking is required.
