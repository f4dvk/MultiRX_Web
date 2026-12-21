// Mise à jour du firmware des trois postes, chacun par le chargeur d'usine
// qu'il garde (aucun de ces chargeurs n'est jamais réécrit).
//
// Les fonctions de flash parlent à un objet « io » :
//   série : write(octets), read(n, délaiMs) -> octets reçus (moins que n si
//           le délai tombe), flush() vide ce qui traînait ;
//   HID   : send(trame de 64 octets), recv(délaiMs) -> rapport reçu ou null.

import { L } from './i18n.js';
export class FlashError extends Error {}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ascii = (s) => Uint8Array.from(s, (c) => c.charCodeAt(0));
const text = (b) => Array.from(b, (c) => (c >= 32 && c < 127 ? String.fromCharCode(c) : '.')).join('');
const hex = (b) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join(' ');
const be16 = (v) => Uint8Array.of((v >> 8) & 0xff, v & 0xff);
const be32 = (v) => Uint8Array.of((v >>> 24) & 0xff, (v >>> 16) & 0xff, (v >>> 8) & 0xff, v & 0xff);
const u32le = (d, o) => (d[o] | (d[o + 1] << 8) | (d[o + 2] << 16) | (d[o + 3] << 24)) >>> 0;
function cat(...parts) {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}
function has(buf, pat) {
  outer: for (let i = 0; i + pat.length <= buf.length; i++) {
    for (let k = 0; k < pat.length; k++) if (buf[i + k] !== pat[k]) continue outer;
    return true;
  }
  return false;
}
function same(a, b) {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}

