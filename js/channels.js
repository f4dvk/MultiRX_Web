// Canaux mémoire : 34 octets sur la liaison, suivis de la position de la
// station (8 octets, millionièmes de degré, 0x7FFFFFFF = inconnue).
//   rx(4 Hz) tx(4 Hz) puissance(4 mW) drapeaux(1) mode(1) tonRx(1) tonTx(1)
//   dcsRx(1) dcsTx(1) nom[16] lat(4) lon(4)

import { L } from './i18n.js';
import { T, ST, readLe32, concat, LinkError, sleep } from './proto.js';

export const WIRE = 42;
export const NEW = 0xffff;
export const APRS = 199;
const NOPOS = 0x7fffffff;

/** Table CTCSS du firmware, en dixièmes de Hz. */
export const CTCSS = [670, 693, 719, 744, 770, 797, 825, 854, 885, 915, 948, 974, 1000, 1035,
  1072, 1109, 1148, 1188, 1230, 1273, 1318, 1365, 1413, 1462, 1514, 1567,
  1598, 1622, 1655, 1679, 1713, 1738, 1773, 1799, 1835, 1862, 1899, 1928,
  1966, 1995, 2035, 2065, 2107, 2181, 2257, 2291, 2336, 2418, 2503, 2541];

export const POWERS = [1000, 2500, 5000];
export const powerIndex = (mw) => (mw >= 4000 ? 2 : mw >= 2000 ? 1 : 0);

export function blank() {
  return { pos: NEW, rxHz: 145500000, txHz: 145500000, powerMw: 1000, wide: true, rxOnly: false, scan: false,
    discri: false, am: false, mode: 1, rxTone: -1, txTone: -1, rxDcs: 0, txDcs: 0, name: '', lat: null, lon: null };
}

function latin1(s, n) {
  const b = new Uint8Array(n);
  for (let i = 0; i < Math.min(s.length, n); i++) { const c = s.charCodeAt(i); b[i] = c < 256 ? c : 0x3f; }
  return b;
}

export function wire(c) {
  const b = new Uint8Array(WIRE);
  const v = new DataView(b.buffer);
  v.setUint32(0, c.rxHz, true);
  v.setUint32(4, c.txHz, true);
  v.setUint32(8, c.powerMw, true);
  b[12] = (c.wide ? 1 : 0) | (c.rxOnly ? 4 : 0) | (c.discri ? 8 : 0) | (c.am ? 16 : 0) | (c.scan ? 32 : 0);
  b[13] = c.mode;
  b[14] = c.rxTone >= 0 ? 0x80 | c.rxTone : 0;
  b[15] = c.txTone >= 0 ? 0x80 | c.txTone : 0;
  b[16] = c.rxDcs;
  b[17] = c.txDcs;
  b.set(latin1(c.name, 16), 18);
  const place = c.lat != null && c.lon != null;
  v.setInt32(34, place ? Math.round(c.lat * 1e6) : NOPOS, true);
  v.setInt32(38, place ? Math.round(c.lon * 1e6) : NOPOS, true);
  return b;
}

export function parse(pos, p, at = 0) {
  const v = new DataView(p.buffer, p.byteOffset + at);
  const fl = p[at + 12];
  const tone = (x) => (x & 0x80 && (x & 0x7f) < CTCSS.length ? x & 0x7f : -1);
  const full = p.length >= at + WIRE;       // un firmware d'avant le locator s'arrête à 34 octets
  const la = full ? v.getInt32(34, true) : NOPOS;
  const lo = full ? v.getInt32(38, true) : NOPOS;
  const place = la !== NOPOS && lo !== NOPOS;
  let name = '';
  for (let i = 0; i < 16; i++) { const ch = p[at + 18 + i]; if (!ch) break; name += String.fromCharCode(ch); }
  return {
    pos, rxHz: v.getUint32(0, true), txHz: v.getUint32(4, true), powerMw: v.getUint32(8, true),
    wide: !!(fl & 1), rxOnly: !!(fl & 4), discri: !!(fl & 8), am: !!(fl & 16), scan: !!(fl & 32), mode: p[at + 13],
    rxTone: tone(p[at + 14]), txTone: tone(p[at + 15]), rxDcs: p[at + 16], txDcs: p[at + 17],
    name: name.trim(), lat: place ? la / 1e6 : null, lon: place ? lo / 1e6 : null,
  };
}

