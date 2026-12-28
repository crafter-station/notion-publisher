/**
 * Pure image measurement and dry-run framing hints.
 * X and Threads are separate channels. X Post and Twitter Post are not merged here.
 */

const MAX_EDGE = 100_000;
const MAX_DURATION_SEC = 86_400;

export type AspectOrientation = 'landscape' | 'portrait' | 'square';

export type DimensionHint = {
  channel: string;
  level: 'ready' | 'warn';
  message: string;
};

export function parseDeclaredDimensions(input: {
  width?: unknown;
  height?: unknown;
  durationSec?: unknown;
}): { width: number | null; height: number | null; durationSec: number | null } {
  const width = parseEdge(input.width);
  const height = parseEdge(input.height);
  const durationSec = parseDuration(input.durationSec);
  if ((width === null) !== (height === null)) {
    throw new Error('Width and height must both be set.');
  }
  return { width, height, durationSec };
}

function omitted(value: unknown) {
  return value === undefined || value === null || value === '';
}

function parseEdge(value: unknown) {
  if (omitted(value)) return null;
  if (
    typeof value !== 'number' ||
    !Number.isSafeInteger(value) ||
    value < 1 ||
    value > MAX_EDGE
  ) {
    throw new Error('Invalid image edge.');
  }
  return value;
}

function parseDuration(value: unknown) {
  if (omitted(value)) return null;
  if (
    typeof value !== 'number' ||
    !Number.isFinite(value) ||
    value <= 0 ||
    value > MAX_DURATION_SEC
  ) {
    throw new Error('Invalid duration.');
  }
  return value;
}

export function sniffImageDimensions(
  bytes: Uint8Array,
  mimeType?: string,
): { width: number; height: number } | null {
  if (!(bytes instanceof Uint8Array) || bytes.byteLength < 10) return null;
  const mime = mimeType?.split(';', 1)[0]?.trim().toLowerCase();
  const png = bytes[0] === 0x89 && readAscii(bytes, 1, 3) === 'PNG';
  const gif = readAscii(bytes, 0, 6) === 'GIF87a' || readAscii(bytes, 0, 6) === 'GIF89a';
  const jpeg = bytes[0] === 0xff && bytes[1] === 0xd8;
  const webp = readAscii(bytes, 0, 4) === 'RIFF' && readAscii(bytes, 8, 4) === 'WEBP';
  if (mime === 'image/png') return png ? sniffPng(bytes) : null;
  if (mime === 'image/gif') return gif ? sniffGif(bytes) : null;
  if (mime === 'image/jpeg' || mime === 'image/jpg') return jpeg ? sniffJpeg(bytes) : null;
  if (mime === 'image/webp') return webp ? sniffWebp(bytes) : null;
  if (png) return sniffPng(bytes);
  if (gif) return sniffGif(bytes);
  if (jpeg) return sniffJpeg(bytes);
  if (webp) return sniffWebp(bytes);
  return null;
}

function sniffPng(bytes: Uint8Array) {
  if (bytes.byteLength < 24 || readAscii(bytes, 12, 4) !== 'IHDR') return null;
  const width = u32be(bytes, 16);
  const height = u32be(bytes, 20);
  return positivePair(width, height);
}

function sniffGif(bytes: Uint8Array) {
  if (bytes.byteLength < 10) return null;
  return positivePair(u16le(bytes, 6), u16le(bytes, 8));
}

function sniffJpeg(bytes: Uint8Array) {
  let offset = 2;
  while (offset + 1 < bytes.byteLength) {
    if (bytes[offset] !== 0xff) return null;
    while (offset < bytes.byteLength && bytes[offset] === 0xff) offset += 1;
    if (offset >= bytes.byteLength) return null;
    const marker = bytes[offset];
    offset += 1;
    if (
      marker === 0x01 ||
      marker === 0xd8 ||
      marker === 0xd9 ||
      (marker >= 0xd0 && marker <= 0xd7)
    ) {
      continue;
    }
    if (offset + 2 > bytes.byteLength) return null;
    const length = u16be(bytes, offset);
    if (length < 2 || offset + length > bytes.byteLength) return null;
    if (marker === 0xc0 || marker === 0xc2) {
      if (length < 7) return null;
      const height = u16be(bytes, offset + 3);
      const width = u16be(bytes, offset + 5);
      return positivePair(width, height);
    }
    offset += length;
  }
  return null;
}

