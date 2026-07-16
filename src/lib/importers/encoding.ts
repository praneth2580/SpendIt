/** Decode a CSV File with BOM / common Ivy encodings. */
export async function readCsvFileAsText(file: File): Promise<string> {
  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);

  if (bytes.length >= 2) {
    // UTF-16 LE BOM
    if (bytes[0] === 0xff && bytes[1] === 0xfe) {
      return new TextDecoder('utf-16le').decode(bytes);
    }
    // UTF-16 BE BOM
    if (bytes[0] === 0xfe && bytes[1] === 0xff) {
      return new TextDecoder('utf-16be').decode(bytes);
    }
  }

  if (bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
    return new TextDecoder('utf-8').decode(bytes);
  }

  // Heuristic: lots of zero bytes in even positions → UTF-16 LE without BOM
  if (bytes.length >= 8) {
    let zeroEven = 0;
    const sample = Math.min(bytes.length, 200);
    for (let i = 1; i < sample; i += 2) {
      if (bytes[i] === 0) zeroEven += 1;
    }
    if (zeroEven / Math.floor(sample / 2) > 0.6) {
      return new TextDecoder('utf-16le').decode(bytes);
    }
  }

  const utf8 = new TextDecoder('utf-8', { fatal: false }).decode(bytes);
  const replacementCount = (utf8.match(/\uFFFD/g) ?? []).length;
  if (replacementCount > 0 && replacementCount / Math.max(utf8.length, 1) > 0.01) {
    try {
      return new TextDecoder('windows-1252').decode(bytes);
    } catch {
      return utf8;
    }
  }
  return utf8;
}
