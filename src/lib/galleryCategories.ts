import { GalleryCategory } from '../types';

export const DEFAULT_GALLERY_CATEGORIES: GalleryCategory[] = [
  { id: 'tea', label: 'Artisan Teas' },
  { id: 'food', label: 'Momo & Cuisine' },
  { id: 'ambience', label: 'Tea House Ambience' },
  { id: 'lake_view', label: 'Phewa Lake Views' },
];

export const BUILT_IN_GALLERY_CATEGORY_IDS = new Set(
  DEFAULT_GALLERY_CATEGORIES.map((c) => c.id)
);

const VALID_CATEGORY_ID_REGEX = /^[a-zA-Z0-9_-]{1,50}$/;

export function slugifyGalleryCategoryId(label: string): string {
  return label
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 50);
}

export function sanitizeGalleryCategories(raw: unknown): GalleryCategory[] {
  if (!Array.isArray(raw)) {
    return DEFAULT_GALLERY_CATEGORIES;
  }

  const seen = new Set<string>();
  const cleaned: GalleryCategory[] = [];

  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const rawId = typeof (item as { id?: unknown }).id === 'string'
      ? (item as { id: string }).id.trim()
      : '';
    const rawLabel = typeof (item as { label?: unknown }).label === 'string'
      ? (item as { label: string }).label.trim().slice(0, 60)
      : '';
    if (!rawLabel) continue;
    const id = VALID_CATEGORY_ID_REGEX.test(rawId) ? rawId : slugifyGalleryCategoryId(rawLabel);
    if (!id || id === 'all' || !VALID_CATEGORY_ID_REGEX.test(id) || seen.has(id)) continue;
    seen.add(id);
    cleaned.push({ id, label: rawLabel });
    if (cleaned.length >= 30) break;
  }

  return cleaned;
}

export function getGalleryCategories(settings?: {
  galleryCategories?: GalleryCategory[];
}): GalleryCategory[] {
  if (Array.isArray(settings?.galleryCategories) && settings.galleryCategories.length > 0) {
    return sanitizeGalleryCategories(settings.galleryCategories);
  }
  return DEFAULT_GALLERY_CATEGORIES;
}

export function getGalleryCategoryLabel(
  categoryId: string | undefined,
  categories: GalleryCategory[]
): string {
  if (!categoryId) return 'Gallery';
  const match = categories.find((c) => c.id === categoryId);
  if (match) return match.label;
  return categoryId
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}