function sniffWebp(bytes: Uint8Array) {
  let offset = 12;
  while (offset + 8 <= bytes.byteLength) {
    const tag = readAscii(bytes, offset, 4);
    const size = u32le(bytes, offset + 4);
    const start = offset + 8;
    if (start > bytes.byteLength || size > bytes.byteLength - start) return null;
    if (tag === 'VP8X' && size >= 10) {
      const width = 1 + (bytes[start + 4] | (bytes[start + 5] << 8) | (bytes[start + 6] << 16));
      const height = 1 + (bytes[start + 7] | (bytes[start + 8] << 8) | (bytes[start + 9] << 16));
      return positivePair(width, height);
    }
    if (tag === 'VP8 ' && size >= 10 && (bytes[start] & 1) === 0) {
      if (bytes[start + 3] !== 0x9d || bytes[start + 4] !== 0x01 || bytes[start + 5] !== 0x2a) {
        return null;
      }
      return positivePair(u16le(bytes, start + 6) & 0x3fff, u16le(bytes, start + 8) & 0x3fff);
    }
    if (tag === 'VP8L' && size >= 5 && bytes[start] === 0x2f) {
      const bits = u32le(bytes, start + 1);
      return positivePair((bits & 0x3fff) + 1, ((bits >>> 14) & 0x3fff) + 1);
    }
    offset = start + size + (size & 1);
  }
  return null;
}

function positivePair(width: number, height: number) {
  if (!Number.isSafeInteger(width) || !Number.isSafeInteger(height) || width < 1 || height < 1) {
    return null;
  }
  return { width, height };
}

export function formatAspectRatio(width: number, height: number): {
  label: string;
  orientation: AspectOrientation;
} {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    throw new Error('Invalid dimensions.');
  }
  const ratio = width / height;
  const known: Array<[number, string]> = [
    [1, '1:1'],
    [16 / 9, '16:9'],
    [9 / 16, '9:16'],
    [4 / 5, '4:5'],
    [5 / 4, '5:4'],
    [4 / 3, '4:3'],
    [3 / 4, '3:4'],
    [3 / 2, '3:2'],
    [2 / 3, '2:3'],
    [1.91, '1.91:1'],
    [2, '2:1'],
    [1 / 2, '1:2'],
  ];
  const match = known.find(([target]) => Math.abs(ratio - target) / target <= 0.02);
  const label = match
    ? match[1]
    : (() => {
        const roundedWidth = Math.max(1, Math.round(width));
        const roundedHeight = Math.max(1, Math.round(height));
        const divisor = gcd(roundedWidth, roundedHeight);
        return `${roundedWidth / divisor}:${roundedHeight / divisor}`;
      })();
  const orientation: AspectOrientation =
    Math.abs(width - height) / Math.max(width, height) <= 0.01
      ? 'square'
      : width > height
        ? 'landscape'
        : 'portrait';
  return { label, orientation };
}

