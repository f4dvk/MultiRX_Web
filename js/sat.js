// Satellites : éléments képlériens (CelesTrak, AMSAT, base SatNOGS),
// fréquences (SatNOGS) et table envoyée au poste (en-tête de 16 octets, puis
// 168 octets par satellite, petit-boutiste). Ce module sert à la page et à
// l'outil qui prépare les données du site.

import { L } from './i18n.js';
export const MODE = { FM: 0, APRS: 1, CW: 2, DATA: 3, LINEAR: 4, OTHER: 5 };
export const MODE_NAMES = ['FM', 'APRS', 'CW', L('Données'), L('Linéaire'), L('Autre')];
export const DEC = { NONE: 0, APRS: 1, SSTV: 2, CW: 3, TLM9K6: 4, TLM4K8: 5, TLM1K2: 6, OTHER: 7 };
export const DEC_NAMES = [L('aucun'), 'APRS', 'SSTV', 'CW', 'TLM 9k6', 'TLM 4k8', 'TLM 1k2', L('hors portée')];

export const MAX_SATS = 64;
export const MAX_TX = 4;
const HEADER = 16;
const RECORD = 168;

/** Le poste reçoit de 108 à 660 MHz et émet sur 136-174 et 400-520 MHz. */
export const receivable = (hz) => hz >= 108e6 && hz <= 660e6;
export const transmittable = (hz) => (hz >= 136e6 && hz <= 174e6) || (hz >= 400e6 && hz <= 520e6);

// ---- éléments ----------------------------------------------------------------

/** Champ « 12345-3 » d'un jeu de deux lignes : 0.12345e-3. */
export function expField(f) {
  const s = f.trim();
  if (!s) return 0;
  const neg = s.startsWith('-');
  const body = s.replace(/^[+-]+/, '');
  let k = -1;
  for (let i = 1; i < body.length; i++) if (body[i] === '-' || body[i] === '+') { k = i; break; }
  if (k < 0) return 0;
  const m = Number('0.' + body.slice(0, k)), e = Number(body.slice(k));
  if (!isFinite(m) || !Number.isInteger(e)) return 0;
  const v = m * 10 ** e;
  return neg ? -v : v;
}

/** Numéro du catalogue, Alpha-5 compris (« A0741 » = 100741, I et O sautées). */
export function noradOf(field) {
  const s = field.trim();
  if (!s) return null;
  if (/^\d+$/.test(s)) return Number(s);
  const k = 'ABCDEFGHJKLMNPQRSTUVWXYZ'.indexOf(s[0].toUpperCase());
  const rest = s.slice(1);
  if (k < 0 || !/^\d+$/.test(rest)) return null;
  return (k + 10) * 10000 + Number(rest);
}

function checksumOk(l) {
  if (l.length < 69) return false;
  let sum = 0;
  for (let i = 0; i < 68; i++) {
    const c = l[i];
    if (c >= '0' && c <= '9') sum += c.charCodeAt(0) - 48; else if (c === '-') sum += 1;
  }
  return sum % 10 === l.charCodeAt(68) - 48;
}

/** Les éléments tirés des deux lignes ; lève une erreur si elles sont illisibles. */
export function elements(l1, l2) {
  const yy = Number(l1.slice(18, 20).trim());
  const year = yy < 57 ? 2000 + yy : 1900 + yy;
  const doy = Number(l1.slice(20, 32).trim());
  const e = {
    epoch: Date.UTC(year, 0, 1) / 1000 + (doy - 1) * 86400,
    bstar: expField(l1.slice(53, 61)),
    inclination: Number(l2.slice(8, 16).trim()),
    raan: Number(l2.slice(17, 25).trim()),
    eccentricity: Number('0.' + l2.slice(26, 33).trim()),
    argPerigee: Number(l2.slice(34, 42).trim()),
    meanAnomaly: Number(l2.slice(43, 51).trim()),
    meanMotion: Number(l2.slice(52, 63).trim()),
  };
  for (const k in e) if (!isFinite(e[k])) throw new Error(L('éléments illisibles'));
  return e;
}

function tle(name, l1, l2) {
  if (!l1.startsWith('1 ') || !l2.startsWith('2 ') || !checksumOk(l1) || !checksumOk(l2)) return null;
  if (l1.slice(2, 7) !== l2.slice(2, 7)) return null;
  const norad = noradOf(l1.slice(2, 7));
  if (norad == null) return null;
  try { return { name: name.trim(), norad, l1, l2, epoch: elements(l1, l2).epoch }; } catch { return null; }
}

