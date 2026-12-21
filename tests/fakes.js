// Faux postes pour l'essai de l'interface dans un vrai navigateur
// (tests/e2e.py l'injecte avant la page) : chargeurs série du RT-950 et du
// RD-55, chargeur USB du RM-08, et un poste Bluetooth qui parle le protocole
// de la liaison. Rien de ceci n'est chargé par le site.
(() => {
  const crc = (d) => {
    let c = 0;
    for (const b of d) { c ^= b << 8; for (let k = 0; k < 8; k++) c = c & 0x8000 ? ((c << 1) ^ 0x1021) & 0xffff : (c << 1) & 0xffff; }
    return c;
  };
  const asc = (s) => Array.from(s, (c) => c.charCodeAt(0));
  const starts = (buf, s) => buf.length >= s.length && asc(s).every((x, i) => buf[i] === x);
  const F = (window.__fake = { serialKind: 'rt950', rd55Size: 0, rt950: [], rd55: [], rm08: [], radio: null, log: [] });

  // ---- port série ----
  function rt950(st, send) {
    const b = st.buf;
    if (st.deafUntil && Date.now() < st.deafUntil) { b.length = 0; return; }
    for (;;) {
      if (starts(b, 'PROGRAMBT9000U')) { b.splice(0, 14); send([6]); continue; }
      if (starts(b, 'UPDATE')) { b.splice(0, 6); send([6]); st.deafUntil = Date.now() + 120; b.length = 0; return; }
      if (b.length && b[0] !== 0xaa && !'PU'.includes(String.fromCharCode(b[0]))) { b.shift(); continue; }
      if (b[0] !== 0xaa || b.length < 6) return;
      const len = (b[4] << 8) | b[5];
      if (b.length < 9 + len) return;
      const pkt = b.splice(0, 9 + len);
      const cmd = pkt[1], arg = (pkt[2] << 8) | pkt[3], data = pkt.slice(6, 6 + len);
      const ok = crc(pkt.slice(1, 6 + len)) === ((pkt[6 + len] << 8) | pkt[7 + len]) && pkt[8 + len] === 0x55;
      let res = ok ? 6 : 0xe2;
      if (cmd === 0x42) res = 0xe5;
      if (cmd === 0x03 && ok) { if (arg * 1024 === F.rt950.length) F.rt950.push(...data); else res = 0xe2; }
      if (cmd === 0x04) F.rt950Blocks = ((data[0] << 8) | data[1]) + 1;
      if (cmd === 0x45) F.rt950Done = true;
      const body = [cmd, 0, res, 0, 0];
      const c = crc(body);
      send([0xaa, ...body, c >> 8, c & 0xff, 0x55]);
    }
  }
  function rd55(st, send) {
    const b = st.buf;
    for (;;) {
      st.step = st.step || 0;
      if (st.step === 0) { if (!starts(b, 'DOWNLOAD')) { if (b.length >= 8) b.shift(); else return; continue; } b.splice(0, 8); send(asc('V2_00_00')); st.step = 1; continue; }
      if (st.step === 1) { if (!b.length) return; b.shift(); send(asc('A')); st.step = 2; continue; }
      if (st.step === 2) { if (b.length < 16) return; b.splice(0, 16); send(asc('A')); st.step = 3; continue; }
      if (st.step === 3) { if (b.length < 8) return; b.splice(0, 8); send(asc('A')); st.step = 4; continue; }
      if (b.length < 5) return;
      if (starts(b, 'END')) {
        if (b.length < 9) return;
        const got = ((b[5] << 24) | (b[6] << 16) | (b[7] << 8) | b[8]) >>> 0;
        let sum = 0;
        for (const x of F.rd55) sum = (sum + x) >>> 0;
        F.rd55Done = got === sum;
        b.splice(0, 9);
        send(asc('A'));
        return;
      }
      const off = ((b[0] << 24) | (b[1] << 16) | (b[2] << 8) | b[3]) >>> 0;
      const n = Math.min(1024, F.rd55Size - off);
      if (b.length < 5 + n) return;
      const chunk = b.splice(0, 5 + n).slice(5);
      if (off === F.rd55.length) F.rd55.push(...chunk);
      send(asc('A'));
    }
  }
  const serial = {
    async requestPort() {
      let ctl;
      const st = { buf: [] };
      if (F.serialKind === 'link') {        // le poste allumé : la liaison des réglages sur le câble
        const ch = await (await radio().gatt.getPrimaryService()).getCharacteristic(0xffe1);
        ch.addEventListener('x', (e) => ctl.enqueue(new Uint8Array(e.target.value.buffer)));
        return {
          async open() {}, async setSignals() {}, async close() {},
          readable: new ReadableStream({ start(c) { ctl = c; } }),
          writable: new WritableStream({ write(chunk) { ctl.enqueue(Uint8Array.from(asc('RT950 log\r\n'))); return ch.writeValueWithoutResponse(chunk); } }),
        };
      }
      const handler = F.serialKind === 'rd55' ? rd55 : rt950;
      return {
        async open() {}, async setSignals() {}, async close() {},
        readable: new ReadableStream({ start(c) { ctl = c; } }),
        writable: new WritableStream({ write(chunk) { st.buf.push(...chunk); handler(st, (d) => ctl.enqueue(Uint8Array.from(d))); } }),
      };
    },
  };

  // ---- USB HID ----
  const hid = {
    async requestDevice() {
      const listeners = [];
      return [{
        productName: 'KD32 Custm HID', opened: false,
        async open() { this.opened = true; }, async close() { this.opened = false; },
        addEventListener(t, f) { listeners.push(f); }, removeEventListener() {},
        // rapports numérotés, comme le chargeur est supposé l'être (js/web.js, HidIO) : le numéro
        // 0xF0 est le premier octet de la trame, et un autre numéro est refusé comme par Chrome
        collections: [{ outputReports: [{ reportId: 0xf0 }], inputReports: [{ reportId: 0xf0 }], children: [] }],
        async sendReport(id, f) {
          if (id !== 0xf0) throw new DOMException('Failed to write the report.', 'NotAllowedError');
          f = new Uint8Array(f.buffer ? f.buffer.slice(f.byteOffset, f.byteOffset + f.byteLength) : f);
          f = Uint8Array.from([id, ...f]);
          const n = f[1], cmd = f[2], arg = (f[3] << 8) | f[4], data = f.slice(5, n);
          const ok = f.length === 64 && crc(f.slice(2, n)) === ((f[n] << 8) | f[n + 1]);
          if (cmd === 0x04) F.rm08Packets = (data[0] << 8) | data[1];
          if (cmd === 0x03 && ok && arg * 56 === F.rm08.length) F.rm08.push(...data);
          if (cmd === 0x45) F.rm08Done = true;
          const body = [cmd, 0, ok ? 6 : 0xe2];
          const c = crc(body);
          const r = new Uint8Array(64).fill(0xff);
          r.set([0xf0, 5, ...body, c >> 8, c & 0xff]);
          setTimeout(() => listeners.forEach((l) => l({ reportId: r[0], data: new DataView(r.buffer, 1) })), 0);
        },
      }];
    },
  };

  // ---- Bluetooth : un RM-08 (modèle 4) ----
  function radio() {
    const R = (F.radio = { chans: [], serial: 0, data: null, next: 0, len: 0, crc: 0, format: 0, done: false, time: 0, rx: [] });
    const le32 = (v) => [v & 0xff, (v >>> 8) & 0xff, (v >>> 16) & 0xff, (v >>> 24) & 0xff];
    const rd32 = (p, a) => (p[a] | (p[a + 1] << 8) | (p[a + 2] << 16) | (p[a + 3] << 24)) >>> 0;
    const pcrc = (d) => {
      let sum = 0;
      for (let o = 0; o < d.length; o += 64) sum = crc([sum >> 8, sum & 0xff, ...d.slice(o, o + 64)]);
      return sum;
    };
    let notify = () => {};
    const reply = (type, seq, p) => {
      const body = [type | 0x80, seq, p.length, ...p];
      const c = crc(body);
      const out = Uint8Array.from([0xa5, ...body, c >> 8, c & 0xff]);
      setTimeout(() => notify(new DataView(out.buffer)), 1);
    };
    const feed = (bytes) => {
      R.rx.push(...bytes);
      const b = R.rx;
      for (;;) {
        while (b.length && b[0] !== 0xa5) b.shift();
        if (b.length < 4) return;
        const n = b[3];
        if (b.length < n + 6) return;
        if (crc(b.slice(1, 4 + n)) !== ((b[4 + n] << 8) | b[5 + n])) { b.shift(); continue; }
        const f = b.splice(0, n + 6), type = f[1], seq = f[2], p = f.slice(4, 4 + n);
        if (type === 1) reply(type, seq, [2, 192, ...le32(262144), 0, 0, ...le32(0)]);
        else if (type === 2) { R.format = p[0]; R.len = rd32(p, 1); R.crc = p[5] | (p[6] << 8); R.data = []; R.next = 0; R.done = false; reply(type, seq, [0]); }
        else if (type === 3) {
          const off = rd32(p, 0);
          if (off === R.next) { R.data.push(...p.slice(4)); R.next += p.length - 4; reply(type, seq, [0, ...le32(R.next)]); } else reply(type, seq, [4, ...le32(R.next)]);
        } else if (type === 4) { R.done = R.next === R.len && pcrc(R.data) === R.crc; reply(type, seq, [R.done ? 0 : 3]); }
        else if (type === 0x16) { const s = new Array(19).fill(0); s.splice(0, 4, ...le32(145500000)); s[11] = 4; s[12] = R.format === 0x53 && R.done ? 1 : 0; s[13] = 3; reply(type, seq, s); }
        else if (type === 0x20) reply(type, seq, [R.chans.length, 0, 200, 0, 0, R.serial]);
        else if (type === 0x21) { const pos = p[0] | (p[1] << 8); reply(type, seq, R.chans[pos] ? [0, p[0], p[1], ...R.chans[pos]] : [4, p[0], p[1]]); }
        else if (type === 0x22) { const pos = p[0] | (p[1] << 8); reply(type, seq, [0]); setTimeout(() => { if (pos === 0xffff) R.chans.push(p.slice(2)); else R.chans[pos] = p.slice(2); R.serial = (R.serial + 1) & 0xff; }, 40); }
        else if (type === 0x23) { reply(type, seq, [0]); setTimeout(() => { R.chans.splice(p[0] | (p[1] << 8), 1); R.serial = (R.serial + 1) & 0xff; }, 40); }
        else if (type === 0x24) { R.time = rd32(p, 0); reply(type, seq, [0]); }
      }
    };
    const char = {
      addEventListener(t, f) { notify = (v) => f({ target: { value: v } }); },
      async startNotifications() {},
      async writeValueWithoutResponse(v) { feed(new Uint8Array(v.buffer ? v.buffer.slice(v.byteOffset, v.byteOffset + v.byteLength) : v)); },
    };
    const gatt = {
      async connect() { return gatt; }, disconnect() {},
      async getPrimaryService() { return { async getCharacteristic(u) { if (u === 0xffe1) return char; throw new Error('absente'); } }; },
    };
    return { name: 'walkie-talkie', gatt, addEventListener() {} };
  }
  const bluetooth = { async requestDevice() { return radio(); } };

  for (const [k, v] of Object.entries({ serial, hid, bluetooth }))
    Object.defineProperty(Navigator.prototype, k, { get: () => v, configurable: true });
})();
