/**
 * Loads the ~3MB HEIC decoder, only when a photo needs it. In a file of its own so that tests can
 * replace it: with "heic-to/next" itself mocked, Vitest still reads the whole decoder, for seconds.
 */
export async function decodeHeicToJpeg(file: Blob): Promise<Blob> {
  const { heicTo } = await import("heic-to/next");
  return heicTo({ blob: file, type: "image/jpeg", quality: 0.9 });
}
