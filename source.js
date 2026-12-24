// Where the files come from. At home: the raw files in data/. On the public site (made by build_site.py, which sets data-pack on <html>): the same numbers packed small, see unpack().
import * as T from 'three';
const pack = document.documentElement.dataset.pack, Q = new URLSearchParams(location.search), root = pack ? `data-${pack}/` : 'data/', cache = pack ? 'default' : 'no-cache';
/** head and hair of this page are newer than those of the Godot project: at home they lie in head/ and hair/, on the public site everything is together */
const own = name => pack ? root : /^(head\.|three_shaders|tex\/)/.test(name) ? 'head/' : /^(hair[./]|skin_field)/.test(name) ? 'hair/' : root;
/** phones get pictures of half the size: enough for their screens, a quarter of the memory */
const small = Q.has('small') || matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 700;
export const sound_file = async t => (await fetch(`${root}voice/take_${t}.${pack ? 'flac' : 'wav'}`, { cache })).arrayBuffer();
let total = 1, came = 0, tell = () => {};
export const progress = f => { tell = f; };
async function load(name) {      // counts what has come, for the display
  const r = await fetch(own(name) + name, { cache }); if (!r.ok) throw Error(name + ' ' + r.status); if (!pack) return r;
  const read = r.body.getReader(); return new Response(new ReadableStream({ async pull(c) { const { done, value } = await read.read(); if (done) return c.close(); came += value.length; tell(Math.min(1, came / total)); c.enqueue(value); } }), { headers: r.headers });
}
export const json = async name => (await fetch(own(name) + name, { cache })).json();
/** packed numbers: every column on its own, 16 bits between its smallest and largest value (32 where the values lie far apart), only the change from row to row, low and high bytes apart, then gzip. Gives back the bytes of the raw file. */
async function unpack(name) {
  const b = await new Response((await load(name)).body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(), n = new DataView(b).getUint32(0, true), H = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))), out = new ArrayBuffer(H.size), F = new Float32Array(out), I = new Int32Array(out), B = new Uint8Array(b, 4 + n); let p = 0;
  for (const { at, rows, cols, planes, whole, zero, step, wide } of H.parts) for (let c = 0; c < cols; c++) {
    let a = 0, o = at / 4 + c;
    if (step) { const s = step[c], z = zero[c], big = wide.includes(c); if (big) { for (let r = 0; r < rows; r++, o += cols) { const v = B[p + r] | B[p + rows + r] << 8 | B[p + 2 * rows + r] << 16 | B[p + 3 * rows + r] << 24; a += v >>> 1 ^ -(v & 1); F[o] = (a - z) * s; } p += 4 * rows; continue; } for (let r = 0; r < rows; r++, o += cols) { const v = B[p + r] | B[p + rows + r] << 8; a = a + (v >>> 1 ^ -(v & 1)) & 65535; F[o] = (a - z) * s; } p += 2 * rows; }
    else { for (let r = 0; r < rows; r++, o += cols) { let v = B[p + r]; for (let k = 1; k < planes; k++) v |= B[p + k * rows + r] << 8 * k; a += v >>> 1 ^ -(v & 1); (whole ? F : I)[o] = a; } p += planes * rows; }
  }
  return out;
}
export const numbers = async name => pack ? unpack(name + '.pack') : (await load(name + '.bin')).arrayBuffer();
const dress = (t, m) => { t.flipY = false; t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; t.generateMipmaps = true; t.minFilter = m ?? T.LinearMipmapLinearFilter; t.needsUpdate = true; return t; };
let album;      // all pictures in one file on the public site: 1 request instead of 132
export async function picture(name) {
  if (!pack) return dress(await new T.TextureLoader().loadAsync(own(name) + name + '.png'));
  album ??= load(small ? 'pictures_s.bin' : 'pictures_l.bin').then(r => r.arrayBuffer()).then(b => { const n = new DataView(b).getUint32(0, true); return { b, at: 4 + n, list: JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))) }; });
  const { b, at, list } = await album, [o, n] = list[name]; return dress(new T.Texture(await createImageBitmap(new Blob([new Uint8Array(b, at + o, n)], { type: 'image/webp' }), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' })));
}
if (pack) { const s = document.documentElement.dataset.bytes.split(',').map(Number); total = s[0] + s[small ? 2 : 1]; }
