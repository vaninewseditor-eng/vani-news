// "खबर सुनें": where a story's audio comes from.
//
// 1. audio_file — an MP3 uploaded in the admin (saved in public/uploads/audio/). Served by the site itself,
//    so it plays in the site's own player (AudioDock): story page, story cards, the bottom bar.
// 2. audio — a link. A direct .mp3/.m4a link plays the same way. A Google Drive link cannot: Drive answers
//    any player on another website with "403 Forbidden" (checked 2026-12-06), whatever address is used.
//    Drive links are therefore shown in Drive's own embedded player only.
import { asset } from './url';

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
  if (id) return { drive: { preview: `https://drive.google.com/file/d/${id}/preview`, open: `https://drive.google.com/file/d/${id}/view` } };
  return { play: link };
}
