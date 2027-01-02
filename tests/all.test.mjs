import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { T, ST, FORMAT, frame, crc16, pictureCrc, ReplyParser, Session, le32, readLe32, concat } from '../js/proto.js';
import { crcCcitt, rd55Flash, rd55Check, rt950Flash, rt950Packet, rm08Flash, rm08Frame, rm08Check, FlashError } from '../js/flash.js';
import * as ch from '../js/channels.js';
import * as ssb from '../js/ssb.js';
import * as sat from '../js/sat.js';
import { webcrypto } from 'node:crypto';
if (!globalThis.crypto) globalThis.crypto = webcrypto;

const root = new URL('..', import.meta.url).pathname;
const manifest = existsSync(root + 'firmware/manifest.json')
  ? JSON.parse(readFileSync(root + 'firmware/manifest.json', 'utf8')) : null;
const fw = (id, role = 'firmware') => {
  const f = manifest.radios[id].releases[0].files.find((x) => x.role === role);
  return new Uint8Array(readFileSync(root + f.path));
};
const needFw = { skip: manifest ? false : 'lancer « npm run sync » pour avoir les firmwares' };
const ascii = (s) => Uint8Array.from(s, (c) => c.charCodeAt(0));
const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);

// Un tuyau d'octets entre le code de flash et un faux chargeur.
function pipe() {
  const mk = () => ({ buf: [], wake: null });
  const a = mk(), b = mk();
  const end = (rx, tx) => ({
    async write(d) { for (const x of d) tx.buf.push(x); if (tx.wake) { const w = tx.wake; tx.wake = null; w(); } },
    async read(n, ms) {
      const until = Date.now() + ms;
      while (rx.buf.length < n) {
        const left = until - Date.now();
        if (left <= 0) break;
        let t;
        await new Promise((r) => { rx.wake = r; t = setTimeout(r, left); });
        clearTimeout(t);
      }
      return Uint8Array.from(rx.buf.splice(0, Math.min(n, rx.buf.length)));
    },
    async flush() { rx.buf.length = 0; },
  });
  return [end(a, b), end(b, a)];
}

test('CRC : valeur de référence XMODEM', () => {
  assert.equal(crc16(ascii('123456789')), 0x31c3);
  assert.equal(crcCcitt(ascii('123456789')), 0x31c3);
});

test('trame de liaison et réassemblage', () => {
  const f = frame(T.CHREAD, 7, Uint8Array.of(3, 0));
  assert.deepEqual([...f.subarray(0, 6)], [0xa5, 0x21, 7, 2, 3, 0]);
  const p = new ReplyParser();
  const r1 = frame(T.HELLO | 0x80, 1, new Uint8Array(12)), r2 = frame(T.POLL | 0x80, 2, new Uint8Array(19));
  const all = concat(Uint8Array.of(0, 0xa5, 9), r1, r2);
  const got = [];
  for (let i = 0; i < all.length; i += 5) got.push(...p.feed(all.subarray(i, i + 5)));
  assert.equal(got.length, 2);
  assert.equal(got[1].payload.length, 19);
});

test('RD-55 : flash complet contre un faux chargeur', needFw, async () => {
  const data = fw('rd55');
  assert.match(rd55Check(data).text, /BF_5RH/);
  const [io, dev] = pipe();
  const image = [];
  let sumOk = false, nak = 1;
  const boot = (async () => {
    const rd = async (n) => { let b = new Uint8Array(0); while (b.length < n) b = concat(b, await dev.read(n - b.length, 5000)); return b; };
    assert.ok(same(await rd(8), ascii('DOWNLOAD')));
    await dev.write(ascii('V2_00_00'));
    assert.equal((await rd(1))[0], 0x41); await dev.write(ascii('A'));
    assert.equal((await rd(16))[5], 0x47); await dev.write(ascii('A'));
    assert.ok(same(await rd(8), ascii('PROGRAM1'))); await dev.write(ascii('A'));
    const size = data.length - 0x50;
    let raw = 0;
    for (;;) {
      const head = await rd(5);
      if (same(head.subarray(0, 3), ascii('END'))) {
        const tail = await rd(4);
        sumOk = (((tail[0] << 24) | (tail[1] << 16) | (tail[2] << 8) | tail[3]) >>> 0) === raw;
        await dev.write(ascii('A'));
        return;
      }
      const off = ((head[0] << 24) | (head[1] << 16) | (head[2] << 8) | head[3]) >>> 0;
      const chunk = await rd(Math.min(1024, size - off));
      if (off === 3072 && nak-- > 0) { await dev.write(ascii('N')); continue; }   // un bloc refusé une fois
      assert.equal(off, image.length);
      for (const x of chunk) { raw = (raw + x) >>> 0; image.push(x); }
      await dev.write(ascii('A'));
    }
  })();
  let last = 0;
  await rd55Flash(io, data, { onProgress: (d) => { last = d; } });
  await boot;
  assert.ok(sumOk);
  assert.equal(last, data.length - 0x50);
  assert.ok(same(Uint8Array.from(image), data.subarray(0x50)));
});

