import { MediaKind } from '@elevage/contracts';

export interface Sniffed { kind: MediaKind; contentType: string; ext: string }

const startsWith = (b: Buffer, sig: number[], at = 0) => sig.every((v, i) => b[at + i] === v);
const OFFICE = new Map([['docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'], ['xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'], ['pptx', 'application/vnd.openxmlformats-officedocument.presentationml.presentation']]);

/**
 * Reconnaît le vrai type d'un fichier à son contenu, jamais d'après ce que déclare l'envoyeur.
 * Seuls images, PDF, documents bureautiques, texte et vidéos sont acceptés : pas de HTML, de SVG ni d'exécutable.
 */
export function sniff(buf: Buffer, originalName: string): Sniffed | null {
  if (buf.length < 12) return null;
  const ext = (originalName.split('.').pop() ?? '').toLowerCase();
  if (startsWith(buf, [0xff, 0xd8, 0xff])) return { kind: MediaKind.Image, contentType: 'image/jpeg', ext: 'jpg' };
  if (startsWith(buf, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return { kind: MediaKind.Image, contentType: 'image/png', ext: 'png' };
  if (buf.toString('latin1', 0, 4) === 'GIF8') return { kind: MediaKind.Image, contentType: 'image/gif', ext: 'gif' };
  if (buf.toString('latin1', 0, 4) === 'RIFF' && buf.toString('latin1', 8, 12) === 'WEBP') return { kind: MediaKind.Image, contentType: 'image/webp', ext: 'webp' };
  if (buf.toString('latin1', 4, 8) === 'ftyp') {
    const brand = buf.toString('latin1', 8, 12);
    if (/^(heic|heix|mif1|msf1)/.test(brand)) return { kind: MediaKind.Image, contentType: 'image/heic', ext: 'heic' };
    return brand === 'qt  ' ? { kind: MediaKind.Video, contentType: 'video/quicktime', ext: 'mov' } : { kind: MediaKind.Video, contentType: 'video/mp4', ext: 'mp4' };
  }
  if (startsWith(buf, [0x1a, 0x45, 0xdf, 0xa3])) return { kind: MediaKind.Video, contentType: 'video/webm', ext: 'webm' };
  if (buf.toString('latin1', 0, 5) === '%PDF-') return { kind: MediaKind.Document, contentType: 'application/pdf', ext: 'pdf' };
  if (startsWith(buf, [0x50, 0x4b, 0x03, 0x04]) && OFFICE.has(ext)) return { kind: MediaKind.Document, contentType: OFFICE.get(ext)!, ext };
  if ((ext === 'txt' || ext === 'csv') && !buf.subarray(0, 4096).includes(0)) return { kind: MediaKind.Document, contentType: ext === 'csv' ? 'text/csv' : 'text/plain', ext };
  return null;
}