/** CRC-16/CCITT, polynôme 0x1021, départ 0 (celui des deux chargeurs Radtel). */
export function crcCcitt(data) {
  let crc = 0;
  for (const b of data) {
    crc ^= b << 8;
    for (let k = 0; k < 8; k++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
  }
  return crc;
}

// ===========================================================================
// RD-55 : paquet .dat, en-tête clair de 0x50 octets puis corps masqué.
//   DOWNLOAD            -> « V2_00_00 » (ou « #UPDATE? », ancien matériel)
//   A                   -> A
//   F-PROG FF FF + 8 o. -> A
//   PROGRAM1            -> A
//   blocs : position 32 bits gros-boutiste, 00, puis 1024 octets au plus -> A
//   END FF FF + somme 32 bits gros-boutiste -> A
// ===========================================================================

const RD55_HEADER = 0x50;
const RD55_FPROG = cat(ascii('F-PROG'), Uint8Array.of(0xff, 0xff, 0x28, 0x06, 0x88, 0x19, 0x13, 0x03, 0x18, 0x20));

export function rd55Check(data) {
  if (data.length < RD55_HEADER + 0x1000 || text(data.subarray(0, 7)) !== 'BaoFeng')
    throw new FlashError(L("Ce fichier n'est pas un paquet .dat pour le RD-55."));
  const size = ((data[0x40] << 24) | (data[0x41] << 16) | (data[0x42] << 8) | data[0x43]) >>> 0;
  if (size !== data.length - RD55_HEADER)
    throw new FlashError(L`Paquet abîmé : ${size} octets annoncés, ${data.length - RD55_HEADER} présents.`);
  const field = (o) => text(data.subarray(o, o + 16)).replace(/\.+$/, '');
  const sp = u32le(Uint8Array.from(data.subarray(RD55_HEADER, RD55_HEADER + 4), (b) => b ^ 0xc8), 0);
  if ((sp & 0xfff00000) !== 0x20000000) throw new FlashError(L("Paquet sans image valide (pile de départ hors mémoire)."));
  return { model: field(0x10), hardware: field(0x30) || L('ancien'), size, blocks: Math.ceil(size / 1024),
    text: L`modèle ${field(0x10)}, matériel ${field(0x30) || L('ancien')}, ${size} octets` };
}

export async function rd55Flash(io, data, { onProgress = () => {}, log = () => {} } = {}) {
  rd55Check(data);
  const body = data.subarray(RD55_HEADER);
  const want = ascii(data[0x31] === 0x32 ? 'V2_00_00' : '#UPDATE?');
  const ack = async (what) => {
    const r = await io.read(1, 5000);
    if (r.length !== 1 || r[0] !== 0x41)
      throw new FlashError(L`${what} : réponse « ${text(r) || L('aucune')} » au lieu de « A ».`);
  };

  // le chargeur répond parfois « N » ou reste désynchronisé : on vide le
  // tampon et on renvoie DOWNLOAD jusqu'à ce que la bannière arrive
  let got = new Uint8Array(0);
  for (let k = 0; k < 8 && !has(got, want); k++) {
    await io.flush();
    await io.write(ascii('DOWNLOAD'));
    got = new Uint8Array(0);
    const end = Date.now() + 1000;
    while (!has(got, want) && Date.now() < end) got = cat(got, await io.read(1, Math.max(1, end - Date.now())));
    if (!has(got, want)) await sleep(200);
  }
  if (!has(got, want))
    throw new FlashError(got.length
      ? L`Le poste répond « ${text(got)} » : il n'est pas en mode flash (écran noir), ou ce paquet n'est pas pour ce matériel.`
      : L("Le poste ne répond pas : mode flash (écran noir), câble, batterie en place ?"));
  log(L('Chargeur trouvé : ') + text(want));
  await io.write(ascii('A'));
  await ack(L('Acquittement'));
  await io.write(RD55_FPROG);
  await ack('F-PROG');
  await io.write(ascii('PROGRAM1'));
  await ack('PROGRAM1');

  let total = 0;
  for (let off = 0; off < body.length;) {
    const chunk = body.subarray(off, off + 1024);
    // un bloc refusé (« N », vu de temps en temps) est renvoyé : le chargeur
    // reprogramme la même adresse, la somme finale tranche
    for (let attempt = 0; ; attempt++) {
      await io.write(cat(be32(off), Uint8Array.of(0), chunk));
      const r = await io.read(1, 5000);
      if (r.length === 1 && r[0] === 0x41) break;
      if (!(r.length === 1 && r[0] === 0x4e) || attempt === 2)
        throw new FlashError(L`Bloc ${off >> 10} : réponse « ${text(r) || L('aucune')} ». Éteindre le poste, revenir en mode flash et recommencer.`);
      await sleep(200);
      await io.flush();
    }
    for (const b of chunk) total = (total + b) >>> 0;
    off += chunk.length;
    onProgress(off, body.length);
  }
  await io.write(cat(ascii('END'), Uint8Array.of(0xff, 0xff), be32(total)));
  await ack(L('Fin'));
  log(L('Somme envoyée : 0x') + total.toString(16).padStart(8, '0'));
  return total;
}

// ===========================================================================
// RT-950 : fichier .BTF envoyé tel quel (le chargeur le déchiffre).
//   phase 1 (poste allumé) : « PROGRAMBT9000U » -> 06, « UPDATE » -> 06, le
//     poste redémarre dans son chargeur, qui écoute le câble un court instant ;
//   phase 2 : trames AA cmd arg(2) long(2) données crc(2) 55
//     0x42 sonde, 0x0A « BOOTLOADER_V3 », 0x02 signature du modèle (32 octets
//     du fichier en 0x3E0), 0x04 nombre de blocs - 1, 0x03 bloc de 1024
//     octets, 0x45 fin. Réponse : AA cmd 00 résultat 00 00 crc 55.
// ===========================================================================

const RT950_RESULT = { 0xe1: L('longueur fausse'), 0xe2: L('données non vérifiées'), 0xe3: L("erreur d'écriture en flash"),
  0xe5: L('commande hors de propos'), 0xe6: L('modèle différent') };

export function rt950Packet(cmd, arg = 0, data = new Uint8Array(0)) {
  const body = cat(Uint8Array.of(cmd), be16(arg), be16(data.length), data);
  return cat(Uint8Array.of(0xaa), body, be16(crcCcitt(body)), Uint8Array.of(0x55));
}

export function rt950Check(data) {
  if (data.length < 0x10000 || data.length > 0xfd000) throw new FlashError(L("Ce fichier n'est pas une mise à jour .BTF du RT-950."));
  const sig = text(data.subarray(0x3e0, 0x3ec));
  if (!sig.startsWith('RT-950')) throw new FlashError(L('Signature « RT-950 » absente du fichier : ce .BTF est pour un autre poste.'));
  const sp = u32le(data, 0), reset = u32le(data, 4);
  if (sp < 0x20000000 || sp > 0x2ffdffff || reset < 0x08003000 || reset > 0x080fffff)
    throw new FlashError(L('Fichier .BTF sans image valide (vecteurs de départ).'));
  return { model: sig.trim(), size: data.length, blocks: Math.ceil(data.length / 1024),
    text: L`modèle ${sig.trim()}, ${data.length} octets, ${Math.ceil(data.length / 1024)} blocs` };
}

async function rt950Reply(io, timeout) {
  let buf = new Uint8Array(0);
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    const b = await io.read(1, Math.max(1, end - Date.now()));
    if (!b.length) break;
    buf = cat(buf, b);
    if (buf[0] !== 0xaa) { buf = new Uint8Array(0); continue; }
    if (b[0] === 0x55 && buf.length >= 9) break;
  }
  return buf.length >= 9 && buf[0] === 0xaa ? { cmd: buf[1], result: buf[3] } : null;
}

