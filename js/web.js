// Les trois portes du navigateur vers les postes : port série (câble de
// programmation), USB HID (chargeur du RM-08) et Bluetooth (liaison des
// postes, service FFE0).

import { L } from './i18n.js';
import { T, frame, ReplyParser, LinkError, sleep } from './proto.js';
import { RM08_USB, FlashError } from './flash.js';

export const support = {
  serial: typeof navigator !== 'undefined' && 'serial' in navigator,
  hid: typeof navigator !== 'undefined' && 'hid' in navigator,
  bluetooth: typeof navigator !== 'undefined' && 'bluetooth' in navigator,
};

// ---- port série ------------------------------------------------------------------

export class SerialIO {
  static async open() {
    const port = await navigator.serial.requestPort();
    await port.open({ baudRate: 115200, dataBits: 8, stopBits: 1, parity: 'none', bufferSize: 8192 });
    try { await port.setSignals({ dataTerminalReady: true, requestToSend: true }); } catch { /* adaptateur sans lignes de contrôle */ }
    const io = new SerialIO(port);
    await sleep(200);
    await io.flush();
    return io;
  }

  constructor(port) {
    this.port = port;
    this.buf = [];
    this.have = 0;
    this.wake = null;
    this.dead = null;
    this.reader = port.readable.getReader();
    this.writer = port.writable.getWriter();
    this.pump();
  }

  async pump() {
    try {
      for (;;) {
        const { value, done } = await this.reader.read();
        if (done) break;
        if (value && value.length) { this.buf.push(value); this.have += value.length; }
        if (this.wake) { const w = this.wake; this.wake = null; w(); }
      }
    } catch (e) {
      this.dead = e;
      if (this.wake) { const w = this.wake; this.wake = null; w(); }
    }
  }

  async write(bytes) { await this.writer.write(bytes); }

  async read(n, timeoutMs) {
    const end = Date.now() + timeoutMs;
    while (this.have < n) {
      if (this.dead) throw new FlashError(L('Le port série s\'est fermé (câble débranché ?).'));
      const left = end - Date.now();
      if (left <= 0) break;
      let timer;
      await new Promise((res) => { this.wake = res; timer = setTimeout(res, left); });
      clearTimeout(timer);
      this.wake = null;
    }
    const take = Math.min(n, this.have);
    const out = new Uint8Array(take);
    let o = 0;
    while (o < take) {
      const head = this.buf[0];
      const k = Math.min(head.length, take - o);
      out.set(head.subarray(0, k), o);
      o += k;
      if (k === head.length) this.buf.shift(); else this.buf[0] = head.subarray(k);
    }
    this.have -= take;
    return out;
  }

  async flush() { this.buf = []; this.have = 0; }

  async close() {
    try { await this.reader.cancel(); } catch { /* déjà fermé */ }
    try { this.reader.releaseLock(); } catch { /* idem */ }
    try { this.writer.releaseLock(); } catch { /* idem */ }
    try { await this.port.close(); } catch { /* idem */ }
  }
}

/** La liaison des réglages par le câble de programmation : les mêmes trames que par Bluetooth. */
export class SerialLink {
  static async open({ onClose = () => {} } = {}) {
    const port = await navigator.serial.requestPort();
    await port.open({ baudRate: 115200, dataBits: 8, stopBits: 1, parity: 'none', bufferSize: 8192 });
    try { await port.setSignals({ dataTerminalReady: true, requestToSend: true }); } catch { /* adaptateur sans lignes de contrôle */ }
    return new SerialLink(port, onClose);
  }

  constructor(port, onClose) {
    this.port = port;
    this.name = 'poste';
    this.cable = true;
    this.onData = () => {};
    this.closed = false;
    this.reader = port.readable.getReader();
    this.writer = port.writable.getWriter();
    (async () => {
      try {
        for (;;) {
          const { value, done } = await this.reader.read();
          if (done) break;
          if (value && value.length) this.onData(value);
        }
      } catch { /* câble débranché */ }
      if (!this.closed) { this.closed = true; onClose(); }
    })();
  }