const le16 = (v) => Uint8Array.of(v & 0xff, (v >> 8) & 0xff);

export async function list(session) {
  const p = await session.ask(T.CHLIST, new Uint8Array(0), { tries: 3 });
  if (p.length < 6) throw new LinkError(L('Ce poste ne donne pas ses canaux par la liaison.'));
  return { count: p[0] | (p[1] << 8), max: p[2] | (p[3] << 8), result: p[4], serial: p[5] };
}

export async function read(session, pos) {
  const p = await session.ask(T.CHREAD, le16(pos));
  if (p.length < 3 + 34 || p[0] !== ST.OK) return null;
  return parse(p[1] | (p[2] << 8), p, 3);
}

/** Tous les canaux, puis le canal APRS (position 199). */
export async function readAll(session, onProgress = () => {}) {
  const l = await list(session);
  const items = [];
  for (let i = 0; i < l.count; i++) {
    const c = await read(session, i);
    if (c) items.push(c);
    onProgress(i + 1, l.count);
  }
  const aprs = await read(session, APRS).catch(() => null);
  return { ...l, items, aprs };
}

// Un changement est pris par le poste (réponse OK) puis appliqué un instant
// plus tard par son interface : le compteur de CHLIST bouge à ce moment-là.
async function change(session, type, payload) {
  const before = await list(session);
  let st = ST.BUSY;
  for (let k = 0; k < 20 && st === ST.BUSY; k++) {
    st = (await session.ask(type, payload))[0];
    if (st === ST.BUSY) await sleep(300);
  }
  if (st !== ST.OK) throw new LinkError(L('Le poste a refusé le changement.'));
  const until = Date.now() + 6000;
  while (Date.now() < until) {
    await sleep(250);
    const l = await list(session);
    if (l.serial !== before.serial) {
      if (l.result !== ST.OK) throw new LinkError(L("Le poste n'a pas pu enregistrer (mémoire pleine ?)."));
      return l;
    }
  }
  throw new LinkError(L("Le poste n'a pas confirmé le changement."));
}

export const write = (session, c) => change(session, T.CHWRITE, concat(le16(c.pos), wire(c)));
export const remove = (session, pos) => change(session, T.CHDEL, le16(pos));

// ---- locator ---------------------------------------------------------------

export function locatorOf(lat, lon) {
  if (lat == null || lon == null) return '';
  let x = lon + 180, y = lat + 90;
  const A = 65;
  const f1 = Math.floor(x / 20), f2 = Math.floor(y / 10);
  x -= f1 * 20; y -= f2 * 10;
  const d1 = Math.floor(x / 2), d2 = Math.floor(y);
  x -= d1 * 2; y -= d2;
  const s1 = Math.min(23, Math.floor(x * 12)), s2 = Math.min(23, Math.floor(y * 24));
  return String.fromCharCode(A + f1, A + f2) + d1 + d2 + String.fromCharCode(A + s1, A + s2);
}

/** Le centre du carré : { lat, lon }, ou null si le locator est faux. */
export function locatorParse(text) {
  const s = text.trim().toUpperCase();
  if (!/^[A-R]{2}[0-9]{2}([A-X]{2})?$/.test(s)) return null;
  let lon = (s.charCodeAt(0) - 65) * 20 - 180 + (s.charCodeAt(2) - 48) * 2;
  let lat = (s.charCodeAt(1) - 65) * 10 - 90 + (s.charCodeAt(3) - 48);
  if (s.length === 6) {
    lon += (s.charCodeAt(4) - 65) / 12 + 1 / 24;
    lat += (s.charCodeAt(5) - 65) / 24 + 1 / 48;
  } else { lon += 1; lat += 0.5; }
  return { lat, lon };
}

// ---- fichier CSV -----------------------------------------------------------

const HEAD = ['nom', 'rx_mhz', 'tx_mhz', 'puissance', 'largeur', 'modulation', 'ecoute_seule',
  'ctcss_rx', 'ctcss_tx', 'dcs_rx', 'dcs_tx', 'locator', 'lat', 'lon', 'scan'];