test('RD-55 : fichier étranger refusé, poste muet signalé', needFw, async () => {
  assert.throws(() => rd55Check(fw('rt950')), FlashError);
  const io = { write: async () => {}, read: async (n, ms) => { await new Promise((r) => setTimeout(r, Math.min(ms, 5))); return new Uint8Array(0); }, flush: async () => {} };
  const real = Date.now; let t = real();
  Date.now = () => (t += 300);          // le temps passe vite
  try { await assert.rejects(rd55Flash(io, fw('rd55')), /ne répond pas/); } finally { Date.now = real; }
});

async function fakeRt950(dev, { viaFirmware }) {
  const image = [];
  const rd = async (n) => { let b = new Uint8Array(0); while (b.length < n) b = concat(b, await dev.read(n - b.length, 5000)); return b; };
  const reply = (cmd, res) => dev.write(rt950Packet(cmd, res).map((x, i, a) => x));
  if (viaFirmware) {
    assert.ok(same(await rd(14), ascii('PROGRAMBT9000U'))); await dev.write(Uint8Array.of(6));
    assert.ok(same(await rd(6), ascii('UPDATE'))); await dev.write(Uint8Array.of(6));
    await new Promise((r) => setTimeout(r, 120));      // le redémarrage : les sondes d'avant sont perdues
    await dev.flush();
  }
  let total = -1, model = null;
  for (;;) {
    let b = await rd(1);
    if (b[0] !== 0xaa) continue;
    const h = await rd(5);
    const len = (h[3] << 8) | h[4];
    const d = await rd(len);
    const tail = await rd(3);
    assert.equal(tail[2], 0x55);
    assert.equal(crcCcitt(concat(h, d)), (tail[0] << 8) | tail[1]);
    const cmd = h[0], arg = (h[1] << 8) | h[2];
    if (cmd === 0x42) await reply(cmd, 0xe5);
    else if (cmd === 0x0a) { assert.ok(same(d, ascii('BOOTLOADER_V3'))); await reply(cmd, 6); }
    else if (cmd === 0x02) { model = d; await reply(cmd, 6); }
    else if (cmd === 0x04) { total = ((d[0] << 8) | d[1]) + 1; await reply(cmd, 6); }
    else if (cmd === 0x03) { assert.equal(arg * 1024, image.length); assert.equal(len, 1024); for (const x of d) image.push(x); await reply(cmd, 6); }
    else if (cmd === 0x45) { await reply(cmd, 6); return { image: Uint8Array.from(image), total, model }; }
  }
}

for (const viaFirmware of [true, false]) {
  test(`RT-950 : flash complet (${viaFirmware ? 'demande au firmware' : 'chargeur direct'})`, needFw, async () => {
    const data = fw('rt950');
    const [io, dev] = pipe();
    const boot = fakeRt950(dev, { viaFirmware });
    await rt950Flash(io, data, { direct: !viaFirmware });
    const r = await boot;
    assert.equal(r.total, Math.ceil(data.length / 1024));
    assert.ok(same(r.model, data.subarray(0x3e0, 0x400)));
    assert.ok(same(r.image.subarray(0, data.length), data));
  });
}