async function rt950Cmd(io, what, cmd, arg, data, timeout = 5000) {
  await io.write(rt950Packet(cmd, arg, data));
  const r = await rt950Reply(io, timeout);
  if (!r) throw new FlashError(L`${what} : le chargeur ne répond plus.`);
  if (r.result !== 0x06)
    throw new FlashError(L`${what} : refusé (${RT950_RESULT[r.result] || '0x' + r.result.toString(16)}).`);
}

/**
 * `direct` : le poste est déjà dans son chargeur (deux touches latérales du
 * bas tenues en remettant la batterie). Sinon on demande au firmware de s'y
 * mettre, et si le poste ne répond pas à cette demande on essaie quand même
 * le chargeur.
 */
export async function rt950Flash(io, data, { direct = false, onProgress = () => {}, log = () => {} } = {}) {
  const info = rt950Check(data);
  await io.flush();
  let entered = false;
  if (!direct) {
    await io.write(ascii('PROGRAMBT9000U'));
    let r = await io.read(1, 3000);
    if (r.length && r[0] === 0x06) {
      await io.write(ascii('UPDATE'));
      r = await io.read(1, 3000);
      if (!(r.length && r[0] === 0x06)) throw new FlashError(L('Le poste a pris la demande mais pas « UPDATE ». Éteindre, rallumer, recommencer.'));
      log(L('Le poste redémarre dans son chargeur'));
      entered = true;
    } else log(L('Pas de réponse du firmware : essai du chargeur directement'));
  }

  // Après le redémarrage, le chargeur n'écoute le câble qu'un court instant :
  // on l'arrose de sondes sans attendre.
  const probe = rt950Packet(0x42);
  let found = false;
  if (entered) await sleep(30);
  await io.flush();
  const end = Date.now() + (entered ? 15000 : 2500);
  while (!found && Date.now() < end) {
    await io.write(probe);
    const r = await io.read(64, entered ? 15 : 300);
    if (r.length >= 9 && r[0] === 0xaa) found = true;
  }
  if (!found)
    throw new FlashError(entered
      ? L("Le chargeur n'a pas répondu après le redémarrage. Passer par le mode de secours (deux touches latérales du bas).")
      : L("Le poste ne répond pas. Allumé et relié par le câble de programmation ? Sinon : mode de secours (deux touches latérales du bas)."));
  // le chargeur efface, puis passe en réception ; on jette les réponses aux sondes en trop
  await sleep(200);
  while ((await io.read(64, 500)).length) { /* vide */ }
  await io.flush();
  log(L('Chargeur trouvé'));

  await rt950Cmd(io, L('Version du chargeur'), 0x0a, 0, ascii('BOOTLOADER_V3'));
  await rt950Cmd(io, L('Vérification du modèle'), 0x02, 0, data.subarray(0x3e0, 0x400));
  await rt950Cmd(io, L('Nombre de blocs'), 0x04, 0, be16(info.blocks - 1));
  for (let seq = 0; seq < info.blocks; seq++) {
    const block = new Uint8Array(1024);
    block.set(data.subarray(seq * 1024, seq * 1024 + 1024));
    await rt950Cmd(io, L`Bloc ${seq}`, 0x03, seq, block, 10000);
    onProgress(Math.min(data.length, (seq + 1) * 1024), data.length);
  }
  await io.write(rt950Packet(0x45));
  const r = await rt950Reply(io, 10000);
  if (!r) throw new FlashError(L('Tous les blocs sont passés, mais le chargeur n\'a pas confirmé la fin.'));
  if (r.result !== 0x06) log(L('Réponse de fin : 0x') + r.result.toString(16));
}