const mhz = (hz) => (hz / 1e6).toFixed(5);
const toneTxt = (i) => (i >= 0 ? (CTCSS[i] / 10).toFixed(1) : '');
const cell = (s) => (/[;"\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s);

export function toCsv(items) {
  const rows = [HEAD.join(';')];
  for (const c of items) {
    rows.push([c.name, mhz(c.rxHz), mhz(c.txHz), 'LMH'[powerIndex(c.powerMw)], c.wide ? '25' : '12.5',
      c.am ? 'AM' : c.discri ? 'DISC' : 'FM', c.rxOnly ? '1' : '0', toneTxt(c.rxTone), toneTxt(c.txTone),
      String(c.rxDcs), String(c.txDcs), locatorOf(c.lat, c.lon),
      c.lat != null ? c.lat.toFixed(6) : '', c.lon != null ? c.lon.toFixed(6) : '', c.scan ? '1' : '0'].map(cell).join(';'));
  }
  return rows.join('\r\n') + '\r\n';
}

function splitCsv(text) {
  const first = text.split(/\r?\n/, 1)[0];
  const sep = (first.match(/;/g) || []).length >= (first.match(/,/g) || []).length ? ';' : ',';
  const rows = [];
  let row = [], cur = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) {
      if (ch === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch;
    } else if (ch === '"') q = true;
    else if (ch === sep) { row.push(cur); cur = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(cur); cur = '';
      if (row.some((x) => x.trim() !== '')) rows.push(row);
      row = [];
    } else cur += ch;
  }
  row.push(cur);
  if (row.some((x) => x.trim() !== '')) rows.push(row);
  return rows;
}

export function toneIndex(text) {
  const v = parseFloat(String(text).replace(',', '.'));
  if (!isFinite(v) || v <= 0) return -1;
  const want = Math.round(v * 10);
  let best = -1;
  for (let i = 0; i < CTCSS.length; i++) if (Math.abs(CTCSS[i] - want) <= 2) best = i;
  return best;
}

/** Les canaux d'un fichier CSV (les colonnes de toCsv, dans n'importe quel ordre). */
export function fromCsv(text) {
  const rows = splitCsv(text.replace(/^﻿/, ''));
  if (!rows.length) return [];
  const head = rows[0].map((h) => h.trim().toLowerCase());
  const col = (name) => head.indexOf(name);
  if (col('rx_mhz') < 0) throw new Error(L('Colonne « rx_mhz » absente : ce fichier ne vient pas de cette page.'));
  const out = [];
  for (const r of rows.slice(1)) {
    const g = (name) => { const k = col(name); return k >= 0 && r[k] != null ? r[k].trim() : ''; };
    const num = (name) => parseFloat(g(name).replace(',', '.'));
    const rx = Math.round(num('rx_mhz') * 1e6);
    if (!isFinite(rx) || rx <= 0) continue;
    const tx = Math.round(num('tx_mhz') * 1e6);
    const c = blank();
    c.name = g('nom').slice(0, 16);
    c.rxHz = rx;
    c.txHz = isFinite(tx) && tx > 0 ? tx : rx;
    c.powerMw = POWERS[Math.max(0, 'LMH'.indexOf(g('puissance').toUpperCase().slice(0, 1)))];
    c.wide = !g('largeur').startsWith('12');
    const m = g('modulation').toUpperCase();
    c.am = m === 'AM';
    c.discri = m === 'DISC';
    c.rxOnly = ['1', 'oui', 'true', 'x'].includes(g('ecoute_seule').toLowerCase());
    c.scan = ['1', 'oui', 'true', 'x'].includes(g('scan').toLowerCase());
    c.rxTone = toneIndex(g('ctcss_rx'));
    c.txTone = toneIndex(g('ctcss_tx'));
    c.rxDcs = (parseInt(g('dcs_rx'), 10) || 0) & 0xff;
    c.txDcs = (parseInt(g('dcs_tx'), 10) || 0) & 0xff;
    const la = num('lat'), lo = num('lon');
    if (isFinite(la) && isFinite(lo)) { c.lat = la; c.lon = lo; }
    else { const p = locatorParse(g('locator')); if (p) { c.lat = p.lat; c.lon = p.lon; } }
    out.push(c);
  }
  return out;
}

export { readLe32 };
