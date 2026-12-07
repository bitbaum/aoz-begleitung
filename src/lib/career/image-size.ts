/**
 * Pixel size of a JPEG or PNG, read from its header — so a photo placed on a
 * Word CV keeps its proportions instead of being squeezed into a square.
 * Returns null for anything it cannot read; callers fall back to a square.
 */
export function imageSize(data: Uint8Array): { width: number; height: number } | null {
  // PNG: signature, then the IHDR chunk with width and height at 16 and 20.
  if (data.length >= 24 && data[0] === 0x89 && data[1] === 0x50 && data[2] === 0x4e) {
    const view = new DataView(data.buffer, data.byteOffset, data.byteLength)
    return { width: view.getUint32(16), height: view.getUint32(20) }
  }
  // JPEG: walk the markers to the first start-of-frame (SOF0–SOF15, minus DHT/JPG/DAC).
  if (data.length >= 4 && data[0] === 0xff && data[1] === 0xd8) {
    let offset = 2
    while (offset + 9 < data.length) {
      if (data[offset] !== 0xff) return null
      const marker = data[offset + 1]
      const length = (data[offset + 2] << 8) | data[offset + 3]
      const isFrame = marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)
      if (isFrame) {
        return {
          height: (data[offset + 5] << 8) | data[offset + 6],
          width: (data[offset + 7] << 8) | data[offset + 8],
        }
      }
      offset += 2 + length
    }
  }
  return null
}

/** Fit (width, height) inside a box of `max` on the longer side. */
export function fitWithin(
  size: { width: number; height: number } | null,
  max: number,
): { width: number; height: number } {
  if (!size || size.width <= 0 || size.height <= 0) return { width: max, height: max }
  const scale = max / Math.max(size.width, size.height)
  return { width: Math.round(size.width * scale), height: Math.round(size.height * scale) }
}