test('RT-950 : le .BTF du RM-08 ou un .dat sont refusés', needFw, async () => {
  const [io] = pipe();
  await assert.rejects(rt950Flash(io, fw('rm08')), FlashError);
  await assert.rejects(rt950Flash(io, fw('rd55')), FlashError);
});

test('RM-08 : trame identique à celle de l\'outil de référence', () => {
  // rm08_flash.py : frame(0x01, 0, b"BOOTLOADER")
  const f = rm08Frame(0x01, 0, ascii('BOOTLOADER'));
  assert.equal(f.length, 64);
  assert.deepEqual([...f.subarray(0, 5)], [0xf0, 15, 0x01, 0, 0]);
  const body = f.subarray(2, 15);
  assert.equal((f[15] << 8) | f[16], crcCcitt(body));
  assert.ok(f.subarray(17).every((x) => x === 0xff));
});

test('RM-08 : flash complet contre un faux chargeur, image de retour comprise', needFw, async () => {
  // l'image de retour : en deux temps (return) ou le firmware Radtel en un seul fichier (stock)
  const has = (role) => manifest.radios.rm08.releases[0].files.some((x) => x.role === role);
  const roles = ['firmware', 'return', 'stock'].filter(has);
  assert.ok(roles.includes('firmware') && roles.length >= 2, 'firmware et retour usine');
  for (const role of roles) {
    const data = fw('rm08', role);
    rm08Check(data);
    const image = [];
    let total = 0, ended = false, drop = 1;
    const queue = [];
    const io = {
      async send(f) {
        assert.equal(f.length, 64);
        const n = f[1];
        assert.equal(crcCcitt(f.subarray(2, n)), (f[n] << 8) | f[n + 1]);
        const cmd = f[2], arg = (f[3] << 8) | f[4], d = f.subarray(5, n);
        if (cmd === 0x03 && arg === 5 && drop-- > 0) return;       // une réponse perdue : le paquet est renvoyé
        if (cmd === 0x01) assert.ok(same(d, ascii('BOOTLOADER')));
        if (cmd === 0x04) total = (d[0] << 8) | d[1];
        if (cmd === 0x03) { assert.equal(d.length, 56); if (arg * 56 === image.length) for (const x of d) image.push(x); }
        if (cmd === 0x45) ended = true;
        const r = new Uint8Array(64).fill(0xff);
        r.set(rm08Frame(cmd, 0x06).subarray(0, 7));
        queue.push(r);
      },
      async recv(ms) { if (queue.length) return queue.shift(); await new Promise((r) => setTimeout(r, Math.min(ms, 3))); return null; },
    };
    const real = Date.now; let t = real();
    Date.now = () => (t += 700);
    try { await rm08Flash(io, data); } finally { Date.now = real; }
    assert.ok(ended);
    assert.equal(total, Math.ceil(data.length / 56));
    assert.ok(same(Uint8Array.from(image).subarray(0, data.length), data));
  }
});

test('RM-08 : image non chiffrée et fichier d\'un autre poste refusés', needFw, () => {
  assert.throws(() => rm08Check(fw('rt950')), FlashError);
  const clear = ssb.binxImage(fw('rm08'));      // la même image, déchiffrée
  assert.throws(() => rm08Check(clear), /NON chiffrée/);
});

