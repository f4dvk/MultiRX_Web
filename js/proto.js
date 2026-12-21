// Protocole de la liaison Bluetooth des postes (btlink) :
//   A5  type  seq  len  données[len]  crc_haut  crc_bas
// crc = CRC-16/CCITT (XMODEM, polynôme 0x1021, départ 0) de type, seq, len et
// des données. Le poste répond par type | 0x80 et le même seq. Les nombres
// sont en petit-boutiste.

import { L } from './i18n.js';
export const T = {
  HELLO: 1, BEGIN: 2, DATA: 3, END: 4, ABORT: 5,
  POLL: 0x16, SPEED: 0x1d,
  CHLIST: 0x20, CHREAD: 0x21, CHWRITE: 0x22, CHDEL: 0x23, TIMESET: 0x24,
};

export const FORMAT = { JPEG: 1, SSB: 0x53, SAT: 0x4b };
export const ST = { OK: 0, REFUSED: 1, FLASH: 2, CHECKSUM: 3, BADREQ: 4, BUSY: 5 };

export const MODELS = { 1: 'RD-55', 2: 'RT-950', 3: 'UV-5R Mini', 4: 'RM-08' };

const STATUS = {
  picture: {
    1: L("refusé : la zone image du poste contient d'autres données"),
    3: L("l'image n'est pas arrivée intacte"),
    5: L("le poste est en train d'émettre une image"),
  },
  ssb: {
    1: L('refusé : la zone du patch dans la mémoire du poste contient d\'autres données'),
    3: L("le patch n'est pas arrivé intact dans le poste"),
    5: L("le poste est en train de charger le patch : quittez l'écran HF et recommencez"),
  },
  sat: {
    1: L('refusé : la zone des satellites dans la mémoire du poste contient d\'autres données'),
    3: L("la table n'est pas arrivée intacte dans le poste"),
    4: L('table refusée par le poste (firmware trop ancien ?)'),
  },
};

export function statusText(status, kind = 'picture') {
  const own = STATUS[kind] && STATUS[kind][status];
  if (own) return own;
  switch (status) {
    case ST.OK: return L('terminé');
    case ST.REFUSED: return L('refusé par le poste');
    case ST.FLASH: return L("erreur d'écriture dans la mémoire du poste");
    case ST.CHECKSUM: return L('les données ne sont pas arrivées intactes');
    case ST.BADREQ: return L('demande refusée par le poste');
    case ST.BUSY: return L('le poste est occupé');
    default: return L`réponse inconnue (${status})`;
  }
}

