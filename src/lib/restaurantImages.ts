import heroLakeside from '../assets/images/hero_lakeside_teahouse_1796626125405.jpg';
import aboutTeaGarden from '../assets/images/about_tea_garden_hero_1796626127092.jpg';
import interiorBrewing from '../assets/images/restaurant_interior_brewing_1796626125248.jpg';
import himalayanMomo from '../assets/images/himalayan_momo_dining_1796626126564.jpg';
import lakesideBalcony from '../assets/images/lakeside_balcony_dining_1796626127031.jpg';
import teaCraftsmanship from '../assets/images/chef_tea_craftsmanship_1796626127522.jpg';

import {
  isSafeLocalAssetPath,
  isValidHttpsUrl,
  sanitizeImageUrl,
} from './urlSafety';

export const RESTAURANT_IMAGES = {
  heroLakeside,
  aboutTeaGarden,
  interiorBrewing,
  himalayanMomo,
  lakesideBalcony,
  teaCraftsmanship,
} as const;

export function cleanRawImageInput(raw?: string): string {
  if (!raw || typeof raw !== 'string') return '';
  let text = raw.trim();
  if (!text) return '';

  // Extract from Markdown image syntax: ![alt](url)
  const mdMatch = text.match(/!\[[^\]]*\]\(([^)\s]+)\)/);
  if (mdMatch?.[1]) {
    text = mdMatch[1].trim();
  }

  // Extract from HTML <img src="...">
  const htmlMatch = text.match(/<img[^>]+src=["']([^"']+)["']/i);
  if (htmlMatch?.[1]) {
    text = htmlMatch[1].trim();
  }

  // Strip wrapping quotes or angle brackets
  text = text.replace(/^["'<]+|["'>]+$/g, '').trim();
  if (!text) return '';

  // Explicitly block dangerous schemes (javascript:, data:, blob:, vbscript:, file:)
  if (/^(javascript|data|vbscript|file|blob):/i.test(text)) {
    return '';
  }

  // Allow safe Vite/public local asset paths only (reject directory traversal or protocol-relative paths)
  if (text.startsWith('/')) {
    if (text.startsWith('//')) {
      const upgraded = `https:${text}`;
      return isValidHttpsUrl(upgraded) ? upgraded : '';
    }
    return isSafeLocalAssetPath(text) ? text : '';
  }

  // Upgrade http:// links to https:// safely
  if (/^http:\/\//i.test(text)) {
    text = `https://${text.slice(7)}`;
  }

  // Prepend https:// if user pasted a domain path without protocol
  if (!/^https:\/\//i.test(text)) {
    if (/^[a-z0-9.-]+\.[a-z]{2,}(\/|$|\?)/i.test(text)) {
      text = `https://${text}`;
    }
  }

  return text;
}

/**
 * Converts common share/viewer links (Google Drive, Dropbox, Google Images, Bing Images,
 * Imgur page URLs, Pexels photo pages, GitHub blobs, Wikimedia File pages, YouTube, Giphy, etc.)
 * into direct renderable HTTPS image URLs while blocking dangerous schemes and internal hosts.
 */
export function normalizeImageUrl(raw?: string, depth = 0): string {
  const cleaned = cleanRawImageInput(raw);
  if (!cleaned) return '';

  if (isSafeLocalAssetPath(cleaned)) {
    return cleaned;
  }

  if (depth > 3) {
    return isValidHttpsUrl(cleaned) ? cleaned : '';
  }

  let parsed: URL;
  try {
    parsed = new URL(cleaned);
  } catch {
    return '';
  }

  if (parsed.protocol !== 'https:') {
    return '';
  }

  const host = parsed.hostname.toLowerCase();
  const path = parsed.pathname;

  if (!isValidHttpsUrl(cleaned)) {
    return '';
  }

  // 1. Google Images search result (google.*/imgres?imgurl=...) or redirect (google.*/url?url=...)
  if (host.includes('google.') && path.includes('/imgres')) {
    const imgUrl = parsed.searchParams.get('imgurl');
    if (imgUrl) return normalizeImageUrl(imgUrl, depth + 1);
  }
  if (host.includes('google.') && path === '/url') {
    const target = parsed.searchParams.get('url') || parsed.searchParams.get('q');
    if (target) return normalizeImageUrl(target, depth + 1);
  }

  // 2. Bing Images search (bing.com/images/search?...&mediaurl=...)
  if (host.includes('bing.com') && parsed.searchParams.get('mediaurl')) {
    const mediaUrl = parsed.searchParams.get('mediaurl');
    if (mediaUrl) return normalizeImageUrl(mediaUrl, depth + 1);
  }

  // 3. DuckDuckGo image proxy
  if (host.includes('duckduckgo.com') && parsed.searchParams.get('u')) {
    const u = parsed.searchParams.get('u');
    if (u) return normalizeImageUrl(u, depth + 1);
  }

  // 4. Google Drive share / view / download links -> reliable thumbnail/direct image endpoint
  if (host === 'drive.google.com' || host === 'drive.usercontent.google.com') {
    const fileMatch = path.match(/\/file\/d\/([a-zA-Z0-9_-]+)/);
    const dMatch = path.match(/\/d\/([a-zA-Z0-9_-]+)/);
    const idParam = parsed.searchParams.get('id');
    const driveId = fileMatch?.[1] || dMatch?.[1] || idParam;
    if (driveId) {
      return `https://drive.google.com/thumbnail?id=${driveId}&sz=w1600`;
    }
  }

  // 5. Dropbox share links -> raw=1
  if (host.includes('dropbox.com')) {
    parsed.searchParams.delete('dl');
    parsed.searchParams.set('raw', '1');
    return parsed.toString();
  }

  // 6. OneDrive share redirect -> download
  if (host === 'onedrive.live.com' && path.startsWith('/redir')) {
    parsed.pathname = '/download';
    return parsed.toString();
  }

  // 7. Imgur page & gallery links -> direct i.imgur.com image
  if (host === 'imgur.com' || host === 'www.imgur.com' || host === 'm.imgur.com') {
    const singleMatch = path.match(/^\/([a-zA-Z0-9]{5,12})\/?$/);
    if (singleMatch?.[1]) {
      return `https://i.imgur.com/${singleMatch[1]}.jpg`;
    }
    const galleryMatch = path.match(/^\/(?:gallery|t\/[^/]+)\/(?:[^/]+-)?([a-zA-Z0-9]{5,12})\/?$/);
    if (galleryMatch?.[1]) {
      return `https://i.imgur.com/${galleryMatch[1]}.jpg`;
    }
  }

  // 8. Pexels photo page -> direct images.pexels.com CDN link
  if (host.includes('pexels.com') && path.includes('/photo/')) {
    const pexelsIdMatch = path.match(/-(\d+)\/?$/);
    if (pexelsIdMatch?.[1]) {
      const pid = pexelsIdMatch[1];
      return `https://images.pexels.com/photos/${pid}/pexels-photo-${pid}.jpeg?auto=compress&cs=tinysrgb&w=1200`;
    }
  }

  // 9. Wikimedia / Wikipedia File pages -> Special:FilePath
  if (
    (host.includes('wikimedia.org') || host.includes('wikipedia.org')) &&
    path.includes('/wiki/File:')
  ) {
    const fileName = path.split('/wiki/File:')[1];
    if (fileName) {
      return `https://commons.wikimedia.org/wiki/Special:FilePath/${fileName}`;
    }
  }

  // 10. GitHub blob file link -> raw.githubusercontent.com
  if (host === 'github.com') {
    const blobMatch = path.match(/^\/([^/]+)\/([^/]+)\/blob\/(.+)$/);
    if (blobMatch) {
      return `https://raw.githubusercontent.com/${blobMatch[1]}/${blobMatch[2]}/${blobMatch[3]}`;
    }
  }

  // 11. Giphy page link -> media.giphy.com
  if (host.includes('giphy.com') && path.includes('/gifs/')) {
    const giphyMatch = path.match(/-([a-zA-Z0-9]+)\/?$/);
    if (giphyMatch?.[1]) {
      return `https://media.giphy.com/media/${giphyMatch[1]}/giphy.gif`;
    }
  }

  // 12. YouTube video / shorts link -> high-quality thumbnail
  if (host.includes('youtube.com') || host === 'youtu.be') {
    let vid = '';
    if (host === 'youtu.be') {
      vid = path.replace(/^\//, '').split('/')[0] || '';
    } else if (path.startsWith('/shorts/')) {
      vid = path.replace('/shorts/', '').split('/')[0] || '';
    } else {
      vid = parsed.searchParams.get('v') || '';
    }
    if (vid) {
      return `https://img.youtube.com/vi/${vid}/hqdefault.jpg`;
    }
  }

  return parsed.toString();
}

export function resolveRestaurantImage(url: string | undefined, fallback: string): string {
  const normalized = normalizeImageUrl(url);
  return sanitizeImageUrl(normalized, fallback) || fallback;
}

export function getProxiedImageUrl(url: string): string {
  if (!isValidHttpsUrl(url)) return '';
  if (url.includes('wsrv.nl/') || url.includes('images.weserv.nl/')) return url;
  return `https://wsrv.nl/?url=${encodeURIComponent(url)}&output=webp`;
}

export function isWebpageShareLink(url: string): boolean {
  if (!isValidHttpsUrl(url)) return false;
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.toLowerCase();
    const path = parsed.pathname.toLowerCase();

    if (/\.(jpg|jpeg|png|webp|gif|avif|svg|bmp|ico)(\?|$)/i.test(path)) {
      return false;
    }

    return (
      host === 'ibb.co' ||
      host === 'postimg.cc' ||
      host === 'prnt.sc' ||
      host === 'flic.kr' ||
      host === 'pin.it' ||
      (host.includes('unsplash.com') && !host.startsWith('images.')) ||
      (host.includes('flickr.com') && path.includes('/photos/')) ||
      (host.includes('pinterest.') && path.includes('/pin/')) ||
      (host.includes('imgur.com') && !host.startsWith('i.imgur.com') && path.startsWith('/a/')) ||
      host.includes('tenor.com') ||
      host.includes('1drv.ms')
    );
  } catch {
    return false;
  }
}

export async function extractDirectImageFromPage(pageUrl: string): Promise<string | null> {
  if (!isValidHttpsUrl(pageUrl)) return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6000);
  try {
    const res = await fetch(
      `https://api.microlink.io/?url=${encodeURIComponent(pageUrl)}`,
      { signal: controller.signal }
    );
    if (!res.ok) return null;
    const json = await res.json();
    const extracted = json?.data?.image?.url || json?.data?.logo?.url;
    if (typeof extracted === 'string' && extracted.trim()) {
      const normalized = normalizeImageUrl(extracted.trim());
      return isValidHttpsUrl(normalized) ? normalized : null;
    }
    return null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
