/** Reads print artwork in the browser and shrinks it to something a web page can load. */
const MAX_SIDE = 3072, MAX_OUT = 3_000_000;
export const ARTWORK_TYPES = ".tif,.tiff,.png,.jpg,.jpeg,.webp";

async function readTiff(buf: ArrayBuffer): Promise<ImageData> {
  const UTIF = await import("utif2");
  let pages: any[];
  try { pages = UTIF.decode(buf).filter((p: any) => p.t256 && p.t257); } catch { pages = []; }
  if (!pages.length) throw new Error("That TIFF couldn’t be read. Save it again as a flattened 8-bit TIFF.");
  // Print files often hold a small preview as well, so use the biggest page
  const area = (p: any) => p.t256[0] * p.t257[0], page = pages.reduce((a, b) => (area(b) > area(a) ? b : a));
  if (area(page) > 120e6) throw new Error("That TIFF is over 120 megapixels. Save a smaller copy and try again; 3,000 pixels wide is plenty for a mockup.");
  try {
    (UTIF.decodeImage as any)(buf, page, pages);
    const px = UTIF.toRGBA8(page);
    if (!page.width || !page.height || px.length !== page.width * page.height * 4) throw 0;
    // A file with an unused fourth channel would come out invisible
    let seen = false; for (let i = 3; i < px.length; i += 4 * 97) if (px[i] > 0) { seen = true; break; }
    if (!seen) for (let i = 3; i < px.length; i += 4) px[i] = 255;
    // CMYK pages always print solid; some readers treat extra channels as alpha
    if (page.t262?.[0] === 5) for (let i = 3; i < px.length; i += 4) px[i] = 255;
    return new ImageData(new Uint8ClampedArray(px.buffer as ArrayBuffer, px.byteOffset, px.length), page.width, page.height);
  } catch { throw new Error("That TIFF uses a format we can’t read. Save it as a flattened 8-bit TIFF with LZW or no compression."); }
}
const isTiff = (b: ArrayBuffer) => { const v = new Uint8Array(b, 0, 4); return (v[0] === 0x49 && v[1] === 0x49) || (v[0] === 0x4d && v[1] === 0x4d); };

export async function readArtwork(file: File): Promise<{ blob: Blob; w: number; h: number; cmyk: boolean }> {
  if (file.size > 200e6) throw new Error("That file is over 200 MB. Save a smaller copy and try again.");
  const buf = await file.arrayBuffer();
  if (buf.byteLength < 16) throw new Error("That file is empty.");
  let src: ImageBitmap, cmyk = false;
  if (isTiff(buf)) { const d = await readTiff(buf); src = await createImageBitmap(d); cmyk = await tiffIsCmyk(buf); }
  else { try { src = await createImageBitmap(new Blob([buf])); } catch { throw new Error("Choose a TIFF, PNG, JPG or WebP image."); } }
  const w = src.width, h = src.height;
  for (let side = Math.min(MAX_SIDE, Math.max(w, h)); side >= 256; side *= 0.8) {
    const k = side / Math.max(w, h), c = document.createElement("canvas"); c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
    const x = c.getContext("2d")!; x.imageSmoothingQuality = "high"; x.drawImage(src, 0, 0, c.width, c.height);
    const d = x.getImageData(0, 0, c.width, c.height).data; let clear = false; for (let i = 3; i < d.length; i += 4) if (d[i] < 250) { clear = true; break; }
    const blob = await new Promise<Blob | null>((r) => c.toBlob(r, clear ? "image/webp" : "image/jpeg", 0.92)); // Safari turns webp into png, which is fine
    if (blob && blob.size <= MAX_OUT) { src.close(); return { blob, w, h, cmyk }; }
  }
  throw new Error("That artwork couldn’t be made small enough. Save a smaller copy and try again.");
}
async function tiffIsCmyk(buf: ArrayBuffer) { const U = await import("utif2"); return U.decode(buf).some((p: any) => p.t262?.[0] === 5); }