/** Un fichier de jeux de deux lignes : trois lignes par satellite. */
export function parseTle(text) {
  const lines = text.split(/\r?\n/).map((l) => l.trimEnd()).filter((l) => l);
  const out = [];
  for (let i = 0; i + 2 < lines.length;) {
    const t = tle(lines[i], lines[i + 1], lines[i + 2]);
    if (t) { out.push(t); i += 3; } else i++;
  }
  return out;
}

const CALL_RE = /^([A-Z]{1,2}\d{1,2}[A-Z]{1,3}|[A-Z]{1,3}-\d{1,3})$/;

/** Les noms de SatNOGS (api/satellites) : « Luca (RS90S) ». */
export function parseSatnogsNames(arr) {
  const out = new Map();
  for (const o of arr) {
    const id = o.norad_cat_id | 0;
    const name = (o.name || '').trim();
    if (!id || !name) continue;
    const alt = (o.names || '').split(',').map((s) => s.trim())
      .find((s) => CALL_RE.test(s) && s.toLowerCase() !== name.toLowerCase());
    out.set(id, alt ? `${name} (${alt})` : name);
  }
  return out;
}

/**
 * Les éléments de SatNOGS (api/tle) : le satellite est pris sous le numéro de
 * ses deux lignes et non sous celui de la base, provisoire (9xxxx) tant que
 * l'objet n'est pas identifié. `alias` ramène le numéro provisoire au numéro
 * du catalogue, pour retrouver les fréquences.
 */
export function parseSatnogsTle(arr, names = new Map()) {
  const list = [], alias = new Map();
  for (const o of arr) {
    const l1 = (o.tle1 || '').trimEnd(), l2 = (o.tle2 || '').trimEnd();
    const db = o.norad_cat_id | 0;
    const t = tle('x', l1, l2);
    if (!t) continue;
    const nm = names.get(db) || names.get(t.norad) || (o.tle0 || '').replace(/^0 /, '').trim();
    if (!nm) continue;
    t.name = nm.slice(0, 32);
    list.push(t);
    if (db && db !== t.norad) alias.set(db, t.norad);
  }
  return { list, alias };
}

/**
 * Les éléments de toutes les sources réunis : pour chaque satellite, le jeu
 * le plus récent, sous le nom que donne la première source qui le connaît
 * (les listes vont de la plus sûre à la moins sûre).
 */
export function merge(lists) {
  const best = new Map();
  for (const l of lists) for (const t of l) {
    const cur = best.get(t.norad);
    if (!cur) best.set(t.norad, t);
    else if (t.epoch > cur.epoch) best.set(t.norad, { ...t, name: cur.name });
  }
  return [...best.values()];
}

/** Nom court pour l'écran du poste : la désignation OSCAR quand il y en a une. */
export function shortName(name, norad) {
  if (norad === 25544) return 'ISS';
  const par = /\(([A-Z]{1,3}-\d{1,3})\)/.exec(name);
  return (par ? par[1] : name.split(' (')[0].trim()).slice(0, 16);
}

// ---- émetteurs ---------------------------------------------------------------

/**
 * Le décodeur du poste qui va avec un émetteur. Le poste démodule la sortie
 * du discriminateur FM : AFSK 1200 (APRS), FSK/GFSK/GMSK jusqu'à 9600 bauds
 * en AX.25, CW et SSTV. BPSK, LoRa, DUV... partent marqués « hors portée ».
 */
export function decOf(mode, label, description, modeTxt = '', baud = 0) {
  const has = (s, w) => s.toLowerCase().includes(w);
  if (has(label, 'sstv') || has(description, 'sstv') || modeTxt.toUpperCase() === 'SSTV') return DEC.SSTV;
  if (modeTxt.toUpperCase() === 'CW' || mode === MODE.CW) return DEC.CW;
  const m = modeTxt.toUpperCase();
  if (/^(BPSK|QPSK|DUV|APT|DSTAR|DMR|C4FM)/.test(m) || m.includes('LORA') || m.includes('OFDM')) return DEC.OTHER;
  if (m.startsWith('AFSK')) return baud === 0 || baud <= 1200 ? DEC.APRS : DEC.OTHER;
  if (/^(FSK|GFSK|GMSK|MSK|F1D|FM )/.test(m)) {
    if (baud >= 9000 && baud <= 10000) return DEC.TLM9K6;
    if (baud >= 4500 && baud <= 5000) return DEC.TLM4K8;
    if (baud >= 1000 && baud <= 1300) return DEC.TLM1K2;
    return baud === 0 ? DEC.TLM9K6 : DEC.OTHER;
  }
  return mode === MODE.APRS ? DEC.APRS : DEC.NONE;
}

