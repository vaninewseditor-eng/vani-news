// "हमारी टीम से जुड़ें" (Join our team): reporters and stringers apply through a form the channel owns.
// A static site cannot store uploads (photo, Aadhaar, certificates), so the form lives in the owner's
// Google Forms: answers go to their Google account and uploaded files to their own Google Drive.
// Settings → "टीम से जुड़ें" holds the link; nothing shows on the site until a link is filled in.
import { settings } from './content';

export type JoinTeam = { url: string; embed: string; title: string; text: string };

export function joinTeam(): JoinTeam | undefined {
  const j = (settings as { join_team?: { show?: boolean; form_url?: string; title?: string; text?: string } }).join_team;
  const link = j?.form_url?.trim() ?? '';
  if (!j?.show || !/^https?:\/\//i.test(link)) return undefined;
  // A full Google Forms address can be shown inside the page; a forms.gle short link only redirects,
  // so it gets the button alone.
  let embed = '';
  try {
    const u = new URL(link);
    if (u.hostname === 'docs.google.com' && u.pathname.includes('/forms/')) {
      u.pathname = u.pathname.replace(/\/(edit|viewform|formResponse)?\/?$/, '/viewform');
      u.searchParams.set('embedded', 'true');
      embed = u.toString();
    }
  } catch {
    /* not a valid address: button only */
  }
  return { url: link, embed, title: j.title?.trim() ?? '', text: j.text?.trim() ?? '' };
}
