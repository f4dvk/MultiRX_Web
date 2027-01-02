#!/usr/bin/env node
// Prépare ce que la page ne peut pas aller chercher elle-même (les fichiers
// des releases GitHub et la base SatNOGS ne s'ouvrent pas depuis une autre
// page web) :
//   firmware/manifest.json + les fichiers des dernières releases de chaque dépôt
//   data/sats.json : le catalogue des satellites amateurs
//
//   node tools/sync.mjs [dossier de sortie]      (défaut : la racine du site)
//
// GITHUB_TOKEN, s'il est là, évite la limite des appels anonymes.

import { mkdir, writeFile, readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { catalogue } from '../js/sat.js';
import { splitNotes } from './notes.mjs';
import { rd55Check, rt950Check, rm08Check } from '../js/flash.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = resolve(process.argv[2] || ROOT);
const KEEP = 3;                 // releases gardées par poste
const AGENT = 'multirx-web-sync';
const APP_REPO = 'f4dvk/MultiRX_Link';   // l'application Android : un lien vers sa dernière publication

const RADIOS = JSON.parse(await readFile(join(ROOT, 'radios.json'), 'utf8'));
const CHECK = { rd55: rd55Check, rt950: rt950Check, rm08: rm08Check };

async function get(url, { json = false, accept } = {}) {
  const headers = { 'User-Agent': AGENT };
  if (accept) headers.Accept = accept;
  if (process.env.GITHUB_TOKEN && /^https:\/\/api\.github\.com\//.test(url))
    headers.Authorization = 'Bearer ' + process.env.GITHUB_TOKEN;
  let last;
  for (let k = 0; k < 3; k++) {
    try {
      const r = await fetch(url, { headers, redirect: 'follow', signal: AbortSignal.timeout(90000) });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return json ? await r.json() : new Uint8Array(await r.arrayBuffer());
    } catch (e) { last = e; await new Promise((res) => setTimeout(res, 2000 * (k + 1))); }
  }
  throw new Error(`${url} : ${last.message}`);
}

async function firmwares() {
  const manifest = { generated: new Date().toISOString(), radios: {} };
  for (const [id, radio] of Object.entries(RADIOS)) {
    const rels = await get(`https://api.github.com/repos/${radio.repo}/releases?per_page=12`,
      { json: true, accept: 'application/vnd.github+json' });
    const out = [];
    for (const rel of rels) {
      if (rel.draft || out.length >= KEEP) continue;
      const files = [];
      for (const a of rel.assets) {
        const kind = radio.files.find((f) => new RegExp(f.match, 'i').test(a.name));
        if (!kind) continue;
        const data = await get(a.url, { accept: 'application/octet-stream' });
        let info;
        try { info = CHECK[id](data).text; } catch (e) {
          console.warn(`  ${rel.tag_name}/${a.name} écarté : ${e.message}`);
          continue;
        }
        const path = `firmware/${id}/${rel.tag_name}/${a.name}`;
        await mkdir(dirname(join(OUT, path)), { recursive: true });
        await writeFile(join(OUT, path), data);
        files.push({ name: a.name, label: kind.label, role: kind.role || 'firmware', size: data.length,
          sha256: createHash('sha256').update(data).digest('hex'), path, info });
      }
      if (!files.length) continue;
      files.sort((x, y) => (x.role === 'firmware' ? 0 : 1) - (y.role === 'firmware' ? 0 : 1));
      out.push({ tag: rel.tag_name, name: rel.name || rel.tag_name, prerelease: !!rel.prerelease,
        published: rel.published_at, url: rel.html_url, ...splitNotes(rel.body || ''), files });
      console.log(`  ${id} ${rel.tag_name} : ${files.map((f) => f.name).join(', ')}`);
    }
    if (!out.length) throw new Error(`${radio.repo} : aucune release exploitable`);
    manifest.radios[id] = { repo: radio.repo, releases: out };
  }
  // l'appli n'est pas recopiée : un lien ordinaire se télécharge depuis GitHub.
  // Dépôt injoignable : la page n'a pas de carte « appli », les firmwares restent.
  try { manifest.app = await application(); } catch (e) { console.warn('  appli écartée : ' + e.message); }
  await writeFile(join(OUT, 'firmware/manifest.json'), JSON.stringify(manifest, null, 1));
}

async function application() {
  const rel = await get(`https://api.github.com/repos/${APP_REPO}/releases/latest`,
    { json: true, accept: 'application/vnd.github+json' });
  const a = rel.assets.find((x) => /\.apk$/i.test(x.name));
  if (!a) throw new Error(`${rel.tag_name} : pas de fichier .apk`);
  const sha = /^sha256:([0-9a-f]{64})$/.exec(a.digest || '');
  console.log(`  appli ${rel.tag_name} : ${a.name}`);
  return { repo: APP_REPO, tag: rel.tag_name, name: rel.name || rel.tag_name, published: rel.published_at, url: rel.html_url,
    ...splitNotes(rel.body || ''), file: { name: a.name, size: a.size, sha256: sha ? sha[1] : '', url: a.browser_download_url } };
}

async function satellites() {
  const miss = [];
  const text = async (name, url) => {
    try { return new TextDecoder().decode(await get(url)); } catch (e) { miss.push(`${name} (${e.message})`); return ''; }
  };
  const json = async (name, url) => {
    try { return await get(url, { json: true }); } catch (e) { miss.push(`${name} (${e.message})`); return []; }
  };
  const src = {
    celestrak: await text('CelesTrak', 'https://celestrak.org/NORAD/elements/gp.php?GROUP=amateur&FORMAT=tle'),
    amsat: await text('AMSAT', 'https://www.amsat.org/tle/current/nasabare.txt'),
    snSats: await json('SatNOGS noms', 'https://db.satnogs.org/api/satellites/?format=json'),
    snTle: await json('SatNOGS éléments', 'https://db.satnogs.org/api/tle/?format=json'),
    snTx: await json('SatNOGS fréquences', 'https://db.satnogs.org/api/transmitters/?format=json&alive=true&status=active'),
  };
  const sats = catalogue(src);
  console.log(`  ${sats.length} satellites, ${sats.filter((s) => s.tx.length).length} avec fréquences` +
    (miss.length ? ` ; injoignable : ${miss.join(', ')}` : ''));
  // sans éléments ou sans fréquences, la page n'aurait rien à proposer : on
  // garde alors le catalogue précédent plutôt que d'en publier un vide
  if (sats.length < 10 || !src.snTx.length) throw new Error('catalogue des satellites incomplet');
  await mkdir(join(OUT, 'data'), { recursive: true });
  await writeFile(join(OUT, 'data/sats.json'), JSON.stringify({ generated: new Date().toISOString(), missing: miss, sats }));
}

let failed = false;
console.log('Firmwares');
await firmwares().catch((e) => { failed = true; console.error('  ÉCHEC : ' + e.message); });
console.log('Satellites');
await satellites().catch(async (e) => {
  console.error('  ÉCHEC : ' + e.message);
  // une source en panne ne doit pas retenir les firmwares : on reprend le
  // catalogue du site en ligne (PREVIOUS_SITE), s'il y en a un
  try {
    if (!process.env.PREVIOUS_SITE) throw new Error('pas de site précédent');
    const old = await get(process.env.PREVIOUS_SITE.replace(/\/$/, '') + '/data/sats.json', { json: true });
    if (!old.sats || old.sats.length < 10) throw new Error('catalogue précédent vide');
    await mkdir(join(OUT, 'data'), { recursive: true });
    await writeFile(join(OUT, 'data/sats.json'), JSON.stringify(old));
    console.log(`  catalogue précédent repris (${old.generated})`);
  } catch (e2) { failed = true; console.error('  pas de catalogue de repli : ' + e2.message); }
});
process.exit(failed ? 1 : 0);
