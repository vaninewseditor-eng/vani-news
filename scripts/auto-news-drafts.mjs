import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';

const feeds = (process.env.RSS_FEED_URLS || '').split(/\r?\n|,/).map(s => s.trim()).filter(Boolean);
const apiKey = process.env.OPENAI_API_KEY;
const model = process.env.OPENAI_MODEL;
if (!apiKey || !model || feeds.length === 0) throw new Error('Set OPENAI_API_KEY, OPENAI_MODEL and RSS_FEED_URLS.');
const statePath = 'src/data/auto-news-seen.json';
let seen = {};
try { seen = JSON.parse(await readFile(statePath, 'utf8')); } catch {}
const decode = s => (s || '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
const tag = (xml, name) => { const m = xml.match(new RegExp('<' + name + '(?:\\s[^>]*)?>([\\s\\S]*?)</' + name + '\\s*>', 'i')); return m ? decode(m[1]) : ''; };
const pad = n => String(n).padStart(2, '0');
const stamp = d => d.getFullYear() + pad(d.getMonth()+1) + pad(d.getDate()) + '-' + pad(d.getHours()) + pad(d.getMinutes());

let created = 0;
for (const feedUrl of feeds) {
  const response = await fetch(feedUrl, { headers: { 'user-agent': 'VANI-News-AutoDraft/0.1' }, signal: AbortSignal.timeout(20000) });
  if (!response.ok) throw new Error('Feed returned ' + response.status + ': ' + feedUrl);
  const xml = await response.text();
  const entries = [...xml.matchAll(/<(item|entry)\b[\s\S]*?<\/\1>/gi)].slice(0, 8).map(m => m[0]);
  for (const entry of entries) {
    const title = tag(entry, 'title');
    const link = tag(entry, 'link') || (entry.match(/<link[^>]+href=["']([^"']+)/i)?.[1] || '');
    const summary = tag(entry, 'description') || tag(entry, 'summary') || tag(entry, 'content');
    const guid = tag(entry, 'guid') || tag(entry, 'id') || link;
    if (!title || !link || !summary || seen[guid]) continue;
    const prompt = 'आप VANI NEWS के सावधान हिंदी न्यूज़ डेस्क हैं। केवल नीचे दिए स्रोत शीर्षक और सारांश से खबर का ड्राफ्ट बनाएं। कोई अपुष्ट तथ्य, उद्धरण, संख्या, तारीख या नाम न जोड़ें। पर्याप्त जानकारी न हो तो skip=true करें। स्रोत लिंक body के अंत में दें। सरल हिंदी, 180-300 शब्द, गैर-क्लिकबेट शीर्षक। category केवल इन IDs में से चुनें: pithoragarh, uttarakhand, rajya, desh, rajniti, crime, khel, karobar, manoranjan, tech, videsh. JSON में title, excerpt, category, tags (array), body, skip (boolean) दें.\n\nSOURCE TITLE: ' + title + '\nSOURCE URL: ' + link + '\nSOURCE SUMMARY: ' + summary.slice(0, 5000);
    const ai = await fetch('https://api.openai.com/v1/responses', { method: 'POST', headers: { authorization: 'Bearer ' + apiKey, 'content-type': 'application/json' }, body: JSON.stringify({ model, input: prompt, text: { format: { type: 'json_object' } } }), signal: AbortSignal.timeout(60000) });
    if (!ai.ok) throw new Error('OpenAI API returned ' + ai.status + ': ' + (await ai.text()).slice(0, 500));
    const data = await ai.json();
    const output = data.output?.flatMap(x => x.content || []).find(x => x.type === 'output_text')?.text;
    if (!output) throw new Error('OpenAI response contained no output_text.');
    const draft = JSON.parse(output);
    seen[guid] = new Date().toISOString();
    if (draft.skip || !draft.title || !draft.body) continue;
    const allowed = new Set(['pithoragarh','uttarakhand','rajya','desh','rajniti','crime','khel','karobar','manoranjan','tech','videsh']);
    const category = allowed.has(draft.category) ? draft.category : 'uttarakhand';
    const date = new Date();
    const slug = stamp(date) + '-auto-' + (created + 1);
    const dir = join('src/content/articles', slug);
    await mkdir(dir, { recursive: true });
    const yaml = s => "'" + String(s ?? '').replace(/'/g, "''").replace(/\r?\n/g, ' ') + "'";
    const tags = Array.isArray(draft.tags) ? draft.tags.slice(0, 6) : [];
    const frontmatter = ['---', 'title: ' + yaml(draft.title), 'excerpt: ' + yaml(draft.excerpt || ''), 'category: ' + category, 'author: kapil-bhatt', 'date: ' + date.toISOString(), 'cover: null', 'draft: true', 'featured: false', 'breaking: false', 'tags:', ...tags.map(t => '  - ' + yaml(t)), '---', ''].join('\n');
    const body = String(draft.body).trim() + '\n\nस्रोत: ' + link + '\n\nसंपादकीय नोट: यह AI द्वारा तैयार अप्रकाशित ड्राफ्ट है। प्रकाशन से पहले तथ्यों और स्रोत की स्वतंत्र पुष्टि करें।\n';
    await writeFile(join(dir, 'index.md'), frontmatter + body, 'utf8');
    created++;
    if (created >= 5) break;
  }
  if (created >= 5) break;
}
await writeFile(statePath, JSON.stringify(seen, null, 2) + '\n', 'utf8');
console.log('Created ' + created + ' draft(s). No story was published.');