  async write(bytes) {
    if (this.closed) throw new LinkError(L('Le câble a été débranché.'));
    await this.writer.write(bytes);
  }

  async close() {
    this.closed = true;
    try { await this.reader.cancel(); } catch { /* déjà fermé */ }
    try { this.reader.releaseLock(); } catch { /* idem */ }
    try { this.writer.releaseLock(); } catch { /* idem */ }
    try { await this.port.close(); } catch { /* idem */ }
  }
}

// ---- USB HID -----------------------------------------------------------------------

export class HidIO {
  static async open() {
    const list = await navigator.hid.requestDevice({ filters: [RM08_USB] });
    const dev = list[0];
    if (!dev) throw new FlashError(L('Aucun poste choisi.'));
    // le chargeur se présente « KD32 Custm HID », le firmware « Custm HID »
    if (dev.productName && !/KD32/i.test(dev.productName))
      throw new FlashError(L`Ce périphérique (« ${dev.productName} ») est le poste allumé normalement, pas son chargeur. Éteindre, tenir EXIT + BAND, allumer.`);
    if (!dev.opened) await dev.open();
    return new HidIO(dev);
  }

  constructor(dev) {
    this.dev = dev;
    this.queue = [];
    this.wake = null;
    this.onReport = (e) => {
      const d = new Uint8Array(e.data.buffer, e.data.byteOffset, e.data.byteLength);
      // rapports numérotés : le navigateur retire le numéro (0xF0, le premier
      // octet de la trame), il est remis en tête
      if (e.reportId) {
        const f = new Uint8Array(d.length + 1);
        f[0] = e.reportId;
        f.set(d, 1);
        this.queue.push(f);
      } else this.queue.push(d);
      if (this.wake) { const w = this.wake; this.wake = null; w(); }
    };
    dev.addEventListener('inputreport', this.onReport);
  }

  // Le chargeur du RM-08 utilise des rapports HID numérotés : le premier octet
  // de la trame (0xF0) EST le numéro du rapport, les 63 suivants ses données.
  // L'envoyer en rapport 0 avec les 64 octets échouait (« Failed to write the
  // report », 20/12/2026) ; sous Linux, hidraw fait cette lecture tout seul.
  // Le descripteur du périphérique dit lequel des deux cas s'applique.
  numbered(id) {
    if (this._ids === undefined) {
      this._ids = new Set();
      const walk = (c) => {
        for (const r of c.outputReports || []) this._ids.add(r.reportId);
        for (const k of c.children || []) walk(k);
      };
      for (const c of this.dev.collections || []) walk(c);
    }
    // descripteur illisible : la trame commence par 0xF0, le numéro attendu
    if (this._ids.size === 0) return true;
    return this._ids.has(id);
  }

  async send(f) {
    if (f[0] !== 0 && this.numbered(f[0])) {
      try { await this.dev.sendReport(f[0], f.subarray(1)); return; } catch (e) {
        if (this._ids.size !== 0) throw e;      // le descripteur l'annonçait : vraie erreur
        this._ids.add(0);                       // sinon l'autre forme, une fois pour toutes
      }
    }
    await this.dev.sendReport(0, f);
  }

  async recv(timeoutMs) {
    if (!this.queue.length) {
      let timer;
      await new Promise((res) => { this.wake = res; timer = setTimeout(res, timeoutMs); });
      clearTimeout(timer);
      this.wake = null;
    }
    return this.queue.shift() || null;
  }

  async close() {
    this.dev.removeEventListener('inputreport', this.onReport);
    try { await this.dev.close(); } catch { /* déjà fermé */ }
  }
}

// ---- Bluetooth -----------------------------------------------------------------------

const SERVICE = 0xffe0;
const ADVERT_RD55 = 0xfff0;
const DATA = 0xffe1;
const CONTROL = '0000ff31-0000-1000-8000-00805f9b34fb';

