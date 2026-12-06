// Story audio from Google Drive, copied onto the website at build time (runs in `npm run build`).
//
// Drive refuses to let a player on another website play its files (403 for any audio element or
// cross-site fetch, checked 2026-12-06), but a plain download from a server works. So every build
// downloads the Drive MP3 of each story into public/uploads/audio/drive-<id>.mp3, and the site's own
// player (AudioDock) plays that copy. src/lib/audio.ts uses the copy whenever it exists, and falls back
// to Drive's own player when it doesn't (file not shared as "Anyone with the link", too big, Drive down).
//
// The copies are build output only (.gitignore'd), never committed: each build fetches them again.
// The list of copied ids goes to src/data/drive-audio.json, which audio.ts imports: the pages may be
// rendered where the disk cannot be checked (Cloudflare's builds), so the page never looks for the file.
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const ARTICLES = join(ROOT, 'src/content/articles');
const OUT = join(ROOT, 'public/uploads/audio');
// Cloudflare serves files up to 25 MiB; stay under it.
const MAX = 24 * 1024 * 1024;
const LIST = join(ROOT, 'src/data/drive-audio.json');
const copied = [];

const ids = new Set();
if (existsSync(ARTICLES)) {
  for (const dir of readdirSync(ARTICLES, { withFileTypes: true })) {
    const file = join(ARTICLES, dir.name, 'index.md');
    if (!dir.isDirectory() || !existsSync(file)) continue;
    const front = readFileSync(file, 'utf8').match(/^---\n([\s\S]*?)\n---/)?.[1] ?? '';
    const link = front.match(/^audio:\s*['"]?([^'"\n]+)['"]?\s*$/m)?.[1]?.trim() ?? '';
    if (!/drive\.google\.com|docs\.google\.com|drive\.usercontent\.google\.com/.test(link)) continue;
    const id = link.match(/\/file\/d\/([\w-]{10,})/)?.[1] ?? link.match(/[?&]id=([\w-]{10,})/)?.[1];
    if (id) ids.add(id);
  }
}

if (!ids.size) {
  writeFileSync(LIST, '[]\n');
  process.exit(0);
}
mkdirSync(OUT, { recursive: true });
let ok = 0;
for (const id of ids) {
  const target = join(OUT, `drive-${id}.mp3`);
  if (existsSync(target) && statSync(target).size > 0) {
    ok++;
    copied.push(id);
    continue;
  }
  try {
    const res = await fetch(`https://drive.usercontent.google.com/download?id=${id}&export=download&confirm=t`, {
      redirect: 'follow',
      signal: AbortSignal.timeout(120_000),
    });
    const type = res.headers.get('content-type') ?? '';
    const size = Number(res.headers.get('content-length') ?? 0);
    if (!res.ok || !/^audio\/|application\/octet-stream/.test(type)) {
      console.log(`  Drive audio ${id}: not downloadable (${res.status} ${type || 'no type'}) — is it shared as "Anyone with the link"? Drive's own player will be used.`);
      continue;
    }
    if (size > MAX) {
      console.log(`  Drive audio ${id}: ${(size / 1048576).toFixed(1)} MB is over the 24 MB limit — Drive's own player will be used.`);
      continue;
    }
    const bytes = Buffer.from(await res.arrayBuffer());
    if (bytes.length > MAX) {
      console.log(`  Drive audio ${id}: over the 24 MB limit — Drive's own player will be used.`);
      continue;
    }
    writeFileSync(target, bytes);
    ok++;
    copied.push(id);
  } catch (error) {
    console.log(`  Drive audio ${id}: download failed (${error?.message ?? error}) — Drive's own player will be used.`);
  }
}
writeFileSync(LIST, JSON.stringify(copied) + '\n');
console.log(`Drive audio: ${ok} of ${ids.size} copied onto the site.`);
