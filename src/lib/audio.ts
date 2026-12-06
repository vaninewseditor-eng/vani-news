// "खबर सुनें": where a story's audio comes from.
//
// 1. audio_file — an MP3 uploaded in the admin (saved in public/uploads/audio/). Served by the site itself,
//    so it plays in the site's own player (AudioDock): story page, story cards, the bottom bar.
// 2. audio — a link. A direct .mp3/.m4a link plays the same way. A Google Drive link cannot be played from
//    Drive by any website (Drive answers "403 Forbidden", checked 2026-12-06), so the build copies the file
//    onto the site (scripts/fetch-drive-audio.mjs → public/uploads/audio/drive-<id>.mp3) and the site's
//    player plays that copy. Only when the copy is missing does Drive's own embedded player appear.
import { asset } from './url';

// Drive files the build copied onto the site (written by scripts/fetch-drive-audio.mjs). Read as part of the
// code, not from the disk, so it also works where pages are rendered without a file system. Missing → none.
const copiedLists = import.meta.glob<string[]>('../data/drive-audio.json', { eager: true, import: 'default' });
const copied = new Set(Object.values(copiedLists).flat());

export type StoryAudio = { play?: string; drive?: { preview: string; open: string } };

function driveId(link: string): string | undefined {
  let host = '';
  try {
    host = new URL(link).hostname;
  } catch {
    return undefined;
  }
  if (!/(^|\.)google\.com$/.test(host)) return undefined;
  return link.match(/\/file\/d\/([\w-]{10,})/)?.[1] ?? link.match(/[?&]id=([\w-]{10,})/)?.[1];
}

export function audioOf(data: { audio?: string | null; audio_file?: string | null }): StoryAudio | undefined {
  const file = (data.audio_file ?? '').trim();
  if (file) return { play: asset(file) };
  const link = (data.audio ?? '').trim();
  if (!/^https?:\/\//i.test(link)) return undefined;
  const id = driveId(link);
  if (id) {
    const drive = { preview: `https://drive.google.com/file/d/${id}/preview`, open: `https://drive.google.com/file/d/${id}/view` };
    // Copied onto the site by the build: play it in the site's own player.
    if (copied.has(id)) return { play: asset(`/uploads/audio/drive-${id}.mp3`), drive };
    return { drive };
  }
  return { play: link };
}