export function evaluateDimensionHints(meta: {
  kind: string;
  width?: number | null;
  height?: number | null;
  durationSec?: number | null;
}): DimensionHint[] {
  if (meta.kind !== 'image' && meta.kind !== 'video') return [];
  const width = positive(meta.width) ? meta.width : null;
  const height = positive(meta.height) ? meta.height : null;
  const durationSec = positive(meta.durationSec) ? meta.durationSec : null;
  if (!width || !height) {
    const hints: DimensionHint[] = [
      { channel: 'X', level: 'warn', message: 'Faltan ancho y alto.' },
      { channel: 'Threads', level: 'warn', message: 'Faltan ancho y alto.' },
    ];
    if (meta.kind === 'video') {
      hints.push(
        { channel: 'TikTok', level: 'warn', message: 'Faltan ancho y alto.' },
        { channel: 'YouTube', level: 'warn', message: 'Faltan ancho y alto.' },
      );
    }
    return hints;
  }
  const ratio = width / height;
  const hints: DimensionHint[] = [
    frameHint('X', ratio >= 0.5 && ratio <= 2 && Math.min(width, height) >= 320, '1:2 a 2:1'),
    frameHint('Threads', ratio >= 0.8 && ratio <= 1.91, '4:5 a 1.91:1'),
  ];
  if (meta.kind === 'image') {
    hints.push(
      frameHint('LinkedIn', ratio >= 0.8 && ratio <= 1.91, '4:5 a 1.91:1'),
      frameHint('Instagram', ratio >= 0.8 && ratio <= 1.91, '4:5 a 1.91:1'),
    );
    return hints;
  }
  hints.push(
    near(ratio, 9 / 16)
      ? { channel: 'TikTok', level: 'ready', message: 'Vertical 9:16.' }
      : { channel: 'TikTok', level: 'warn', message: 'Mejor en 9:16.' },
    near(ratio, 16 / 9)
      ? { channel: 'YouTube', level: 'ready', message: 'Horizontal 16:9.' }
      : { channel: 'YouTube', level: 'warn', message: 'Se espera 16:9.' },
  );
  if (!durationSec) {
    hints.push(
      { channel: 'X', level: 'warn', message: 'Falta la duración.' },
      { channel: 'TikTok', level: 'warn', message: 'Falta la duración.' },
      { channel: 'YouTube', level: 'warn', message: 'Falta la duración.' },
    );
    return hints;
  }
  hints.push(
    durationSec <= 140
      ? { channel: 'X', level: 'ready', message: 'Duración dentro de 140 s.' }
      : { channel: 'X', level: 'warn', message: 'Supera 140 s.' },
    durationSec >= 3 && durationSec <= 600
      ? { channel: 'TikTok', level: 'ready', message: 'Duración dentro de 3 a 600 s.' }
      : { channel: 'TikTok', level: 'warn', message: 'Fuera de 3 a 600 s.' },
    durationSec <= 60
      ? { channel: 'YouTube', level: 'ready', message: 'Duración apta para un Short.' }
      : { channel: 'YouTube', level: 'ready', message: 'Duración de vídeo largo.' },
  );
  return hints;
}

function frameHint(channel: string, ok: boolean, range: string): DimensionHint {
  return {
    channel,
    level: ok ? 'ready' : 'warn',
    message: ok ? `Encuadre dentro de ${range}.` : `Fuera del rango ${range}.`,
  };
}

function near(ratio: number, target: number) {
  return Math.abs(ratio - target) / target <= 0.03;
}

function positive(value: number | null | undefined): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0;
}

function gcd(left: number, right: number): number {
  let a = left;
  let b = right;
  while (b) {
    const next = a % b;
    a = b;
    b = next;
  }
  return a || 1;
}

function readAscii(bytes: Uint8Array, offset: number, length: number) {
  if (offset < 0 || length < 0 || offset + length > bytes.byteLength) return '';
  let text = '';
  for (let index = 0; index < length; index += 1) {
    text += String.fromCharCode(bytes[offset + index]);
  }
  return text;
}

function u16be(bytes: Uint8Array, offset: number) {
  return (bytes[offset] << 8) | bytes[offset + 1];
}

function u16le(bytes: Uint8Array, offset: number) {
  return bytes[offset] | (bytes[offset + 1] << 8);
}

function u32be(bytes: Uint8Array, offset: number) {
  return (
    ((bytes[offset] << 24) |
      (bytes[offset + 1] << 16) |
      (bytes[offset + 2] << 8) |
      bytes[offset + 3]) >>>
    0
  );
}

function u32le(bytes: Uint8Array, offset: number) {
  return (
    (bytes[offset] |
      (bytes[offset + 1] << 8) |
      (bytes[offset + 2] << 16) |
      (bytes[offset + 3] << 24)) >>>
    0
  );
}
