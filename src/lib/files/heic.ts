// HEIC and HEIF: the format iPhones take photos in. Safari shows it, Chrome and Firefox do not, so
// there it is turned into a JPEG in the browser, to look at only: the stored file stays as it was.

/**
 * ISO-BMFF brands that mean "this is HEIF/HEIC". Mirrors heic-to's own sniffing, so that we know
 * whether its ~3MB decoder is worth loading before importing it.
 */
const HEIF_BRANDS = new Set(["heic", "heix", "hevc", "hevx", "mif1", "msf1"]);

/** Detects HEIC from the first 12 bytes of a file. */
export function isHeicHeader(header: Uint8Array): boolean {
  if (header.length < 12) return false;

  const decoder = new TextDecoder("utf-8");
  if (decoder.decode(header.slice(4, 8)) !== "ftyp") return false;

  const brand = decoder.decode(header.slice(8, 12)).replace("\0", " ").trim();
  return HEIF_BRANDS.has(brand);
}

/**
 * True for a HEIC/HEIF file, read from its header rather than from its type: browsers routinely give
 * HEIC an empty one, and an email or a phone may give it a wrong one.
 */
export async function isHeicFile(file: Blob): Promise<boolean> {
  try {
    return isHeicHeader(new Uint8Array(await file.slice(0, 12).arrayBuffer()));
  } catch {
    return false;
  }
}

/** Far more than the header of a phone's photo, which is a few KB. */
const HEADER_BYTES = 256 * 1024;

/**
 * A HEIC photo's size as it is shown, read from its header: converting a 12 megapixel photo to learn
 * it would take seconds. Null when it is not there.
 */
export async function heicSize(file: Blob): Promise<{ width: number; height: number } | null> {
  if (!(await isHeicFile(file))) return null;
  const bytes = new DataView(await file.slice(0, HEADER_BYTES).arrayBuffer());
  const typeAt = (at: number) =>
    String.fromCharCode(...[0, 1, 2, 3].map((i) => bytes.getUint8(at + i)));

  // The top level boxes (size, type, content) up to `meta`, which describes the images inside.
  let start = 0;
  while (start + 8 <= bytes.byteLength && typeAt(start + 4) !== "meta") {
    const size = bytes.getUint32(start);
    if (size < 8) return null;
    start += size;
  }
  if (start + 8 > bytes.byteLength) return null;
  const end = Math.min(start + bytes.getUint32(start), bytes.byteLength);

  let largest: { width: number; height: number } | null = null;
  let turned = false;
  for (let at = start + 8; at + 4 < end; at++) {
    const type = typeAt(at);
    // One `ispe` per image: the photo, and the smaller tiles and thumbnail it comes with.
    if (type === "ispe" && at + 16 <= end) {
      const [width, height] = [bytes.getUint32(at + 8), bytes.getUint32(at + 12)];
      if (!largest || width * height > largest.width * largest.height) largest = { width, height };
    }
    // Quarter turns: a phone held upright stores the photo on its side.
    if (type === "irot") turned = (bytes.getUint8(at + 4) & 1) === 1;
  }
  if (!largest || !largest.width || !largest.height) return null;
  return turned ? { width: largest.height, height: largest.width } : largest;
}

/** A JPEG of a HEIC photo; any other file comes back as it is. Throws when it cannot be read. */
export async function heicAsJpeg(file: Blob): Promise<Blob> {
  if (!(await isHeicFile(file))) return file;
  const { heicTo } = await import("heic-to/next");
  return heicTo({ blob: file, type: "image/jpeg", quality: 0.9 });
}

type Conversion = { promise: Promise<string | null>; src: string | null };

// Kept by link, so that a thumbnail and the full screen viewer convert a photo once between them.
const conversions = new Map<string, Conversion>();
const MAX_KEPT = 40;

/**
 * For an image link the browser failed to show: a local link to a JPEG of it when it is a HEIC, or
 * null when it is something else.
 */
export function convertHeicLink(url: string): Promise<string | null> {
  const kept = conversions.get(url);
  if (kept) return kept.promise;

  const conversion: Conversion = { promise: Promise.resolve(null), src: null };
  conversion.promise = (async () => {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const file = await response.blob();
    const jpeg = await heicAsJpeg(file);
    if (jpeg === file) return null;
    conversion.src = URL.createObjectURL(jpeg);
    return conversion.src;
  })();
  // A failure is not kept, so the next look tries again.
  conversion.promise.catch(() => conversions.delete(url));

  if (conversions.size >= MAX_KEPT) {
    const [oldestUrl, oldest] = conversions.entries().next().value!;
    conversions.delete(oldestUrl);
    if (oldest.src) URL.revokeObjectURL(oldest.src);
  }
  conversions.set(url, conversion);
  return conversion.promise;
}

/** The JPEG already made for this link, if any: it can be shown at once. */
export const convertedHeicLink = (url: string): string | null => conversions.get(url)?.src ?? null;