// ===========================================================================
// RM-08 : fichier .binX envoyé tel quel par le chargeur USB HID du poste.
//   trame : F0, longueur, cmd, arg (16 bits gros-boutiste), données, CRC16,
//   complétée à 64 octets par des FF
//   0x01 poignée de main « BOOTLOADER », 0x04 nombre de paquets, 0x03 paquet
//   n (toujours 56 octets, le dernier complété par des 00), 0x45 fin
//   réponse : même cmd, arg = état, 0x06 = bon
// ===========================================================================

export const RM08_USB = { vendorId: 0x2e3c, productId: 0x5745 };
const RM08_PKT = 56;

export function rm08Frame(cmd, arg = 0, data = new Uint8Array(0)) {
  const body = cat(Uint8Array.of(cmd), be16(arg), data);
  const f = new Uint8Array(64).fill(0xff);
  f.set(cat(Uint8Array.of(0xf0, body.length + 2), body, be16(crcCcitt(body))));
  return f;
}

// Nombre d'appels de fonction (BL Thumb-2) qui tombent dans l'image, comptés
// dans la partie du fichier que le chargeur déchiffre : beaucoup dans du
// code, presque aucun dans du bruit.
function codeScore(d) {
  let n = 0;
  const end = Math.min(d.length, 0x40000) - 3;
  for (let j = 0x800; j < end; j += 2) {
    if (j % 168 < 56 || (j + 3) % 168 < 56) continue;
    const h1 = d[j] | (d[j + 1] << 8), h2 = d[j + 2] | (d[j + 3] << 8);
    if ((h1 & 0xf800) !== 0xf000 || (h2 & 0xd000) !== 0xd000) continue;
    const s = (h1 >> 10) & 1, j1 = (h2 >> 13) & 1, j2 = (h2 >> 11) & 1;
    let off = (s << 24) | ((1 ^ j1 ^ s) << 23) | ((1 ^ j2 ^ s) << 22) | ((h1 & 0x3ff) << 12) | ((h2 & 0x7ff) << 1);
    if (s) off -= 1 << 25;
    const to = j + 4 + off;
    if (to >= 0 && to < d.length) n++;
  }
  return n;
}

