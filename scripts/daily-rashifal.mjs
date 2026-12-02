// Writes today's "आज का राशिफल" (daily horoscope for all 12 signs) as a story in the राशिफल section.
// Run every morning by the GitHub Action .github/workflows/daily-rashifal.yml (source: scripts/github/).
//
// It needs a Claude API key, saved in the client's GitHub repo as the secret ANTHROPIC_API_KEY
// (Settings → Secrets and variables → Actions). Without the key it does nothing, so the workflow can sit
// in every client's repo, switched off. A ChatGPT/Claude *chat subscription* cannot be used for this:
// automated use needs an API key from platform.claude.com, billed per use (a few rupees a month).
//
// Optional repo variable RASHIFAL_MODEL picks the model (default claude-opus-5-5; claude-haiku-5-5 is
// far cheaper and fine for this). Test locally: ANTHROPIC_API_KEY=… node scripts/daily-rashifal.mjs
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

if (!process.env.ANTHROPIC_API_KEY) {
  console.log('No ANTHROPIC_API_KEY — daily rashifal is off. Nothing to do.');
  process.exit(0);
}

const settings = JSON.parse(readFileSync('src/data/settings.json', 'utf8'));
const timeZone = settings.timezone || 'Asia/Kolkata';
const now = new Date();
const part = (opts) => new Intl.DateTimeFormat('en-GB', { timeZone, ...opts }).format(now);
const [y, m, d] = [part({ year: 'numeric' }), part({ month: '2-digit' }), part({ day: '2-digit' })];
const hindiDate = new Intl.DateTimeFormat('hi-IN', { timeZone, day: 'numeric', month: 'long', year: 'numeric' }).format(now);
const weekday = new Intl.DateTimeFormat('hi-IN', { timeZone, weekday: 'long' }).format(now);

// One story per day; running twice (or by hand) never makes a second one.
const slug = `${y}${m}${d}-rashifal`;
const dir = join('src/content/articles', slug);
if (existsSync(join(dir, 'index.md'))) {
  console.log(`Today's rashifal already exists (${slug}).`);
  process.exit(0);
}

// The section: under धर्म when the site has one, otherwise on its own.
const categories = 'src/content/categories';
if (!existsSync(join(categories, 'rashifal.json'))) {
  const parent = existsSync(join(categories, 'dharm.json')) ? ', "parent": "dharm"' : '';
  writeFileSync(join(categories, 'rashifal.json'), `{ "name": "राशिफल", "color": "#b45309", "order": 2${parent} }\n`);
  console.log('Created the राशिफल section.');
}

const SIGNS = ['मेष', 'वृषभ', 'मिथुन', 'कर्क', 'सिंह', 'कन्या', 'तुला', 'वृश्चिक', 'धनु', 'मकर', 'कुंभ', 'मीन'];

const system = `You write the daily horoscope column (आज का राशिफल) for "${settings.site_title}", a Hindi news website.
Write in simple, warm, everyday Hindi (Devanagari), the way Hindi newspapers write their rashifal.
For each of the 12 signs, in this order: ${SIGNS.join(', ')} — write a "## <sign name> (<English name>)" heading,
then 3 to 4 short sentences about the day: work or business, money, family and relationships, health.
End each sign with one line: "**शुभ रंग:** … | **शुभ अंक:** …".
Keep the tone balanced and encouraging: no frightening predictions, no specific medical, legal or investment advice.
Output only the Markdown for the 12 signs — no title, no introduction, no closing note.`;

const { default: Anthropic } = await import('@anthropic-ai/sdk');
const client = new Anthropic();
const model = process.env.RASHIFAL_MODEL || 'claude-opus-5-5';

let response;
try {
  response = await client.beta.messages.create({
    model,
    max_tokens: 16000,
    // A short writing task: low effort keeps it quick and cheap.
    output_config: { effort: 'low' },
    // If a model declines, the API retries on a suitable fallback model in the same call.
    ...(model.startsWith('claude-haiku') ? {} : { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' }),
    system,
    messages: [{ role: 'user', content: `आज ${weekday}, ${hindiDate} का राशिफल लिखें।` }],
  });
} catch (error) {
  if (error instanceof Anthropic.AuthenticationError) console.error('The ANTHROPIC_API_KEY secret is wrong or was revoked.');
  else if (error instanceof Anthropic.RateLimitError) console.error('Rate limited — the next run will try again.');
  else if (error instanceof Anthropic.APIError) console.error(`Claude API error ${error.status}: ${error.message}`);
  else console.error(error);
  process.exit(1);
}

if (response.stop_reason === 'refusal') {
  console.error('The request was declined; no rashifal today.', response.stop_details?.explanation ?? '');
  process.exit(1);
}
const body = response.content
  .filter((b) => b.type === 'text')
  .map((b) => b.text)
  .join('')
  .trim();
const missing = SIGNS.filter((s) => !body.includes(s));
if (response.stop_reason === 'max_tokens' || missing.length) {
  console.error(`Incomplete answer (${response.stop_reason}); missing: ${missing.join(', ') || 'end of text'}. Nothing saved.`);
  process.exit(1);
}

const title = `आज का राशिफल ${hindiDate}: जानिए कैसा रहेगा मेष से मीन तक सभी राशियों का दिन`;
const md = `---
title: ${JSON.stringify(title)}
excerpt: ${JSON.stringify(`${weekday}, ${hindiDate} — पढ़ें सभी 12 राशियों का दैनिक राशिफल, शुभ रंग और शुभ अंक।`)}
category: rashifal
date: ${now.toISOString()}
tags:
  - राशिफल
  - ज्योतिष
---

${body}

*यह राशिफल ज्योतिष मान्यताओं पर आधारित है। किसी भी बड़े फैसले से पहले विशेषज्ञ की सलाह लें।*
`;
mkdirSync(dir, { recursive: true });
writeFileSync(join(dir, 'index.md'), md);
console.log(`Saved ${dir}/index.md (${model}, ${response.usage.output_tokens} output tokens).`);