// Un faux poste : prend BEGIN / DATA / END comme le firmware, perd des trames.
function fakeRadio({ loss = 0, room = 200000 } = {}) {
  const parser = new ReplyParser();
  const st = { data: null, next: 0, len: 0, crc: 0, format: 0, done: false, chans: [], serial: 0, n: 0 };
  const link = { onData: () => {}, async write(bytes) {
    // les trames du protocole de l'appli ont le bit 7 à 0 : le réassembleur sert dans les deux sens
    for (const r of parser.feed(bytes)) {
      if (loss && ++st.n % loss === 0) continue;
      const reply = (p) => setTimeout(() => link.onData(frame(r.type | 0x80, r.seq, p)), 0);
      const p = r.payload;
      if (r.type === T.HELLO) reply(concat(Uint8Array.of(2, 192), le32(room), Uint8Array.of(0, 0), le32(0)));
      else if (r.type === T.BEGIN) { st.format = p[0]; st.len = readLe32(p, 1); st.crc = p[5] | (p[6] << 8); st.data = new Uint8Array(st.len); st.next = 0; reply(Uint8Array.of(ST.OK)); }
      else if (r.type === T.DATA) {
        const off = readLe32(p, 0);
        if (off === st.next) { st.data.set(p.subarray(4), off); st.next += p.length - 4; reply(concat(Uint8Array.of(ST.OK), le32(st.next))); }
        else reply(concat(Uint8Array.of(ST.BADREQ), le32(st.next)));
      } else if (r.type === T.END) { st.done = st.next === st.len && pictureCrc(st.data) === st.crc; reply(Uint8Array.of(st.done ? ST.OK : ST.CHECKSUM)); }
      else if (r.type === T.POLL && st.queued-- > 0) setTimeout(() => link.onData(frame(0x95, r.seq, new Uint8Array(35))), 0);   // une station en attente
      else if (r.type === T.POLL) { const s = new Uint8Array(19); s.set(le32(145500000)); s[11] = 4; s[12] = 1; s[13] = 7; reply(s); }
      else if (r.type === T.CHLIST) reply(Uint8Array.of(st.chans.length, 0, 200, 0, 0, st.serial));
      else if (r.type === T.CHREAD) {
        const pos = p[0] | (p[1] << 8);
        reply(st.chans[pos] ? concat(Uint8Array.of(0, p[0], p[1]), st.chans[pos]) : Uint8Array.of(ST.BADREQ, p[0], p[1]));
      } else if (r.type === T.CHWRITE) {
        const pos = p[0] | (p[1] << 8);
        reply(Uint8Array.of(0));
        setTimeout(() => { if (pos === 0xffff) st.chans.push(p.slice(2)); else st.chans[pos] = p.slice(2); st.serial++; }, 30);
      } else if (r.type === T.CHDEL) { reply(Uint8Array.of(0)); setTimeout(() => { st.chans.splice(p[0] | (p[1] << 8), 1); st.serial++; }, 30); }
    }
  } };
  return { link, st };
}

test('transfert : arrive intact, même en perdant une trame sur sept', async () => {
  const data = Uint8Array.from({ length: 30011 }, (_, i) => (i * 31 + (i >> 7)) & 0xff);
  for (const loss of [0, 7]) {
    const { link, st } = fakeRadio({ loss });
    const s = new Session(link);
    const info = await s.hello();
    assert.equal(info.maxData, 192);
    let seen = 0;
    await s.send(data, FORMAT.JPEG, info, { onProgress: (a) => { seen = a; }, silenceMs: 300, lostMs: 50 });
    assert.ok(st.done);
    assert.equal(seen, data.length);
    assert.ok(same(st.data, data));
    if (loss) assert.ok(s.resent > 0);
  }
});

test('transfert : trop grand pour le poste', async () => {
  const { link } = fakeRadio({ room: 1000 });
  const s = new Session(link);
  await assert.rejects(s.send(new Uint8Array(2000), FORMAT.JPEG, await s.hello()), /Trop grand/);
});

test('état du poste', async () => {
  const radio = fakeRadio();
  radio.st.queued = 3;          // le poste vide d'abord sa file : trois réponses d'un autre type
  const s = new Session(radio.link);
  const t0 = Date.now();
  const st = await s.status();
  assert.deepEqual([st.freqHz, st.model, st.ssb, st.sats], [145500000, 4, 1, 7]);
  assert.ok(Date.now() - t0 < 500, 'une réponse d\'un autre type ne doit pas coûter un délai');
});