/** Ce que fait le chargeur du fichier : déchiffre à partir de 0x800, sauf les 10 derniers paquets. */
function rm08Decrypt(d) {
  const out = d.slice();
  const end = Math.min(out.length, (Math.ceil(d.length / RM08_PKT) - 10) * RM08_PKT);
  const k1 = [0x4b, 0x44, 0x48, 0x54], k2 = [0x52, 0x42, 0x47, 0x49];
  for (let i = 0x800; i < end; i++) {
    const r = i % 168;
    if (r < 56) continue;
    const b = out[i];
    if (b === 0 || b === 0xff) continue;
    const x = b ^ (r < 112 ? k1 : k2)[i % 4];
    if (x === 0 || x === 0xff) continue;
    out[i] = x;
  }
  return out;
}

export function rm08Check(data) {
  if (data.length < 0x10000 || data.length > 0xfc000) throw new FlashError(L("Ce fichier n'est pas une mise à jour .binX du RM-08."));
  const sig = 'C8000       ';
  if (text(data.subarray(0x3e0, 0x3ec)) !== sig || text(data.subarray(0x7e0, 0x7ec)) !== sig)
    throw new FlashError(L('Signature « C8000 » absente du fichier : ce .binX est pour un autre poste.'));
  const sp = u32le(data, 0), reset = u32le(data, 4);
  if ((sp & 0xfff00000) >>> 0 !== 0x20000000 || reset < 0x08004000 || reset >= 0x08100000 || !(reset & 1))
    throw new FlashError(L('Fichier .binX sans image valide (vecteurs de départ).'));
  const raw = codeScore(data), dec = codeScore(rm08Decrypt(data));
  if (dec < 4 * raw)
    throw new FlashError(L("Ce fichier ressemble à une image NON chiffrée (.bin) : le chargeur la brouillerait. Prendre le .binX."));
  const packets = Math.ceil(data.length / RM08_PKT);
  return { model: 'C8000', size: data.length, blocks: packets, text: L`modèle C8000 (RM-08), ${data.length} octets, ${packets} paquets` };
}

async function rm08Request(io, cmd, arg, data, { timeout = 2000, tries = 3, what = L('Commande') } = {}) {
  let last = L('pas de réponse');
  for (let k = 0; k < tries; k++) {
    await io.send(rm08Frame(cmd, arg, data));
    const end = Date.now() + timeout;
    while (Date.now() < end) {
      const r = await io.recv(Math.max(1, end - Date.now()));
      if (!r) break;
      if (r.length < 7 || r[0] !== 0xf0) continue;
      const n = r[1];
      if (n < 5 || n + 2 > r.length || crcCcitt(r.subarray(2, n)) !== ((r[n] << 8) | r[n + 1])) { last = L('réponse abîmée'); continue; }
      if (r[2] !== cmd) { last = L('réponse à une autre commande'); continue; }
      const st = (r[3] << 8) | r[4];
      if (st === 0x06) return;
      throw new FlashError(L`${what} : le poste répond l'erreur 0x${st.toString(16)}.`);
    }
  }
  throw new FlashError(L`${what} : ${last} après ${tries} essai(s).`);
}

export async function rm08Flash(io, data, { onProgress = () => {}, log = () => {} } = {}) {
  const info = rm08Check(data);
  const total = info.blocks;
  await rm08Request(io, 0x01, 0, ascii('BOOTLOADER'), { what: L('Poignée de main') });
  log(L('Chargeur trouvé'));
  await rm08Request(io, 0x04, 0, be16(total), { timeout: 15000, tries: 1, what: L('Nombre de paquets') });
  log(L('Mémoire effacée, envoi'));
  for (let i = 0; i < total; i++) {
    const p = new Uint8Array(RM08_PKT);
    p.set(data.subarray(i * RM08_PKT, (i + 1) * RM08_PKT));
    await rm08Request(io, 0x03, i, p, { what: L`Paquet ${i}` });
    if (i % 16 === 0 || i === total - 1) onProgress(Math.min(data.length, (i + 1) * RM08_PKT), data.length);
  }
  await rm08Request(io, 0x45, 0, new Uint8Array(0), { timeout: 5000, tries: 1, what: L('Fin') });
}

export const _test = { cat, same, hex, rm08Decrypt, codeScore };