export class BleLink {
  /** `any` : proposer tous les appareils (module qui n'annonce ni son service ni un nom connu). */
  static async open({ any = false, onClose = () => {}, log = () => {} } = {}) {
    const opts = any
      ? { acceptAllDevices: true, optionalServices: [SERVICE] }
      // le module du RD-55 annonce FFF0 (ses données sont pourtant sur FFE0) :
      // sous Linux, Chrome ne balaie que les services nommés ici et le filtre
      // par nom ne le rattrapait pas — le poste n'était pas proposé (2026-12-20)
      : { filters: [{ services: [SERVICE] }, { services: [ADVERT_RD55] }, { name: 'walkie-talkie' }, { name: 'WX_UART2BLE' }], optionalServices: [SERVICE] };
    const device = await navigator.bluetooth.requestDevice(opts);
    const link = new BleLink(device, onClose);
    let err;
    for (let k = 0; k < 3; k++) {
      try { await link.connect(); err = null; break; } catch (e) { err = e; await sleep(700); }
    }
    if (err) throw new LinkError(L('Connexion Bluetooth impossible : ') + err.message);
    // d'abord une interrogation simple : après une reconnexion, le poste et
    // son module peuvent mettre une seconde ou deux à se retrouver à la même vitesse
    if (!(await link.alive(6))) {
      link.close();
      throw new LinkError(L('relié au module Bluetooth, mais le poste ne répond pas. Sur le poste : Service → BT sur ON. ')
        + L('Sinon l\'éteindre cinq secondes et le rallumer, puis reconnecter.'));
    }
    log(L('Le poste répond'));
    try { await link.speedUp(log); } catch { /* le poste reste à sa vitesse */ }
    if (!(await link.alive(5))) log(L('Plus de réponse après le changement de vitesse'));
    await link.probeChunk(log);
    if (!(await link.alive(5))) {
      link.close();
      throw new LinkError(L('le poste ne répond plus après l\'essai de taille d\'écriture. Merci de transmettre ce journal.'));
    }
    log(L`Liaison ouverte (${link.fast ? '115 200' : '9 600'} bauds, écritures de ${link.chunk} octets)`);
    return link;
  }

  constructor(device, onClose) {
    this.device = device;
    this.name = device.name || 'poste';
    this.onData = () => {};
    this.chunk = 20;
    this.fast = false;
    this.closed = false;
    this.tail = Promise.resolve();
    device.addEventListener('gattserverdisconnected', () => { if (!this.closed) { this.closed = true; onClose(); } });
  }

  async connect() {
    const gatt = await this.device.gatt.connect();
    const service = await gatt.getPrimaryService(SERVICE);
    this.char = await service.getCharacteristic(DATA);
    this.control = await service.getCharacteristic(CONTROL).catch(() => null);
    this.char.addEventListener('characteristicvaluechanged', (e) => {
      const v = e.target.value;
      this.onData(new Uint8Array(v.buffer.slice(v.byteOffset, v.byteOffset + v.byteLength)));
    });
    await this.char.startNotifications();
  }

  // une trame entière à la fois : leurs morceaux ne doivent pas se mêler
  write(bytes) {
    const run = this.tail.then(() => this.writeNow(bytes));
    this.tail = run.catch(() => {});
    return run;
  }

  async writeNow(bytes) {
    for (let o = 0; o < bytes.length; o += this.chunk) {
      const part = bytes.subarray(o, Math.min(o + this.chunk, bytes.length));
      for (let tries = 0; ; tries++) {
        if (this.closed) throw new LinkError(L("La liaison Bluetooth s'est coupée."));
        try { await this.char.writeValueWithoutResponse(part); break; } catch (e) {
          if (tries > 20) throw new LinkError(L('Écriture Bluetooth impossible : ') + e.message);
          await sleep(15);
        }
      }
    }
  }