test('canaux : aller-retour, écriture, suppression', async () => {
  const c = { ...ch.blank(), name: 'F1ZRE Laon', rxHz: 430325000, txHz: 439725000, powerMw: 5000, wide: false, scan: true,
    txTone: ch.toneIndex('71,9'), txDcs: 0, lat: 49.5641, lon: 3.6199 };
  const back = ch.parse(3, ch.wire(c));
  assert.deepEqual({ ...back, pos: ch.NEW }, { ...c, lat: 49.5641, lon: 3.6199 });
  assert.equal(ch.CTCSS[c.txTone], 719);

  const { link, st } = fakeRadio();
  const s = new Session(link);
  await ch.write(s, c);
  await ch.write(s, { ...c, name: 'Second', rxOnly: true });
  let all = await ch.readAll(s);
  assert.equal(all.count, 2);
  assert.equal(all.items[1].name, 'Second');
  assert.equal(all.items[1].rxOnly, true);
  await ch.remove(s, 0);
  all = await ch.readAll(s);
  assert.deepEqual(all.items.map((x) => x.name), ['Second']);
  assert.equal(st.serial, 3);
});

test('canaux : CSV et locator', () => {
  const a = { ...ch.blank(), name: 'R;1 "test"', rxHz: 145612500, txHz: 145012500, rxTone: 12, txTone: 12, am: false, lat: 48.8566, lon: 2.3522 };
  const b = { ...ch.blank(), name: 'LFPG TWR', rxHz: 118650000, txHz: 118650000, am: true, rxOnly: true, scan: true };
  const [x, y] = ch.fromCsv(ch.toCsv([a, b]));
  assert.deepEqual(x, a);
  assert.deepEqual(y, b);
  assert.equal(ch.locatorOf(48.8566, 2.3522), 'JN18EU');
  const p = ch.locatorParse('jn18eu');
  assert.equal(ch.locatorOf(p.lat, p.lon), 'JN18EU');
  assert.equal(ch.locatorParse('ZZ99'), null);
  // virgules et virgule décimale d'un tableur
  assert.equal(ch.fromCsv('nom,rx_mhz,tx_mhz\nA,"145,500","144,900"\n')[0].txHz, 144900000);
});

test('patch SSB : chiffrements .binX et .BTF réversibles, patch retrouvé', async () => {
  // un faux patch de la bonne forme, caché dans une image
  const patch = new Uint8Array(ssb.LEN);
  for (let i = 0; i < patch.length; i++) patch[i] = i % 8 === 0 ? (i === 0 ? 0x15 : 0x15 + ((i >> 3) & 1)) : (i * 7) & 0xff;
  const sha = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', patch)), (x) => x.toString(16).padStart(2, '0')).join('');
  const img = Uint8Array.from({ length: 0x20000 }, (_, i) => (i * 13 + 5) & 0xff);
  img.set(patch, 0x9000);
  assert.ok(same(await ssb.extract(img, ssb.LEN, sha), patch));
  const binx = ssb.binxImage(img);
  assert.ok(!same(binx, img));
  assert.ok(same(await ssb.extract(binx, ssb.LEN, sha), patch));
  // .BTF : 1 Ko en clair, bloc de clé, puis le reste chiffré
  const key = ascii('SARSAT-RT950-260');
  const ek = ssb.expandKey(key);
  const btf = new Uint8Array(img.length + 0x400);
  btf.set(img.subarray(0, 0x400)); btf.set(key, 0x400); btf.set(img.subarray(0x400), 0x800);
  for (let i = 0x800; i < btf.length; i++) { const b = btf[i]; if (b === 0 || b === 0xff) continue; const v = b ^ ek[i % 128]; if (v === 0 || v === 0xff) continue; btf[i] = v; }
  assert.ok(same(ssb.btfImage(btf), img));
  assert.ok(same(await ssb.extract(btf, ssb.LEN, sha), patch));
  assert.equal(await ssb.extract(Uint8Array.from({ length: 0x20000 }, (_, i) => i & 0xff)), null);
});

test('patch SSB : le .BTF de nos releases se déchiffre en image valide', needFw, () => {
  const img = ssb.btfImage(fw('rt950'));
  assert.equal(String.fromCharCode(...img.subarray(0x7e0, 0x7e6)), 'RT-950');
});

const ISS = ['ISS (ZARYA)', '1 25544U 98067A   26352.51782528  .00010102  00000-0  18512-3 0  9992',
  '2 25544  51.6328 113.2415 0003186 281.4213  78.6405 15.49624553543521'];