const CTCSS_RE = /(?:CTCSS|PL|tone)\s*:?\s*(\d{2,3}(?:[.,]\d)?)\s*(?:Hz)?/i;
const KNOWN_TONES = new Map([[43678, 1413]]);       // PO-101 (Diwata-2) : 141,3 Hz

export function ctcssOf(description) {
  const m = CTCSS_RE.exec(description);
  if (!m) return 0;
  const v = Number(m[1].replace(',', '.'));
  return v >= 60 && v <= 260 ? Math.floor(v * 10 + 0.5) : 0;
}

/** Un émetteur de SatNOGS, ou null s'il n'intéresse pas le poste. */
export function txOf(o) {
  if (!o.alive || o.status !== 'active') return null;
  const down = o.downlink_low || 0;
  if (!receivable(down)) return null;
  const desc = o.description || '';
  // les canaux de l'équipage de l'ISS (contacts planifiés) : écoute seule
  const crew = desc.toLowerCase().includes('crew');
  const up = crew ? 0 : o.uplink_low || 0;
  const modeTxt = o.mode || '';
  const baud = Number(o.baud) || 0;
  let mode;
  if (modeTxt === 'FM' || modeTxt === 'FMN' || modeTxt === 'SSTV') mode = MODE.FM;
  else if (modeTxt.startsWith('AFSK') && (baud === 0 || baud === 1200)) mode = MODE.APRS;
  else if (modeTxt === 'CW') mode = MODE.CW;
  else if (modeTxt === 'USB' || modeTxt === 'LSB' || o.type === 'Transponder') mode = MODE.LINEAR;
  else if (!modeTxt) mode = MODE.OTHER;
  else mode = MODE.DATA;
  const bandM = /Mode\s+([A-Z](?:\/[A-Z])?)\b/.exec(desc);
  const band = bandM ? bandM[1] : '';
  let kind;
  if (modeTxt === 'SSTV') kind = 'SSTV';
  else if (mode === MODE.FM && up) kind = 'relais';
  else if (crew) kind = 'equipage';
  else if (mode === MODE.FM) kind = 'voix';
  else if (mode === MODE.APRS && (desc.toLowerCase().includes('aprs') || up)) kind = 'APRS';
  else if (mode === MODE.APRS) kind = 'TLM 1k2';
  else if (mode === MODE.CW) kind = 'balise';
  else if (mode === MODE.LINEAR) kind = 'transp.';
  else if (baud >= 1000) kind = `TLM ${Math.floor(baud / 1000)}k${Math.floor((baud % 1000) / 100)}`;
  else kind = 'TLM';
  const label = (band ? `${band} ${kind}` : kind).slice(0, 11);
  return { d: down, u: up, c: ctcssOf(desc), m: mode, n: modeTxt === 'FMN', l: label, x: decOf(mode, kind, desc, modeTxt, baud) };
}

export const decodable = (dec) => dec !== DEC.NONE && dec !== DEC.OTHER;

function rank(t) {
  if (t.m === MODE.FM && t.u && transmittable(t.u)) return 0;
  if (t.m === MODE.APRS && t.u && transmittable(t.u)) return 1;
  if (t.m === MODE.FM) return 2;
  if (t.m === MODE.APRS) return 3;
  if (t.m === MODE.CW) return 4;
  if (t.m === MODE.DATA) return 5;
  return 6;
}

/**
 * La réponse de SatNOGS (tous les émetteurs vivants) : pour chaque satellite,
 * ses émetteurs reçus par le poste, du plus utile au moins utile, sans
 * doublon ; et les satellites qui ont au moins un émetteur du service amateur.
 */
