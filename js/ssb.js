// Le patch SSB du SI4732, pris dans le fichier de mise à jour d'origine du
// poste de l'utilisateur. Il appartient à Silicon Labs : cette page ne le
// contient pas, elle le cherche dans le fichier choisi et l'envoie au poste.
//
// Le fichier peut être l'image en clair ou le fichier de mise à jour
// d'origine, dont les deux chiffrements sont connus (.binX par blocs de 168
// octets, .BTF par clé étendue) : ils sont essayés l'un après l'autre. Le
// patch se reconnaît à sa forme (15 832 octets en lignes de 8, chacune
// commençant par 0x15 ou 0x16, la première par 0x15) et se vérifie par son
// empreinte SHA-256.

export const LEN = 15832;
export const SHA256 = '343076b9e4726056e8db469834f2610e5683095bf19b41674eb5d5bf0fa3dc9f';

const ENC_OFF = 0x800;
const TAIL = 10 * 56;
const K1 = [0x4b, 0x44, 0x48, 0x54];   // "KDHT"
const K2 = [0x52, 0x42, 0x47, 0x49];   // "RBGI"
const KEY_OFF = 0x400;
const BLOCK = 0x400;

/** L'image contenue dans un .binX (le XOR est sa propre réciproque). */
export function binxImage(binx) {
  const out = binx.slice();
  for (let i = ENC_OFF; i < out.length - TAIL; i++) {
    const r = i % 168;
    if (r < 56) continue;
    const b = out[i];
    if (b === 0x00 || b === 0xff) continue;
    const x = b ^ (r < 112 ? K1 : K2)[i % 4];
    if (x === 0x00 || x === 0xff) continue;
    out[i] = x;
  }
  return out;
}

/** La clé étendue du .BTF : 8 blocs de 16, chacun tiré du précédent
 *  (octets 0-7 tournés d'un bit à gauche, 8-15 à droite). */
export function expandKey(key) {
  const out = new Uint8Array(128);
  out.set(key.subarray(0, 16));
  for (let blk = 1; blk < 8; blk++) for (let i = 0; i < 16; i++) {
    const p = out[(blk - 1) * 16 + i];
    out[blk * 16 + i] = (i < 8 ? (p << 1) | (p >> 7) : (p >> 1) | (p << 7)) & 0xff;
  }
  return out;
}

/** L'image contenue dans un .BTF. */
export function btfImage(btf) {
  if (btf.length < KEY_OFF + 16) return btf;
  const ek = expandKey(btf.subarray(KEY_OFF, KEY_OFF + 16));
  const out = btf.slice();
  for (let i = ENC_OFF; i < out.length; i++) {
    const b = out[i];
    if (b === 0x00 || b === 0xff) continue;
    const x = b ^ ek[i % 128];
    if (x === 0x00 || x === 0xff) continue;
    out[i] = x;
  }
  const img = new Uint8Array(BLOCK + out.length - ENC_OFF);
  img.set(out.subarray(0, BLOCK));
  img.set(out.subarray(ENC_OFF), BLOCK);
  return img;
}

function records(b, at, len) {
  for (let k = 0; k < len; k += 8) { const c = b[at + k]; if (c !== 0x15 && c !== 0x16) return false; }
  return true;
}

async function sha256hex(bytes) {
  const d = new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256', bytes));
  return Array.from(d, (x) => x.toString(16).padStart(2, '0')).join('');
}

async function find(img, len, sha) {
  for (let i = 0; i + len <= img.length; i++) {
    if (img[i] === 0x15 && records(img, i, len)) {
      const p = img.slice(i, i + len);
      if ((await sha256hex(p)) === sha) return p;
    }
  }
  return null;
}

/** Le patch trouvé dans le fichier, ou null. */
export async function extract(file, len = LEN, sha = SHA256) {
  let p = await find(file, len, sha);
  if (p) return p;
  if (file.length <= ENC_OFF + len) return null;
  p = await find(binxImage(file), len, sha);
  if (p) return p;
  return find(btfImage(file), len, sha);
}