function fix(l) {      // recalcule la somme de contrôle de la ligne
  let s = 0;
  for (const c of l.slice(0, 68)) s += c >= '0' && c <= '9' ? +c : c === '-' ? 1 : 0;
  return l.slice(0, 68) + (s % 10);
}

test('satellites : éléments, choix des émetteurs, table du poste', () => {
  const l1 = fix(ISS[1]), l2 = fix(ISS[2]);
  const [t] = sat.parseTle([ISS[0], l1, l2, 'bruit'].join('\n'));
  assert.equal(t.norad, 25544);
  const e = sat.elements(l1, l2);
  assert.ok(Math.abs(e.epoch - (Date.UTC(2026, 0, 1) / 1000 + 351.51782528 * 86400)) < 1e-3);
  assert.ok(Math.abs(e.bstar - 0.18512e-3) < 1e-12);
  assert.equal(e.meanMotion, 15.49624553);
  assert.equal(sat.noradOf('A0741'), 100741);

  const tx = (o) => ({ norad_cat_id: 25544, alive: true, status: 'active', service: 'Amateur', ...o });
  const { txs, amateur } = sat.parseSatnogs([
    tx({ downlink_low: 437800000, uplink_low: 145990000, mode: 'FM', description: 'Mode V/U FM voice repeater CTCSS 67.0 Hz' }),
    tx({ downlink_low: 145825000, uplink_low: 145825000, mode: 'AFSK', baud: 1200, description: 'APRS digipeater' }),
    tx({ downlink_low: 145800000, mode: 'SSTV', description: 'SSTV events' }),
    tx({ downlink_low: 145800000, mode: 'FM', description: 'Mode V crew voice', uplink_low: 144490000 }),
    tx({ downlink_low: 437550000, mode: 'GMSK', baud: 9600, description: 'telemetry' }),
    tx({ downlink_low: 2400000000, mode: 'FM', description: 'hors bande' }),
    tx({ downlink_low: 436000000, mode: 'BPSK', baud: 1200, description: 'x', status: 'inactive' }),
  ]);
  const l = txs.get(25544);
  assert.equal(l.length, 4);      // SSTV et voix de l'équipage : même fréquence, même mode, un seul
  assert.ok(amateur.has(25544));
  assert.deepEqual(l[0], { d: 437800000, u: 145990000, c: 670, m: 0, n: false, l: 'V/U relais', x: 0 });
  assert.equal(l[1].x, sat.DEC.APRS);
  assert.ok(sat.workable(l));
  const keep = sat.pick(l);
  assert.equal(keep.length, 4);

  const table = sat.build([{ short: 'ISS', norad: 25544, l1, l2, txs: keep.map((i) => l[i]) }], 1766000000);
  assert.equal(table.length, 16 + 168);
  const v = new DataView(table.buffer);
  assert.equal(String.fromCharCode(...table.subarray(0, 4)), 'SATS');
  assert.deepEqual([table[4], table[5], v.getUint16(6, true), v.getUint32(8, true)], [1, 1, 168, 1766000000]);
  assert.equal(v.getUint32(16 + 16, true), 25544);
  assert.equal(v.getFloat64(16 + 32, true), 15.49624553);
  assert.equal(table[16 + 64], 4);
  assert.equal(v.getUint32(16 + 72, true), 437800000);
  assert.equal(v.getUint16(16 + 72 + 8, true), 670);
  assert.equal(String.fromCharCode(...table.subarray(16 + 72 + 12, 16 + 72 + 22)), 'V/U relais');
});

test('satellites : le catalogue du site est exploitable', { skip: existsSync(root + 'data/sats.json') ? false : 'pas de data/sats.json' }, () => {
  const { sats } = JSON.parse(readFileSync(root + 'data/sats.json', 'utf8'));
  const iss = sats.find((s) => s.norad === 25544);
  assert.equal(iss.short, 'ISS');
  assert.ok(sat.workable(iss.tx));
  const sel = sats.filter((s) => sat.workable(s.tx)).map((s) => ({ ...s, txs: sat.pick(s.tx).map((i) => s.tx[i]) }));
  assert.ok(sel.length >= 5);
  assert.equal(sat.build(sel, 1).length, 16 + 168 * Math.min(64, sel.length));
});