  /** Attend les réponses d'un type pendant `ms` ; rend leurs données. */
  async collect(type, ms, stopAt = Infinity) {
    const parser = new ReplyParser();
    const got = [];
    const prev = this.onData;
    let done;
    const end = new Promise((r) => { done = r; });
    const mine = (c) => {
      for (const r of parser.feed(c)) if (r.type === (type | 0x80)) got.push(r);
      if (got.length >= stopAt) done();
    };
    this.onData = mine;
    await Promise.race([end, sleep(ms)]);
    // on ne rend la main que si personne ne l'a prise entre-temps : une écoute
    // qui finissait après l'ouverture de la session lui retirait les réponses
    // (le poste répondait, la page ne l'entendait plus, 2026-12-20)
    if (this.onData === mine) this.onData = prev;
    return got;
  }

  /**
   * Le module démarre à 9600 bauds côté poste. On demande au poste de passer
   * à 115200 (trame SPEED), puis au module (20 octets sur sa caractéristique
   * de commande : 3F 3F 3F 3F, le sélecteur, 15 valeurs de 0 à 98). Un poste
   * qui ne connaît pas SPEED, ou un module sans cette caractéristique, reste
   * comme il est. Si le poste ne répond plus après le changement, le module
   * est remis à 9600 : le poste y revient de lui-même.
   */
  async speedUp(log) {
    if (!this.control) return;
    let seq = 0x40;
    const ask = async (sel) => {
      for (let k = 0; k < 2; k++) {
        seq = (seq + 1) & 0xff;
        const wait = this.collect(T.SPEED, 700, 1);
        await this.write(frame(T.SPEED, seq, Uint8Array.of(sel)));
        const r = (await wait).find((x) => x.seq === seq && x.payload.length >= 2);
        if (r) return r.payload[1];
      }
      return null;
    };
    const module = async (sel) => {
      const v = Uint8Array.from({ length: 20 }, (_, i) => (i < 4 ? 0x3f : i === 4 ? sel : Math.floor(Math.random() * 99)));
      let ok = true;
      try { await this.control.writeValueWithResponse(v); } catch { ok = false; }
      await sleep(250);
      return ok;
    };
    if ((await ask(2)) == null) return;         // le poste ne connaît pas SPEED
    if ((await module(2)) && (await ask(0xff)) === 2) { this.fast = true; return; }
    log(L('Passage à 115 200 bauds refusé : retour à 9 600'));
    await module(0);
    await sleep(1500);
  }

  /** Le poste répond-il ? Une interrogation HELLO à la fois, jusqu'à `tries` essais. */
  async alive(tries) {
    for (let k = 0; k < tries; k++) {
      this.probeSeq = ((this.probeSeq || 0x80) + 1) & 0xff;
      const wait = this.collect(T.HELLO, 700, 1);
      await this.write(frame(T.HELLO, this.probeSeq));
      if ((await wait).length) return true;
    }
    return false;
  }

  /**
   * Le navigateur ne dit pas quelle taille d'écriture la liaison accepte, et
   * une écriture trop longue peut être coupée sans erreur. On envoie donc UNE
   * interrogation HELLO allongée de données sans effet, en une seule
   * écriture : si le poste y répond, cette taille passe. (Une rafale
   * d'interrogations, essayée d'abord, bloquait le module du poste : ses 30
   * réponses d'un coup, 2026-12-19.)
   */
  async probeChunk(log = () => {}) {
    this.chunk = 20;
    for (const size of [180, 100, 60]) {
      this.probeSeq = ((this.probeSeq || 0x80) + 1) & 0xff;
      const wait = this.collect(T.HELLO, 900, 1);
      let sent = true;
      try { await this.char.writeValueWithoutResponse(frame(T.HELLO, this.probeSeq, new Uint8Array(size - 6))); } catch { sent = false; }
      // l'écoute est attendue même si l'écriture est refusée : elle ne doit pas
      // courir encore quand la suite commence
      const heard = (await wait).length > 0;
      const ok = sent && heard;
      log(L`Écriture de ${size} octets : ${ok ? L('passe') : sent ? L('sans réponse') : L('refusée par le navigateur')}`);
      if (ok) { this.chunk = size; return; }
      await sleep(700);       // le poste oublie une trame restée incomplète
    }
  }

  close() {
    this.closed = true;
    try { this.device.gatt.disconnect(); } catch { /* déjà coupée */ }
  }
}
