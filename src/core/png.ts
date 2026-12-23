/**
 * Pembaca PNG kecil untuk data medan. Canvas tidak dipakai karena hanya memberi 8 bit
 * dan sebagian browser mengacak pikselnya demi privasi.
 */
const CHANNELS: Record<number, number> = { 0: 1, 2: 3 };

export interface DecodedPng { width: number; height: number; channels: number; data: Uint8Array | Uint16Array }

export async function decodePng(buffer: ArrayBuffer): Promise<DecodedPng> {
  const view = new DataView(buffer);
  const width = view.getUint32(16), height = view.getUint32(20);
  const depth = view.getUint8(24), channels = CHANNELS[view.getUint8(25)];
  const parts: Uint8Array<ArrayBuffer>[] = [];
  for (let at = 8; at < buffer.byteLength;) {
    const size = view.getUint32(at), type = view.getUint32(at + 4);
    if (type === 0x49444154) parts.push(new Uint8Array(buffer, at + 8, size)); // IDAT
    at += size + 12;
  }
  const stream = new Blob(parts).stream().pipeThrough(new DecompressionStream('deflate'));
  const raw = new Uint8Array(await new Response(stream).arrayBuffer());
  const pixel = (channels * depth) / 8, stride = width * pixel;
  const out = new Uint8Array(stride * height);
  for (let y = 0, from = 0; y < height; y++) {
    unfilterRow(raw, from + 1, raw[from], out, y * stride, stride, pixel, y > 0);
    from += stride + 1;
  }
  if (depth === 8) return { width, height, channels, data: out };
  const wide = new Uint16Array(width * height * channels);
  for (let i = 0; i < wide.length; i++) wide[i] = (out[2 * i] << 8) | out[2 * i + 1];
  return { width, height, channels, data: wide };
}

function unfilterRow(raw: Uint8Array, from: number, filter: number, out: Uint8Array, to: number, stride: number, pixel: number, hasPrevious: boolean) {
  for (let i = 0; i < stride; i++) {
    const left = i >= pixel ? out[to + i - pixel] : 0;
    const up = hasPrevious ? out[to + i - stride] : 0;
    let guess = 0;
    if (filter === 1) guess = left;
    else if (filter === 2) guess = up;
    else if (filter === 3) guess = (left + up) >> 1;
    else if (filter === 4) {
      const corner = hasPrevious && i >= pixel ? out[to + i - stride - pixel] : 0;
      const p = left + up - corner, a = Math.abs(p - left), b = Math.abs(p - up), c = Math.abs(p - corner);
      guess = a <= b && a <= c ? left : b <= c ? up : corner;
    }
    out[to + i] = raw[from + i] + guess;
  }
}