export function parseSatnogs(arr, alias = new Map()) {
  const txs = new Map(), amateur = new Set();
  for (const o of arr) {
    const id0 = o.norad_cat_id == null ? -1 : o.norad_cat_id | 0;
    const id = alias.get(id0) ?? id0;
    if (id <= 0) continue;
    if (o.service === 'Amateur') amateur.add(id);
    let t = txOf(o);
    if (!t) continue;
    if (!t.c && t.u && KNOWN_TONES.has(id)) t = { ...t, c: KNOWN_TONES.get(id) };
    if (!txs.has(id)) txs.set(id, []);
    const l = txs.get(id);
    // même fréquence, même mode : un seul émetteur, celui que le poste sait décoder l'emporte
    const j = l.findIndex((x) => x.d === t.d && x.u === t.u && x.m === t.m);
    if (j < 0) l.push(t);
    else if (decodable(t.x) && !decodable(l[j].x)) l[j] = t;
  }
  for (const [id, l] of txs) txs.set(id, l.map((t, i) => [rank(t), i, t]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map((x) => x[2]));
  return { txs, amateur };
}

/** Choisi d'office : un relais FM ou un digipeater APRS que le poste peut contacter. */
export const workable = (txs) => txs.some((t) => (t.m === MODE.FM || t.m === MODE.APRS) && t.u && transmittable(t.u));

function genreOf(t) {
  if (t.x === DEC.SSTV) return 2;
  if (t.x === DEC.APRS) return 1;
  if (t.m === MODE.FM) return 0;
  if (t.x === DEC.TLM9K6 || t.x === DEC.TLM4K8 || t.x === DEC.TLM1K2) return 3;
  if (t.m === MODE.DATA) return 4;
  return 5;
}

/**
 * Ce qui part au poste pour un satellite : quatre émetteurs au plus, un de
 * chaque genre d'abord (voix ou relais FM, APRS, SSTV, télémétrie), puis les
 * suivants par ordre d'utilité. Rend les rangs gardés, dans l'ordre.
 */
export function pick(txs) {
  if (txs.length <= MAX_TX) return txs.map((_, i) => i);
  const keep = new Set();
  for (let g = 0; g <= 5 && keep.size < MAX_TX; g++) {
    const i = txs.findIndex((t) => genreOf(t) === g);
    if (i >= 0) keep.add(i);
  }
  for (let i = 0; i < txs.length && keep.size < MAX_TX; i++) keep.add(i);
  return [...keep].sort((a, b) => a - b);
}

// ---- table du poste ------------------------------------------------------------

function latin1(s, n) {
  const b = new Uint8Array(n);
  for (let i = 0; i < Math.min(s.length, n); i++) { const c = s.charCodeAt(i); b[i] = c < 256 ? c : 0x3f; }
  return b;
}

/**
 * La table pour le poste. `entries` : { short, norad, l1, l2, txs } dans
 * l'ordre voulu ; `made` : date de la table (s UTC).
 */
export function build(entries, made) {
  const sel = entries.filter((e) => e.txs.length).slice(0, MAX_SATS);
  const out = new Uint8Array(HEADER + sel.length * RECORD);
  const v = new DataView(out.buffer);
  out.set(latin1('SATS', 4), 0);
  out[4] = 1;
  out[5] = sel.length;
  v.setUint16(6, RECORD, true);
  v.setUint32(8, made >>> 0, true);
  let at = HEADER;
  for (const e of sel) {
    const el = elements(e.l1, e.l2);
    out.set(latin1(e.short, 16), at);
    v.setUint32(at + 16, e.norad, true);
    v.setFloat64(at + 24, el.epoch, true);
    v.setFloat64(at + 32, el.meanMotion, true);
    v.setFloat32(at + 40, el.inclination, true);
    v.setFloat32(at + 44, el.raan, true);
    v.setFloat32(at + 48, el.eccentricity, true);
    v.setFloat32(at + 52, el.argPerigee, true);
    v.setFloat32(at + 56, el.meanAnomaly, true);
    v.setFloat32(at + 60, el.bstar, true);
    const txs = e.txs.slice(0, MAX_TX);
    out[at + 64] = txs.length;
    txs.forEach((x, k) => {
      const o = at + 72 + k * 24;
      v.setUint32(o, x.d, true);
      v.setUint32(o + 4, x.u, true);
      v.setUint16(o + 8, x.c, true);
      out[o + 10] = x.m;
      out[o + 11] = (x.n ? 1 : 0) | ((x.x & 7) << 1);
      out.set(latin1(x.l, 12), o + 12);
    });
    at += RECORD;
  }
  return out;
}

/**
 * Le catalogue du site, à partir des réponses brutes des sources (celles qui
 * manquent sont laissées vides) : les satellites amateurs, leurs éléments les
 * plus récents et leurs émetteurs.
 */
export function catalogue({ celestrak = '', amsat = '', snSats = [], snTle = [], snTx = [] }) {
  const names = parseSatnogsNames(snSats);
  const c = parseTle(celestrak), a = parseTle(amsat);
  const { list: s, alias } = parseSatnogsTle(snTle, names);
  const { txs, amateur } = parseSatnogs(snTx, alias);
  const amsatNames = new Map(a.map((t) => [t.norad, t.name]));
  const all = merge([c, a, s.filter((t) => amateur.has(t.norad))]);
  return all.map((t) => ({
    norad: t.norad,
    name: t.name,
    short: shortName(amsatNames.get(t.norad) || t.name, t.norad),
    l1: t.l1,
    l2: t.l2,
    tx: txs.get(t.norad) || [],
  })).sort((x, y) => x.short.localeCompare(y.short));
}