test('compteur : clés admises, origine, cumul', async () => {
  const worker = (await import('../worker/counter.js')).default;
  const kv = new Map();
  const env = { COUNTS: { get: async (k) => kv.get(k) ?? null, put: async (k, v) => { kv.set(k, v); } } };
  const call = async (method, path, origin = 'https://f4dvk.github.io') => {
    const r = await worker.fetch(new Request('https://c.example' + path, { method, headers: origin ? { Origin: origin } : {} }), env);
    return { status: r.status, cors: r.headers.get('Access-Control-Allow-Origin'), body: r.status === 204 ? null : await r.json() };
  };
  assert.deepEqual((await call('GET', '/')).body, { counts: {} });
  await call('POST', '/?k=flash/rt950/ok');
  await call('POST', '/?k=flash/rt950/ok');
  const r = await call('POST', '/?k=liaison/rm08/bluetooth');
  assert.deepEqual(r.body.counts, { 'flash/rt950/ok': 2, 'liaison/rm08/bluetooth': 1 });
  assert.equal(r.cors, 'https://f4dvk.github.io');
  assert.equal((await call('POST', '/?k=appli/telechargement')).status, 200);
  assert.equal((await call('POST', '/?k=flash/autre/ok')).status, 400);
  assert.equal((await call('POST', '/?k=__proto__')).status, 400);
  assert.equal((await call('POST', '/?k=visite', 'https://ailleurs.example')).status, 403);
  assert.equal((await call('POST', '/?k=visite', 'http://localhost:8950')).status, 403);      // les essais ne comptent pas
  assert.equal((await call('GET', '/', 'http://localhost:8950')).cors, 'http://localhost:8950');
  assert.equal((await call('OPTIONS', '/')).status, 204);
  assert.deepEqual((await call('GET', '/')).body.counts, { 'flash/rt950/ok': 2, 'liaison/rm08/bluetooth': 1, 'appli/telechargement': 1 });
});

// ---- deux langues ------------------------------------------------------------------------------

test('anglais : chaque texte du code et de la page a sa traduction', async () => {
  const { EN, EN_HTML, SAME } = await import('../js/en.js');
  const { jsKeys, htmlKeys } = await import('../tools/i18n-keys.mjs');
  const radios = JSON.parse(readFileSync(root + 'radios.json', 'utf8'));
  const labels = Object.values(radios).flatMap((r) => r.files.map((f) => f.label));
  const js = await jsKeys(), html = await htmlKeys();
  assert.ok(js.length > 200 && html.length > 100, 'extraction des textes');
  assert.deepEqual([...js, ...labels].filter((k) => !(k in EN) && !SAME.includes(k)), [], 'textes du code sans traduction');
  assert.deepEqual(html.filter((k) => !(k in EN_HTML) && !SAME.includes(k)), [], 'textes de la page sans traduction');
  // une traduction place chaque valeur du gabarit français
  for (const [k, v] of Object.entries(EN)) {
    assert.equal(new Set(v.match(/\{\d\}/g) || []).size, (k.match(/\{\}/g) || []).length, k);
  }
});

test('L : texte simple et gabarit, en français hors navigateur', async () => {
  const { L, LANG, dec } = await import('../js/i18n.js');
  assert.equal(LANG, 'fr');
  assert.equal(L('Fichier'), 'Fichier');
  assert.equal(L`canal ${3} sur ${200}`, 'canal 3 sur 200');
  assert.equal(dec('12.5'), '12,5');
});

test('notes de version : le français, puis l\'anglais après la marque', async () => {
  const { splitNotes } = await import('../tools/notes.mjs');
  assert.deepEqual(splitNotes('## Scan\n\n- vite\n\n---\n\nEssais : faits.\n\n---\n\n<!-- en -->\n## English\n\n## Scan\n\n- fast\n'),
    { notes: '## Scan\n\n- vite\n\n---\n\nEssais : faits.', notes_en: '## Scan\n\n- fast' });
  assert.deepEqual(splitNotes('Une note d\'avant.\n'), { notes: 'Une note d\'avant.' });
});