export function crc16(data, from = 0, to = data.length, start = 0) {
  let crc = start;
  for (let i = from; i < to; i++) {
    crc ^= data[i] << 8;
    for (let k = 0; k < 8; k++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
  }
  return crc;
}

// Somme de contrôle d'un envoi : on part de 0 ; pour chaque bloc de 64 octets
// (le dernier peut être plus court), CRC des deux octets de la valeur
// courante, poids fort d'abord, suivis du bloc.
export function pictureCrc(data) {
  let sum = 0;
  const block = new Uint8Array(66);
  for (let o = 0; o < data.length; o += 64) {
    const n = Math.min(64, data.length - o);
    block[0] = sum >> 8;
    block[1] = sum & 0xff;
    block.set(data.subarray(o, o + n), 2);
    sum = crc16(block, 0, n + 2);
  }
  return sum;
}

export function frame(type, seq, payload = new Uint8Array(0)) {
  if (payload.length > 196) throw new Error(L('trame trop longue'));
  const out = new Uint8Array(payload.length + 6);
  out[0] = 0xa5;
  out[1] = type;
  out[2] = seq & 0xff;
  out[3] = payload.length;
  out.set(payload, 4);
  const crc = crc16(out, 1, 4 + payload.length);
  out[4 + payload.length] = crc >> 8;
  out[5 + payload.length] = crc & 0xff;
  return out;
}

export function le32(v) {
  return Uint8Array.of(v & 0xff, (v >>> 8) & 0xff, (v >>> 16) & 0xff, (v >>> 24) & 0xff);
}
export function readLe32(b, at) {
  return (b[at] | (b[at + 1] << 8) | (b[at + 2] << 16) | (b[at + 3] << 24)) >>> 0;
}
export function concat(...parts) {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}

// Réassemble les réponses à partir des morceaux que le Bluetooth livre : une
// réponse peut arriver coupée en deux, ou collée à la suivante.
export class ReplyParser {
  constructor() { this.buf = new Uint8Array(0); }

  feed(chunk) {
    this.buf = concat(this.buf, chunk);
    const buf = this.buf;
    const out = [];
    let i = 0;
    while (i < buf.length) {
      if (buf[i] !== 0xa5) { i++; continue; }
      if (buf.length - i < 4) break;
      const t = buf[i + 1] & 0x7f;
      if (!((t >= 1 && t <= 5) || (t >= 0x10 && t <= 0x29))) { i++; continue; }
      const n = buf[i + 3];
      if (n > 196) { i++; continue; }
      if (buf.length - i < n + 6) break;
      const crc = crc16(buf, i + 1, i + 4 + n);
      if (crc === ((buf[i + 4 + n] << 8) | buf[i + 5 + n])) {
        out.push({ type: buf[i + 1], seq: buf[i + 2], payload: buf.slice(i + 4, i + 4 + n) });
        i += n + 6;
      } else i++;
    }
    this.buf = buf.slice(i);
    return out;
  }
}

export class LinkError extends Error {}

const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * Une conversation avec le poste, sur un transport qui sait écrire des
 * octets (`write`) et livre ce qu'il reçoit par `onData`.
 */
export class Session {
  constructor(link) {
    this.link = link;
    this.parser = new ReplyParser();
    this.pending = [];
    this.waiter = null;
    this.seq = 0;
    this.resent = 0;
    this.chain = Promise.resolve();
    link.onData = (chunk) => {
      for (const r of this.parser.feed(chunk)) this.pending.push(r);
      if (this.pending.length && this.waiter) { const w = this.waiter; this.waiter = null; w(); }
    };
  }

  /** Une seule opération à la fois sur la liaison (interrogation, transfert...). */
  exclusive(fn) {
    const run = this.chain.then(fn, fn);
    this.chain = run.catch(() => {});
    return run;
  }

  async nextReply(timeoutMs) {
    if (this.pending.length) return this.pending.shift();
    if (timeoutMs <= 0) return null;
    let timer;
    await new Promise((res) => { this.waiter = res; timer = setTimeout(res, timeoutMs); });
    clearTimeout(timer);
    this.waiter = null;
    return this.pending.length ? this.pending.shift() : null;
  }

  /** Envoie une trame jusqu'à recevoir sa réponse ; rend ses données. */
  async ask(type, payload = new Uint8Array(0), { timeout = 1500, tries = 6, anyType = false } = {}) {
    this.seq = (this.seq + 1) & 0xff;
    const f = frame(type, this.seq, payload);
    for (let k = 0; k < tries; k++) {
      await this.link.write(f);
      const deadline = now() + timeout;
      for (;;) {
        const left = deadline - now();
        if (left <= 0) break;
        const r = await this.nextReply(left);
        if (!r) break;
        if (r.type === (type | 0x80) && r.seq === this.seq) return r.payload;
        // à une interrogation, le poste répond aussi par ce qu'il avait en attente
        // (station, message, décodage) : même numéro, autre type
        if (anyType && r.seq === this.seq) return null;
      }
    }
    throw new LinkError(L('Le poste ne répond pas. Vérifiez que son Bluetooth est en service.'));
  }

  async abort() {
    try { await this.link.write(frame(T.ABORT, (this.seq + 1) & 0xff)); } catch { /* liaison fermée */ }
  }

  async hello() {
    const p = await this.ask(T.HELLO);
    if (p.length < 12) throw new LinkError(L('Réponse du poste incomplète.'));
    return { version: p[0], maxData: p[1], room: readLe32(p, 2), hasPicture: p[6] !== 0, format: p[7], length: readLe32(p, 8) };
  }

  /** L'état du poste (réponse à une interrogation vide), ou null s'il avait autre chose à dire. */
  async poll() {
    const p = await this.ask(T.POLL, new Uint8Array(0), { timeout: 1200, tries: 2, anyType: true });
    if (!p || p.length < 10) return null;
    const i16 = (a) => ((p[a] | (p[a + 1] << 8)) << 16) >> 16;
    return {
      freqHz: readLe32(p, 0),
      rssi: i16(4),
      kind: p[6],
      model: p.length >= 12 ? p[11] : 1,
      ssb: p.length >= 13 ? p[12] : -1,
      sats: p.length >= 18 ? p[13] : -1,
      satMade: p.length >= 18 ? readLe32(p, 14) : 0,
    };
  }

  /** Interroge jusqu'à obtenir l'état (le poste vide d'abord sa file de stations et de messages). */
  async status(max = 12) {
    for (let k = 0; k < max; k++) {
      const s = await this.poll();
      if (s) return s;
    }
    return null;
  }

  async setTime(seconds = Math.floor(Date.now() / 1000)) {
    try { await this.ask(T.TIMESET, le32(seconds), { tries: 2 }); } catch { /* firmware sans horloge par la liaison */ }
  }

  /**
   * Envoi d'un fichier (photo, patch SSB, table des satellites) : BEGIN (le
   * poste efface la place), les blocs DATA, puis END (le poste vérifie tout).
   * Les blocs partent en avance sur leurs accusés, quelques-uns à la fois ;
   * le poste ne les prend que dans l'ordre : s'il annonce une autre position,
   * ou ne dit plus rien, on repart de la dernière position confirmée.
   */
  async send(data, format, info, { kind = 'picture', onProgress = () => {}, signal = null,
    window = 4, slowMs = 30000, silenceMs = 2000, lostMs = 500 } = {}) {
    const fail = (st) => { const s = statusText(st, kind); return new LinkError(s[0].toUpperCase() + s.slice(1) + '.'); };
    if (!data.length) throw new LinkError(L('Rien à envoyer.'));
    if (data.length > info.room)
      throw new LinkError(L`Trop grand : ${Math.ceil(data.length / 1024)} Ko pour ${Math.floor(info.room / 1024)} Ko dans le poste.`);
    const maxData = Math.min(192, Math.max(16, info.maxData));
    this.resent = 0;

    const crc = pictureCrc(data);
    const begin = concat(Uint8Array.of(format), le32(data.length), Uint8Array.of(crc & 0xff, crc >> 8));
    let st = (await this.ask(T.BEGIN, begin, { timeout: slowMs, tries: 2 }))[0];
    if (st !== ST.OK) throw fail(st);

    let acked = 0, sent = 0, last = now(), silences = 0;
    while (acked < data.length) {
      if (signal && signal.aborted) { await this.abort(); throw new LinkError(L('Envoi annulé.')); }
      while (sent < data.length && sent - acked < window * maxData) {
        const n = Math.min(maxData, data.length - sent);
        this.seq = (this.seq + 1) & 0xff;
        await this.link.write(frame(T.DATA, this.seq, concat(le32(sent), data.subarray(sent, sent + n))));
        sent += n;
      }
      const r = await this.nextReply(200);
      const t = now();
      if (!r) {
        if (t - last > silenceMs) {
          if (++silences > 8) throw new LinkError(L('La liaison avec le poste est coupée.'));
          sent = acked;
          last = t;
          this.resent++;
        }
        continue;
      }
      if (r.type !== (T.DATA | 0x80) || r.payload.length < 5) continue;
      st = r.payload[0];
      const next = readLe32(r.payload, 1);
      if (st !== ST.OK && st !== ST.BADREQ) throw fail(st);
      if (next > acked) {
        acked = next;
        last = t;
        silences = 0;
        onProgress(acked, data.length);
      } else if (st === ST.BADREQ && sent > next && t - last > lostMs) {
        sent = next;
        last = t;
        this.resent++;
      }
    }
    this.pending.length = 0;

    st = (await this.ask(T.END, new Uint8Array(0), { timeout: slowMs, tries: 2 }))[0];
    if (st !== ST.OK) throw fail(st);
  }
}

export { sleep };
