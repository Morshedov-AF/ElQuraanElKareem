// Small offline PDF writer. Each page is a JPEG image drawn on a canvas, so
// Arabic text shaping and the bundled Islamic fonts render exactly as in the app.
import { Capacitor } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';

export type PdfDeliveryResult = 'downloaded' | 'shared';

/** A4 page size: pixel canvas size and PDF points. */
export const PDF_PAGE = {
  width: 1240,
  height: 1754,
  pointsWidth: 595.28,
  pointsHeight: 841.89,
} as const;

/** Loads the bundled Arabic fonts before drawing text on a canvas. */
export async function ensureIslamicFonts(): Promise<void> {
  if (typeof document === 'undefined' || !('fonts' in document)) return;
  const sample = 'أبجد هوز حطي 0123456789';
  const requests = [
    '400 40px "Amiri Quran"',
    '400 40px "Scheherazade New"',
    '400 40px "IBM Plex Sans Arabic"',
    '600 40px "IBM Plex Sans Arabic"',
  ];
  try {
    await Promise.all(requests.map((font) => document.fonts.load(font, sample)));
    await document.fonts.ready;
  } catch (err) {
    console.warn(err);
    // If font loading fails, canvas falls back to the system serif font.
  }
}

export function createPdfCanvas(): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const canvas = document.createElement('canvas');
  canvas.width = PDF_PAGE.width;
  canvas.height = PDF_PAGE.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('CANVAS_UNAVAILABLE');
  return { canvas, ctx };
}

function base64ToBytes(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function textToBytes(text: string): Uint8Array {
  const bytes = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i += 1) bytes[i] = text.charCodeAt(i) & 0xff;
  return bytes;
}

function canvasToJpeg(canvas: HTMLCanvasElement): Uint8Array {
  const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
  const comma = dataUrl.indexOf(',');
  return base64ToBytes(comma >= 0 ? dataUrl.slice(comma + 1) : dataUrl);
}

/** Builds a PDF file with one full-page JPEG image per canvas. */
export function canvasesToPdf(canvases: HTMLCanvasElement[]): Uint8Array {
  const pages = canvases.map(canvasToJpeg);
  const parts: Uint8Array[] = [];
  let length = 0;
  const push = (data: Uint8Array | string) => {
    const bytes = typeof data === 'string' ? textToBytes(data) : data;
    parts.push(bytes);
    length += bytes.length;
  };

  const pageCount = pages.length;
  const totalObjects = 2 + pageCount * 3;
  const offsets: number[] = new Array(totalObjects + 1).fill(0);

  const beginObject = (id: number, dictionary: string) => {
    offsets[id] = length;
    push(`${id} 0 obj\n`);
    push(dictionary);
  };
  const endObject = () => push('endobj\n');

  push('%PDF-1.4\n');
  push(textToBytes('%\xE2\xE3\xCF\xD3\n'));

  beginObject(1, '<< /Type /Catalog /Pages 2 0 R >>\n');
  endObject();

  const kids = Array.from({ length: pageCount }, (_, i) => `${3 + i * 3} 0 R`).join(' ');
  beginObject(2, `<< /Type /Pages /Kids [${kids}] /Count ${pageCount} >>\n`);
  endObject();

  for (let i = 0; i < pageCount; i += 1) {
    const pageId = 3 + i * 3;
    const contentId = pageId + 1;
    const imageId = pageId + 2;
    const image = pages[i];
    const content = `q ${PDF_PAGE.pointsWidth} 0 0 ${PDF_PAGE.pointsHeight} 0 0 cm /Im0 Do Q\n`;

    beginObject(
      pageId,
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PDF_PAGE.pointsWidth} ${PDF_PAGE.pointsHeight}] /Resources << /XObject << /Im0 ${imageId} 0 R >> >> /Contents ${contentId} 0 R >>\n`,
    );
    endObject();

    beginObject(
      contentId,
      `<< /Length ${content.length} >>\nstream\n${content}endstream\n`,
    );
    endObject();

    beginObject(
      imageId,
      `<< /Type /XObject /Subtype /Image /Width ${PDF_PAGE.width} /Height ${PDF_PAGE.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${image.length} >>\nstream\n`,
    );
    push(image);
    push('\nendstream\n');
    endObject();
  }

  const xrefOffset = length;
  let xref = `xref\n0 ${totalObjects + 1}\n0000000000 65535 f \n`;
  for (let id = 1; id <= totalObjects; id += 1) {
    xref += `${String(offsets[id]).padStart(10, '0')} 00000 n \n`;
  }
  push(xref);
  push(`trailer\n<< /Size ${totalObjects + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`);

  const output = new Uint8Array(length);
  let cursor = 0;
  for (const part of parts) {
    output.set(part, cursor);
    cursor += part.length;
  }
  return output;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    const slice = bytes.subarray(i, Math.min(bytes.length, i + chunk));
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

/** Saves the PDF on Android through the share sheet, or downloads it on the web. */
export async function deliverPdfFile(
  filename: string,
  bytes: Uint8Array,
  title: string,
): Promise<PdfDeliveryResult> {
  if (Capacitor.isNativePlatform()) {
    const written = await Filesystem.writeFile({
      path: filename,
      data: bytesToBase64(bytes),
      directory: Directory.Cache,
    });
    const uri =
      written.uri || (await Filesystem.getUri({ path: filename, directory: Directory.Cache })).uri;
    await Share.share({ title, dialogTitle: title, files: [uri] });
    return 'shared';
  }

  const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
  const blob = new Blob([buffer], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
  return 'downloaded';
}
