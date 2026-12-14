import { ArtworkItem } from '../types/autolayout';
import { extractColorsFromImage } from './color';

const STORAGE_CUSTOM_ARTWORKS_KEY = 'autolayout_custom_artworks_v1';

/** LocalStorage is roughly 5MB; keep the pool small enough to stay reliable. */
export const MAX_CUSTOM_ARTWORKS = 12;

const MAX_IMAGE_DIMENSION = 1400;
const JPEG_QUALITY = 0.82;
const KEEP_ORIGINAL_BELOW_BYTES = 900 * 1024;

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () =>
      typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('read failed'));
    reader.onerror = () => reject(reader.error ?? new Error('read failed'));
    reader.readAsDataURL(file);
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('decode failed'));
    img.src = src;
  });
}

/** Downscale + re-encode so a dozen photos still fit in localStorage. */
async function optimizeImage(file: File): Promise<string> {
  const raw = await readFileAsDataUrl(file);
  const img = await loadImage(raw);
  const w = img.naturalWidth || img.width;
  const h = img.naturalHeight || img.height;
  const scale = Math.min(1, MAX_IMAGE_DIMENSION / Math.max(w, h));

  if (scale === 1 && file.size <= KEEP_ORIGINAL_BELOW_BYTES) return raw;

  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(w * scale));
  canvas.height = Math.max(1, Math.round(h * scale));
  const ctx = canvas.getContext('2d');
  if (!ctx) return raw;

  // JPEG has no alpha channel — flatten transparency onto white.
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', JPEG_QUALITY);
}

export function loadCustomArtworks(): ArtworkItem[] {
  try {
    const raw = localStorage.getItem(STORAGE_CUSTOM_ARTWORKS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is ArtworkItem =>
          Boolean(item) && typeof item.id === 'string' && typeof item.dataUrl === 'string'
      )
      .map((item) => ({
        ...item,
        source: 'custom' as const,
        palette: Array.isArray(item.palette) && item.palette.length > 0 ? item.palette : ['#2A3038', '#6B7660', '#B88458', '#9F3420', '#D8D4C9'],
      }));
  } catch {
    return [];
  }
}

/** Returns false when localStorage rejects the write (quota exceeded). */
export function persistCustomArtworks(artworks: ArtworkItem[]): boolean {
  try {
    localStorage.setItem(STORAGE_CUSTOM_ARTWORKS_KEY, JSON.stringify(artworks));
    return true;
  } catch {
    return false;
  }
}

export async function createArtworkFromFile(file: File): Promise<ArtworkItem> {
  const dataUrl = await optimizeImage(file);
  const palette = await extractColorsFromImage(dataUrl);
  const name = file.name.replace(/\.[^.]+$/, '').slice(0, 40) || 'Untitled';
  return {
    id: `custom-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
    name,
    category: 'My Images',
    dataUrl,
    palette,
    source: 'custom',
  };
}
