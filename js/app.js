import { L, LANG, LOCALE, dec, translatePage, setLang } from './i18n.js';
import { Session, FORMAT, MODELS, LinkError } from './proto.js';
import { rd55Check, rd55Flash, rt950Check, rt950Flash, rm08Check, rm08Flash } from './flash.js';
import { SerialIO, HidIO, BleLink, SerialLink, support } from './web.js';
import * as ch from './channels.js';
import * as ssb from './ssb.js';
import * as sat from './sat.js';
import { COUNTER, count, countOnce, refresh as refreshCounts, onCounts } from './count.js';
import { FEEDBACK, sendFeedback, listFeedback } from './feedback.js';

const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...kids) => {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...kids);
  return e;
};
const store = {
  get(k, d) { try { const v = localStorage.getItem('mrx.' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('mrx.' + k, JSON.stringify(v)); } catch { /* stockage refusé */ } },
};
const kb = (n) => dec((n / 1024).toFixed(n < 10240 ? 1 : 0)) + L(' Ko');
const mhz = (hz) => dec((hz / 1e6).toFixed(hz % 1000 ? 5 : 3));
const day = (iso) => new Date(iso).toLocaleDateString(LOCALE, { day: 'numeric', month: 'long', year: 'numeric' });
const MODEL_OF = { rd55: 1, rt950: 2, rm08: 4 };
const FLASH = {
  rd55: { check: rd55Check, run: rd55Flash, accept: '.dat' },
  rt950: { check: rt950Check, run: rt950Flash, accept: '.BTF,.btf' },
  rm08: { check: rm08Check, run: rm08Flash, accept: '.binX,.binx' },
};

translatePage();
for (const b of $('lang').children) {
  b.setAttribute('aria-pressed', String(b.dataset.lang === LANG));
  b.onclick = async () => {
    if (state.busy || b.dataset.lang === LANG) return;
    if (state.session && !(await ask(L('Changer de langue ?'), [L('La page se recharge dans l\'autre langue : la liaison avec le poste sera fermée.')]))) return;
    setLang(b.dataset.lang);
  };
}

// Le champ de fichier du navigateur parle la langue du navigateur, pas celle de la page :
// il est caché derrière un bouton et un nom de fichier à nous.
const filePick = {};
for (const input of document.querySelectorAll('input[type="file"]:not([hidden])')) {
  const name = el('span', { className: 'name' });
  const btn = el('button', { type: 'button' }, L('Choisir un fichier'));
  btn.onclick = () => input.click();
  const show = () => { name.textContent = input.files[0] ? input.files[0].name : L('Aucun fichier choisi'); };
  input.addEventListener('change', show);
  input.hidden = true;
  input.after(el('div', { className: 'filepick' }, btn, name));
  filePick[input.id] = show;
  show();
}

let counts = null;
/** Le poste relié (celui qu'il annonce), sinon celui choisi dans la page. */
const linkedRadio = () => Object.keys(MODEL_OF).find((k) => state.status && MODEL_OF[k] === state.status.model) || state.radio;

const state = {
  radios: {}, manifest: null, radio: store.get('radio', 'rt950'), tab: 'firmware',
  link: null, session: null, status: null, busy: false,
  fw: { data: null, name: '', info: '', local: false, role: 'firmware' },
};

// ---- journal, états, fenêtres ---------------------------------------------------------

function log(line) {
  const t = new Date().toLocaleTimeString(LOCALE);
  $('log').textContent += `${t}  ${line}\n`;
  $('log').scrollTop = $('log').scrollHeight;
}
$('log-btn').onclick = () => {
  const open = $('log').hidden;
  $('log').hidden = !open;
  $('log-btn').setAttribute('aria-expanded', String(open));
};

function result(id, text, kind = '') {
  const r = $(id);
  r.textContent = text;
  r.className = 'result' + (kind ? ' ' + kind : '');
}
function meter(id, done, total, note = '') {
  const m = $(id);
  m.hidden = done == null;
  if (done == null) return;
  const pct = total ? Math.floor((100 * done) / total) : 0;
  m.querySelector('i').style.width = pct + '%';
  m.querySelector('.pct').textContent = L`${pct} %${note ? ' · ' + note : ''}`;
}
function ask(title, lines, yes = L('Continuer')) {
  $('ask-title').textContent = title;
  $('ask-body').replaceChildren(...lines.map((l) => el('p', {}, l)));
  $('ask-yes').textContent = yes;
  const d = $('ask');
  return new Promise((res) => {
    d.onclose = () => res(d.returnValue === 'yes');
    d.returnValue = 'no';
    d.showModal();
  });
}
const LINUX = /Linux/i.test(navigator.userAgent) && !/Android/i.test(navigator.userAgent);
const CHROMIUM = !!window.chrome || /Chrom(e|ium)|Edg\//.test(navigator.userAgent);
// Sous Linux, Chrome garde le Bluetooth des pages web derrière un réglage.
const NO_BT = LINUX && CHROMIUM
  ? L('Sous Linux, le navigateur ne donne le Bluetooth aux pages web qu\'après un réglage : ouvrir chrome://flags/#enable-web-bluetooth ')
    + L('(à défaut chrome://flags/#enable-experimental-web-platform-features), choisir « Enabled », puis relancer le navigateur.')
  : L('Ce navigateur n\'a pas le Bluetooth pour les pages web : utiliser Chrome, Edge ou Opera.');
const why = (e) => (e && e.name === 'NotFoundError' ? L('Aucun appareil choisi.') : (e && e.message) || String(e));

function setBusy(on) {
  state.busy = on;
  refreshLinkUi();
}

// ---- poste et onglets ---------------------------------------------------------------------

function renderRadios() {
  $('radios').replaceChildren(...Object.entries(state.radios).map(([id, r]) => {
    const latest = state.manifest?.radios[id]?.releases[0];
    const n = counts ? counts[`flash/${id}/ok`] || 0 : null;
    const b = el('button', { type: 'button' }, el('b', {}, r.name), el('span', {}, latest ? latest.tag.replace(/^[a-z0-9]+-/, '') : '—'));
    if (n != null) b.append(el('span', { className: 'uses', title: L('Firmwares envoyés depuis cette page, tous utilisateurs confondus') }, `${n.toLocaleString(LOCALE)} flash${(LANG === 'fr' ? n > 1 : n !== 1) ? L('s') : ''}`));
    b.setAttribute('role', 'radio');
    b.setAttribute('aria-checked', String(id === state.radio));
    b.onclick = () => selectRadio(id);
    return b;
  }));
}

function selectRadio(id) {
  if (state.busy || !state.radios[id]) return;
  state.radio = id;
  store.set('radio', id);
  renderRadios();
  const feats = state.radios[id].features;
  for (const b of $('tasks').children) {
    const t = b.dataset.tab;
    b.disabled = ['channels', 'photo', 'sats', 'ssb'].includes(t) && !feats.includes(t);
    b.title = b.disabled ? L`Le ${state.radios[id].name} n'a pas cette fonction` : '';
  }
  if (!['firmware', 'app', 'help', 'report'].includes(state.tab) && !feats.includes(state.tab)) showTab('firmware');
  renderFirmware();
  refreshLinkUi();
}

function showTab(tab) {
  state.tab = tab;
  for (const b of $('tasks').children) b.setAttribute('aria-selected', String(b.dataset.tab === tab));
  for (const s of document.querySelectorAll('.tab')) s.hidden = s.id !== 'tab-' + tab;
  history.replaceState(null, '', '#' + tab);
  if (tab === 'sats') loadSats();
}
$('tasks').onclick = (e) => { const b = e.target.closest('button'); if (b && !b.disabled) showTab(b.dataset.tab); };

// ---- firmware ---------------------------------------------------------------------------

const STEPS = {
  rt950: {
    normal: [L('Brancher le câble de programmation sur le poste et sur l\'ordinateur.'), L('Allumer le poste normalement.'),
      L('Cliquer sur « Choisir le poste et flasher » et choisir le port série du câble : le poste redémarre de lui-même dans son chargeur.')],
    direct: [L('Laisser le bouton du poste sur marche et retirer la batterie.'), L('Tenir les deux touches latérales du bas et remettre la batterie en les tenant : l\'écran reste noir.'),
      L('Brancher le câble de programmation, cliquer sur « Choisir le poste et flasher » et choisir son port série.')],
    warn: '',
    stock: L('Ce fichier remet le firmware Radtel d\'origine (V0.30) en une seule fois : au premier démarrage il remet la mémoire du processeur comme à la sortie d\'usine, puis le firmware Radtel démarre. Essayé sur un poste. Les réglages et les canaux de notre firmware restent dans le poste et se retrouvent en le reflashant ; le firmware Radtel peut en revanche effacer une partie des images SSTV gardées.'),
  },
  rd55: {
    normal: [L('Batterie en place, poste éteint, câble de programmation branché.'), L('Tenir le PTT et les deux touches latérales, puis allumer en les tenant : l\'écran reste noir et figé.'),
      L('Cliquer sur « Choisir le poste et flasher » et choisir le port série du câble.')],
    warn: L('Après le flash, vérifier l\'heure de compilation dans « À propos » : ce chargeur acquitte parfois sans écrire. Si elle n\'a pas changé, éteindre, revenir en mode mise à jour et recommencer.'),
  },
  rm08: {
    normal: [L('Poste éteint, relié à l\'ordinateur par son câble USB.'), L('Tenir EXIT et BAND, puis allumer : l\'écran reste noir.'),
      L('Cliquer sur « Choisir le poste et flasher » et choisir le périphérique « KD32 Custm HID ».')],
    warn: L('Après le flash, vérifier l\'heure de compilation dans « À propos » : ce chargeur acquitte parfois sans écrire.'),
    return: L('L\'image de retour usine ne sert qu\'à revenir au firmware Radtel : elle remet la mémoire du processeur comme à la sortie d\'usine (rétroéclairage allumé, écran vide, LED verte fixe = fait). Envoyer ensuite le fichier Radtel avec l\'outil du constructeur.'),
    stock: L('Ce fichier remet le firmware Radtel d\'origine en une seule fois : au premier démarrage il remet la mémoire du processeur comme à la sortie d\'usine, puis le firmware Radtel démarre. Si le poste s\'éteint à ce premier allumage, le rallumer. Pas encore essayé sur un poste : si l\'écran reste noir, prendre l\'« image de retour usine » d\'une version précédente, puis le fichier Radtel.'),
  },
};

function releaseOf() {
  const rels = state.manifest?.radios[state.radio]?.releases || [];
  return rels.find((r) => r.tag === $('fw-release').value) || rels[0];
}

function renderFirmware() {
  const id = state.radio;
  const rels = state.manifest?.radios[id]?.releases || [];
  $('fw-release').replaceChildren(...rels.map((r, i) =>
    el('option', { value: r.tag }, `${r.tag}${i === 0 ? L(' — la dernière') : ''}${r.prerelease ? L(' (pré-version)') : ''}`)));
  if (!rels.length) $('fw-release').replaceChildren(el('option', {}, L('Aucune version recopiée sur ce site')));
  $('fw-release').disabled = !rels.length;
  $('fw-local').accept = FLASH[id].accept;
  $('fw-local').value = '';
  filePick['fw-local']();
  state.fw.local = false;
  $('fw-local-clear').hidden = true;
  $('fw-mode-field').hidden = id !== 'rt950';
  result('fw-result', '');
  meter('fw-meter', null);
  renderRelease();
  checkFresh();
}

function renderRelease() {
  const rel = releaseOf();
  const files = rel ? rel.files : [];
  $('fw-file').replaceChildren(...files.map((f) => el('option', { value: f.name }, `${L(f.label)} — ${f.name}`)));
  $('fw-file-field').hidden = files.length < 2;
  const notes = $('fw-notes');
  // la note anglaise quand la publication en a une, sinon la française, annoncée comme telle
  const en = LANG === 'en' && rel && rel.notes_en;
  notes.hidden = !rel || !rel.notes;
  notes.querySelector('summary').textContent = en || LANG === 'fr' ? L('Notes de cette version') : L('Notes de cette version (en français)');
  if (rel) notes.querySelector('pre').textContent = en || rel.notes;
  loadChosen();
}

function renderSteps() {
  const s = STEPS[state.radio];
  const direct = state.radio === 'rt950' && document.querySelector('input[name="fw-mode"]:checked').value === 'direct';
  $('fw-steps').replaceChildren(...(direct ? s.direct : s.normal).map((t) => el('li', {}, t)));
  $('fw-warn').textContent = s[state.fw.role] || s.warn;
}
for (const r of document.querySelectorAll('input[name="fw-mode"]')) r.onchange = renderSteps;

function facts(id, rows) {
  $(id).replaceChildren(...rows.flatMap(([k, v]) => [el('dt', {}, k), el('dd', {}, v)]));
}

async function sha256(bytes) {
  const d = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  return Array.from(d, (x) => x.toString(16).padStart(2, '0')).join('');
}

let loadSeq = 0;
async function loadChosen() {
  const seq = ++loadSeq;
  const fw = state.fw;
  if (fw.local) return;
  fw.data = null;
  $('fw-go').disabled = true;
  const rel = releaseOf();
  const file = rel && (rel.files.find((f) => f.name === $('fw-file').value) || rel.files[0]);
  fw.role = file ? file.role : 'firmware';
  renderSteps();
  if (!file) { facts('fw-facts', [[L('Fichier'), L('aucun : choisir un fichier de cet ordinateur')]]); return; }
  facts('fw-facts', [[L('Fichier'), file.name], [L('Publié le'), day(rel.published)], [L('Taille'), kb(file.size)], [L('État'), L('téléchargement…')]]);
  try {
    const r = await fetch(file.path, { cache: 'no-cache' });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const data = new Uint8Array(await r.arrayBuffer());
    if (seq !== loadSeq) return;
    if ((await sha256(data)) !== file.sha256) throw new Error(L('empreinte différente de celle de la publication'));
    const info = FLASH[state.radio].check(data);
    if (seq !== loadSeq) return;
    Object.assign(fw, { data, name: `${rel.tag} / ${file.name}`, info: info.text });
    facts('fw-facts', [[L('Fichier'), file.name], [L('Publié le'), day(rel.published)], [L('Taille'), kb(file.size)],
      [L('Contenu'), info.text], ['SHA-256', file.sha256], [L('État'), L('prêt, empreinte vérifiée')]]);
    $('fw-go').disabled = state.busy;
  } catch (e) {
    if (seq !== loadSeq) return;
    facts('fw-facts', [[L('Fichier'), file.name], [L('État'), L('inutilisable : ') + why(e)]]);
  }
}
$('fw-release').onchange = renderRelease;
$('fw-file').onchange = loadChosen;

$('fw-local').onchange = async () => {
  const f = $('fw-local').files[0];
  if (!f) return;
  ++loadSeq;
  const fw = state.fw;
  fw.local = true;
  fw.data = null;
  $('fw-local-clear').hidden = false;
  $('fw-go').disabled = true;
  try {
    const data = new Uint8Array(await f.arrayBuffer());
    const info = FLASH[state.radio].check(data);
    Object.assign(fw, { data, name: f.name, info: info.text, role: /retour_usine_unique/i.test(f.name) ? 'stock' : /retour_usine/i.test(f.name) ? 'return' : 'firmware' });
    facts('fw-facts', [[L('Fichier'), f.name + L(' (de cet ordinateur)')], [L('Taille'), kb(data.length)], [L('Contenu'), info.text],
      ['SHA-256', await sha256(data)], [L('État'), L('prêt')]]);
    $('fw-go').disabled = state.busy;
  } catch (e) {
    facts('fw-facts', [[L('Fichier'), f.name], [L('État'), L('refusé : ') + why(e)]]);
  }
  renderSteps();
};
$('fw-local-clear').onclick = () => { $('fw-local').value = ''; filePick['fw-local'](); state.fw.local = false; $('fw-local-clear').hidden = true; loadChosen(); };

// Le site recopie les publications toutes les heures : on dit si le dépôt en a une plus récente.
async function checkFresh() {
  const id = state.radio, hint = $('fw-fresh');
  hint.hidden = true;
  const mine = state.manifest?.radios[id]?.releases[0];
  if (!mine) return;
  try {
    // Gardé pour l'onglet avec sa date : une réponse d'avant la dernière recopie du site ne doit pas
    // faire annoncer comme « nouvelle » une publication plus ancienne que celle proposée ici.
    const key = 'mrx.latest2.' + id;
    let [tag, at] = (sessionStorage.getItem(key) || '|').split('|');
    if (!tag) {
      const r = await fetch(`https://api.github.com/repos/${state.radios[id].repo}/releases?per_page=1`, { headers: { Accept: 'application/vnd.github+json' } });
      if (!r.ok) return;
      const rel = (await r.json())[0];
      tag = rel?.tag_name || '';
      at = rel?.published_at || '';
      sessionStorage.setItem(key, tag + '|' + at);
    }
    if (id !== state.radio || !tag || tag === mine.tag) return;
    if (!at || !mine.published || Date.parse(at) <= Date.parse(mine.published)) return;
    hint.textContent = L`Le dépôt vient de publier ${tag} : elle sera proposée ici dans l'heure. En attendant, la télécharger depuis GitHub et la choisir ci-dessous.`;
    hint.hidden = false;
  } catch { /* hors ligne : on garde ce que le site a */ }
}

$('fw-go').onclick = async () => {
  const id = state.radio, radio = state.radios[id], fw = state.fw;
  if (!fw.data || state.busy) return;
  const need = radio.link === 'hid' ? 'hid' : 'serial';
  if (!support[need]) { result('fw-result', L('Ce navigateur ne sait pas parler au poste : utiliser Chrome, Edge ou Opera sur ordinateur.'), 'bad'); return; }
  const direct = id === 'rt950' && document.querySelector('input[name="fw-mode"]:checked').value === 'direct';
  const lines = [L`${fw.name} va être écrit dans le ${radio.name}.`, fw.info + '.',
    L('Ne pas débrancher ni éteindre pendant l\'envoi. Le chargeur d\'usine n\'est pas réécrit : en cas d\'échec, on recommence.')];
  if (fw.role === 'return') lines.splice(1, 0, L('C\'est l\'image de retour usine : après elle, le poste n\'a plus de firmware utilisable tant que celui de Radtel n\'est pas envoyé.'));
  if (fw.role === 'stock') lines.splice(1, 0, L('C\'est le firmware Radtel d\'origine : après lui, le poste ne tourne plus avec notre firmware.'));
  if (fw.local) lines.splice(1, 0, L('Ce fichier vient de votre ordinateur : la page a vérifié sa forme, pas son origine.'));
  if (!(await ask(L`Flasher le ${radio.name} ?`, lines, L('Choisir le poste et flasher')))) return;

  let io;
  setBusy(true);
  result('fw-result', '');
  const t0 = Date.now();
  try {
    io = await (need === 'hid' ? HidIO.open() : SerialIO.open());
    log(`Flash ${radio.name} : ${fw.name}`);
    meter('fw-meter', 0, 1, L('recherche du chargeur'));
    await FLASH[id].run(io, fw.data, {
      direct, log,
      onProgress: (d, n) => meter('fw-meter', d, n, L`${kb(d)} sur ${kb(n)}`),
    });
    const s = Math.round((Date.now() - t0) / 1000);
    meter('fw-meter', 1, 1, L`terminé en ${s} s`);
    result('fw-result', fw.role === 'stock' ? L('Firmware Radtel envoyé. Si le poste s\'éteint au premier allumage, le rallumer.') : fw.role === 'return'
      ? L('Image de retour usine envoyée. Attendre la LED verte fixe avant d\'éteindre.')
      : L`Firmware envoyé en ${s} s : le poste redémarre. Vérifier l'heure de compilation dans « À propos ».`, 'ok');
    log(L('Flash terminé'));
    count(`flash/${id}/ok`);
  } catch (e) {
    if (io) count(`flash/${id}/echec`);
    meter('fw-meter', null);
    result('fw-result', L('Échec : ') + why(e), 'bad');
    log('Flash : ' + why(e));
  } finally {
    if (io) await io.close();
    setBusy(false);
  }
};

// ---- liaison Bluetooth ------------------------------------------------------------------------

function refreshLinkUi() {
  const on = !!state.session;
  $('link-dot').className = 'dot' + (state.busy ? ' busy' : on ? ' on' : '');
  const cable = !!state.radios[state.radio]?.cable;
  $('link-btn').textContent = on ? L('Déconnecter') : cable ? 'Bluetooth' : L('Connecter le poste');
  $('link-btn').disabled = state.busy;
  $('cable-btn').hidden = on || !cable;
  $('cable-btn').disabled = state.busy;
  $('link-any').parentElement.hidden = on;
  for (const b of document.querySelectorAll('[data-needs-link]')) b.dataset.locked = String(!on || state.busy);
  $('ch-read').disabled = $('ch-add').disabled = $('ch-import').disabled = !on || state.busy;
  $('sat-send').disabled = !on || state.busy;
  $('ph-send').disabled = !on || state.busy || !photo.jpeg;
  $('ssb-send').disabled = !on || state.busy || !ssbPatch;
  $('fw-go').disabled = state.busy || !state.fw.data;
  let text = cable ? L('Poste non connecté : par le câble de programmation ou par Bluetooth') : L('Bluetooth : poste non connecté');
  if (on) {
    const s = state.status;
    text = L`${s ? MODELS[s.model] || L('Poste') : state.link.name} connecté${state.link.cable ? L(' par le câble') : ''}`;
    if (s && s.freqHz) text += ` · ${mhz(s.freqHz)} MHz`;
  }
  $('link-text').textContent = text;
  renderRadioFacts();
}

function renderRadioFacts() {
  const s = state.status;
  const ssbTxt = !s || s.ssb < 0 ? L('inconnu (poste non connecté, ou firmware sans cette fonction)')
    : [L('absent du poste'), L('présent dans la mémoire du poste'), L('compris dans le firmware')][s.ssb] || '?';
  facts('ssb-facts', [[L('Dans le poste'), ssbTxt], [L('À envoyer'), ssbPatch ? L`${ssbPatch.length} octets, empreinte vérifiée` : L('choisir le fichier d\'origine')]]);
  let info = satCat ? L`Catalogue du ${day(satCat.generated)} : ${satCat.sats.length} satellites amateurs (CelesTrak, AMSAT, SatNOGS).` : '';
  if (s && s.sats >= 0) info += L` Le poste en a ${s.sats}` + (s.satMade ? L`, table du ${day(new Date(s.satMade * 1000).toISOString())}.` : '.');
  $('sat-info').textContent = info;
}

async function disconnect(reason) {
  clearInterval(pollTimer);
  if (state.link) state.link.close();
  state.link = state.session = state.status = null;
  if (reason) log(reason);
  refreshLinkUi();
}

let pollTimer = 0;
async function pollOnce() {
  if (!state.session || state.busy) return;
  try {
    const s = await state.session.exclusive(() => state.session.status(6));
    if (!s) return;
    const first = !state.status;
    state.status = s;
    if (first) {
      log(L`Poste reconnu : ${MODELS[s.model] || L('modèle ') + s.model}`);
      const id = Object.keys(MODEL_OF).find((k) => MODEL_OF[k] === s.model);
      if (id) count(`liaison/${id}/${state.link.cable ? 'cable' : 'bluetooth'}`);
      if (id && id !== state.radio && !state.busy) selectRadio(id);
    }
    refreshLinkUi();
  } catch (e) { if (!state.status) log(L('Interrogation sans réponse : ') + why(e)); }
}

async function connect(cable) {
  if (state.session) { await disconnect(L('Liaison fermée')); return; }
  if (cable && !support.serial) { log(L('Ce navigateur n\'a pas le port série pour les pages web : utiliser Chrome, Edge ou Opera sur ordinateur.')); $('log').hidden = false; return; }
  if (!cable && !support.bluetooth) { log(NO_BT); $('log').hidden = false; return; }
  const how = cable ? L('Câble') : 'Bluetooth';
  setBusy(true);
  $('link-text').textContent = how + L(' : connexion…');
  try {
    const link = cable
      ? await SerialLink.open({ onClose: () => disconnect(L('Le câble a été débranché')) })
      : await BleLink.open({ any: $('link-any').checked, log, onClose: () => disconnect(L('La liaison Bluetooth s\'est coupée')) });
    state.link = link;
    state.session = new Session(link);
    if (cable) {
      // un firmware d'avant la liaison par câble ne répond rien : on le dit au lieu d'attendre
      const s = await state.session.exclusive(() => state.session.status(4)).catch(() => null);
      if (!s) throw new Error(L('le poste ne répond pas sur le câble. Poste allumé, câble bien enfoncé ? Il faut aussi un firmware qui a la liaison par câble (voir l\'onglet Aide).'));
      log(L('Liaison ouverte par le câble (115 200 bauds)'));
    }
    await state.session.exclusive(() => state.session.setTime());
    setBusy(false);
    await pollOnce();
    pollTimer = setInterval(pollOnce, 3000);
  } catch (e) {
    log(how + ' : ' + why(e));
    if (!(e && e.name === 'NotFoundError')) $('log').hidden = false;
    await disconnect();
  } finally {
    setBusy(false);
  }
}
$('link-btn').onclick = () => connect(false);
$('cable-btn').onclick = () => connect(true);

/** Une opération sur le poste : verrou, barre, message de fin. */
async function withRadio(prefix, fn) {
  if (!state.session || state.busy) return;
  setBusy(true);
  result(prefix + '-result', '');
  try {
    const msg = await state.session.exclusive(() => fn(state.session));
    if (msg) result(prefix + '-result', msg, 'ok');
  } catch (e) {
    result(prefix + '-result', why(e), 'bad');
    log(why(e));
  } finally {
    meter(prefix + '-meter', null);
    setBusy(false);
    pollOnce();
  }
}

async function transfer(prefix, data, format, kind, signal) {
  let done = '';
  await withRadio(prefix, async (s) => {
    const info = await s.hello();
    const t0 = Date.now();
    await s.send(data, format, info, { kind, signal, onProgress: (a, n) => meter(prefix + '-meter', a, n, L`${kb(a)} sur ${kb(n)}`) });
    const sec = (Date.now() - t0) / 1000;
    log(L`Envoi de ${data.length} octets en ${sec.toFixed(0)} s (${s.resent} reprise(s))`);
    done = L`Envoyé et vérifié par le poste en ${Math.max(1, Math.round(sec))} s.`;
    count(`envoi/${linkedRadio()}/${{ ph: 'photo', sat: 'satellites', ssb: 'ssb' }[prefix]}`);
    return done;
  });
  return !!done;
}

// ---- canaux -----------------------------------------------------------------------------------

const chans = { items: [], aprs: null, max: 200, read: false };

function chRow(c) {
  const tr = el('tr', { className: c.pos === ch.APRS ? 'aprs' : '' });
  const tone = (i) => (i >= 0 ? dec((ch.CTCSS[i] / 10).toFixed(1)) : '');
  const shift = c.txHz - c.rxHz;
  const tx = c.rxOnly ? L('écoute seule') : shift === 0 ? 'simplex' : `${mhz(c.txHz)} (${shift > 0 ? '+' : '−'}${dec((Math.abs(shift) / 1e6).toFixed(3))})`;
  const edit = el('button', { className: 'icon', title: L('Modifier'), type: 'button' }, '✎');
  edit.onclick = () => editChannel(c);
  const acts = el('td', { className: 'acts' }, edit);
  if (c.pos !== ch.APRS) {
    const del = el('button', { className: 'icon', title: L('Supprimer'), type: 'button' }, '✕');
    del.onclick = () => deleteChannel(c);
    acts.append(' ', del);
  }
  tr.append(
    el('td', { className: 'num' }, c.pos === ch.APRS ? 'APRS' : String(c.pos + 1)),
    el('td', {}, c.name), el('td', { className: 'num' }, mhz(c.rxHz)), el('td', { className: 'num' }, tx),
    el('td', {}, 'LMH'[ch.powerIndex(c.powerMw)]), el('td', {}, c.wide ? '25 kHz' : dec('12.5') + ' kHz'),
    el('td', {}, (c.am ? 'AM' : c.discri ? 'DISC' : 'FM') + (c.rxDcs || c.txDcs ? ' · DCS' : '') + (c.scan ? ' · scan' : '')),
    el('td', { className: 'num' }, tone(c.rxTone)), el('td', { className: 'num' }, tone(c.txTone)),
    el('td', {}, ch.locatorOf(c.lat, c.lon)), acts);
  return tr;
}

function renderChannels() {
  const rows = chans.items.map(chRow);
  if (chans.aprs) rows.push(chRow(chans.aprs));
  $('ch-table').tBodies[0].replaceChildren(...rows);
  $('ch-empty').hidden = chans.read;
  $('ch-count').textContent = chans.read ? L`${chans.items.length} sur ${chans.max}` : '';
  $('ch-export').disabled = !chans.items.length;
}

$('ch-read').onclick = () => withRadio('ch', async (s) => {
  const all = await ch.readAll(s, (d, n) => meter('ch-meter', d, n, L`canal ${d} sur ${n}`));
  Object.assign(chans, { items: all.items, aprs: all.aprs, max: all.max, read: true });
  renderChannels();
  countOnce(`envoi/${linkedRadio()}/canaux`);
  return L`${all.items.length} canal(aux) lus.`;
});

function fillTones(sel, v) {
  sel.replaceChildren(el('option', { value: '-1' }, L('aucun')),
    ...ch.CTCSS.map((t, i) => el('option', { value: String(i) }, dec((t / 10).toFixed(1)) + ' Hz')));
  sel.value = String(v);
}

function editChannel(c0) {
  const f = $('ch-form'), d = $('ch-edit');
  const isNew = c0.pos === ch.NEW;
  $('ch-edit-title').textContent = isNew ? L('Nouveau canal') : c0.pos === ch.APRS ? L('Canal APRS') : L`Canal ${c0.pos + 1}`;
  f.name.value = c0.name;
  f.loc.value = ch.locatorOf(c0.lat, c0.lon);
  f.rx.value = (c0.rxHz / 1e6).toFixed(5);
  f.tx.value = c0.txHz === c0.rxHz ? '' : (c0.txHz / 1e6).toFixed(5);
  f.pwr.value = String(ch.powerIndex(c0.powerMw));
  f.wide.value = c0.wide ? '1' : '0';
  f.mod.value = c0.am ? 'am' : c0.discri ? 'disc' : 'fm';
  f.rxonly.checked = c0.rxOnly;
  // la liste de scan : seulement sur le poste qui balaie ; ailleurs le drapeau est gardé tel quel
  const canScan = linkedRadio() === 'rt950' && c0.pos !== ch.APRS;
  f.scan.checked = !!c0.scan;
  f.scan.closest('label').hidden = !canScan;
  fillTones(f.rxtone, c0.rxTone);
  fillTones(f.txtone, c0.txTone);
  $('ch-edit-note').textContent = c0.rxDcs || c0.txDcs ? L('Ce canal a un code DCS : il est conservé tel quel.') : '';
  d.onclose = () => {
    if (d.returnValue !== 'yes') return;
    const num = (v) => Math.round(parseFloat(v.replace(',', '.')) * 1e6);
    const rx = num(f.rx.value), tx = f.tx.value.trim() ? num(f.tx.value) : rx;
    if (!(rx > 1e6 && rx < 4e9) || !(tx > 1e6 && tx < 4e9)) { result('ch-result', L('Fréquence illisible : canal non enregistré.'), 'bad'); return; }
    const c = { ...c0, name: f.name.value.trim().slice(0, 16), rxHz: rx, txHz: tx, powerMw: ch.POWERS[+f.pwr.value],
      wide: f.wide.value === '1', am: f.mod.value === 'am', discri: f.mod.value === 'disc', rxOnly: f.rxonly.checked,
      scan: canScan ? f.scan.checked : !!c0.scan,
      rxTone: +f.rxtone.value, txTone: +f.txtone.value };
    const loc = f.loc.value.trim();
    if (!loc) { c.lat = c.lon = null; }
    else if (loc.toUpperCase() !== ch.locatorOf(c0.lat, c0.lon)) {
      const p = ch.locatorParse(loc);
      if (!p) { result('ch-result', L('Locator illisible (attendu : JN18 ou JN18EU) : canal non enregistré.'), 'bad'); return; }
      c.lat = p.lat; c.lon = p.lon;
    }
    saveChannel(c);
  };
  d.returnValue = 'no';
  d.showModal();
}

const saveChannel = (c) => withRadio('ch', async (s) => {
  const l = await ch.write(s, c);
  if (c.pos === ch.NEW) chans.items.push({ ...c, pos: l.count - 1 });
  else if (c.pos === ch.APRS) chans.aprs = c;
  else chans.items[c.pos] = c;
  renderChannels();
  return L`Canal « ${c.name || mhz(c.rxHz)} » enregistré dans le poste.`;
});

async function deleteChannel(c) {
  if (!(await ask(L('Supprimer ce canal ?'), [L`Canal ${c.pos + 1} « ${c.name || mhz(c.rxHz)} ». Les suivants remontent d'un rang.`], L('Supprimer')))) return;
  withRadio('ch', async (s) => {
    await ch.remove(s, c.pos);
    chans.items.splice(c.pos, 1);
    chans.items.forEach((x, i) => { x.pos = i; });
    renderChannels();
    return L('Canal supprimé.');
  });
}

$('ch-add').onclick = () => {
  if (!chans.read) { result('ch-result', L('Lire d\'abord les canaux du poste.'), 'bad'); return; }
  if (chans.items.length >= chans.max) { result('ch-result', L('La mémoire des canaux du poste est pleine.'), 'bad'); return; }
  editChannel(ch.blank());
};

$('ch-export').onclick = () => {
  const blob = new Blob(['﻿' + ch.toCsv(chans.items)], { type: 'text/csv' });
  const a = el('a', { href: URL.createObjectURL(blob), download: `canaux_${state.radio}_${new Date().toISOString().slice(0, 10)}.csv` });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
};

$('ch-import').onclick = () => {
  if (!chans.read) { result('ch-result', L('Lire d\'abord les canaux du poste.'), 'bad'); return; }
  $('ch-file').value = '';
  $('ch-file').click();
};
$('ch-file').onchange = async () => {
  const f = $('ch-file').files[0];
  if (!f) return;
  let list;
  try { list = ch.fromCsv(await f.text()); } catch (e) { result('ch-result', why(e), 'bad'); return; }
  const room = chans.max - chans.items.length;
  if (!list.length) { result('ch-result', L('Aucun canal lisible dans ce fichier.'), 'bad'); return; }
  if (list.length > room) { result('ch-result', L`Le fichier a ${list.length} canaux, il reste ${room} places dans le poste.`, 'bad'); return; }
  if (!(await ask(L('Ajouter ces canaux ?'), [L`${list.length} canal(aux) de « ${f.name} » seront ajoutés à la suite des ${chans.items.length} du poste. Rien n'est effacé.`], L('Ajouter')))) return;
  withRadio('ch', async (s) => {
    let n = 0;
    try {
      for (const c of list) {
        const l = await ch.write(s, c);
        chans.items.push({ ...c, pos: l.count - 1 });
        meter('ch-meter', ++n, list.length, L`canal ${n} sur ${list.length}`);
      }
    } finally { renderChannels(); }
    return L`${n} canal(aux) ajoutés.`;
  });
};

// ---- photo SSTV ------------------------------------------------------------------------------------

const photo = { img: null, zoom: 1, panX: 0, panY: 0, jpeg: null, abort: null, timer: 0 };
const phDef = () => { const [w, h] = $('ph-def').value.split('x').map(Number); return { w, h }; };

/** Le cadre envoyé, en fractions de la photo : aux proportions de l'image du poste. */
function cropRect(zoom = photo.zoom, panX = photo.panX, panY = photo.panY) {
  const { w: dw, h: dh } = phDef();
  const want = dw / dh, have = photo.img.width / photo.img.height;
  let w = have > want ? want / have : 1, h = have > want ? 1 : have / want;
  w /= zoom; h /= zoom;
  const cx = 0.5 + (panX * (1 - w)) / 2, cy = 0.5 + (panY * (1 - h)) / 2;
  return { x: cx - w / 2, y: cy - h / 2, w, h };
}

function drawPhoto() {
  if (!photo.img) return;
  const { w, h } = phDef();
  const cv = $('ph-canvas');
  if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
  const r = cropRect(), g = cv.getContext('2d');
  g.imageSmoothingQuality = 'high';
  g.drawImage(photo.img, r.x * photo.img.width, r.y * photo.img.height, r.w * photo.img.width, r.h * photo.img.height, 0, 0, w, h);
  clearTimeout(photo.timer);
  photo.timer = setTimeout(encodePhoto, 150);
}

async function encodePhoto() {
  const q = +$('ph-q').value / 100;
  const blob = await new Promise((res) => $('ph-canvas').toBlob(res, 'image/jpeg', q));
  const data = new Uint8Array(await blob.arrayBuffer());
  // le poste ne décode que le JPEG de base : un JPEG progressif (marqueur FFC2) serait refusé
  let progressive = false;
  for (let i = 2; i + 3 < data.length && data[i] === 0xff;) {
    if (data[i + 1] === 0xc2) { progressive = true; break; }
    if (data[i + 1] === 0xda) break;
    i += 2 + ((data[i + 2] << 8) | data[i + 3]);
  }
  photo.jpeg = progressive ? null : data;
  const { w, h } = phDef();
  facts('ph-facts', [[L('Image'), `${w} × ${h}`], [L('Poids'), progressive ? L('ce navigateur produit un JPEG que le poste ne lit pas') : kb(data.length)]]);
  refreshLinkUi();
}

async function loadPhoto(file) {
  if (!file) return;
  try {
    photo.img = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch { result('ph-result', L('Cette image ne s\'ouvre pas.'), 'bad'); return; }
  photo.zoom = 1; photo.panX = photo.panY = 0;
  $('ph-zoom').value = '1';
  $('ph-drop').hidden = true;
  result('ph-result', '');
  drawPhoto();
}
$('ph-file').onchange = () => loadPhoto($('ph-file').files[0]);
$('ph-def').onchange = drawPhoto;
$('ph-q').oninput = () => { $('ph-q-out').textContent = $('ph-q').value; drawPhoto(); };

function setZoom(z, fx = 0.5, fy = 0.5) {
  if (!photo.img) return;
  // le point de la photo sous le curseur reste sous le curseur
  const a = cropRect();
  const px = a.x + fx * a.w, py = a.y + fy * a.h;
  photo.zoom = Math.min(6, Math.max(1, z));
  const b = cropRect(photo.zoom, 0, 0);
  const cx = Math.min(1 - b.w / 2, Math.max(b.w / 2, px - (fx - 0.5) * b.w));
  const cy = Math.min(1 - b.h / 2, Math.max(b.h / 2, py - (fy - 0.5) * b.h));
  photo.panX = b.w < 1 ? ((cx - 0.5) * 2) / (1 - b.w) : 0;
  photo.panY = b.h < 1 ? ((cy - 0.5) * 2) / (1 - b.h) : 0;
  $('ph-zoom').value = String(photo.zoom);
  drawPhoto();
}
$('ph-zoom').oninput = () => setZoom(+$('ph-zoom').value);
{
  const stage = $('ph-stage');
  let drag = null;
  stage.addEventListener('wheel', (e) => {
    if (!photo.img) return;
    e.preventDefault();
    const b = stage.getBoundingClientRect();
    setZoom(photo.zoom * (e.deltaY < 0 ? 1.12 : 1 / 1.12), (e.clientX - b.left) / b.width, (e.clientY - b.top) / b.height);
  }, { passive: false });
  stage.addEventListener('pointerdown', (e) => {
    if (!photo.img) return;
    stage.setPointerCapture(e.pointerId);
    stage.classList.add('dragging');
    const r = cropRect();
    drag = { x: e.clientX, y: e.clientY, cx: r.x + r.w / 2, cy: r.y + r.h / 2 };
  });
  stage.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const b = stage.getBoundingClientRect(), r = cropRect(photo.zoom, 0, 0);
    const cx = Math.min(1 - r.w / 2, Math.max(r.w / 2, drag.cx - ((e.clientX - drag.x) / b.width) * r.w));
    const cy = Math.min(1 - r.h / 2, Math.max(r.h / 2, drag.cy - ((e.clientY - drag.y) / b.height) * r.h));
    photo.panX = r.w < 1 ? ((cx - 0.5) * 2) / (1 - r.w) : 0;
    photo.panY = r.h < 1 ? ((cy - 0.5) * 2) / (1 - r.h) : 0;
    drawPhoto();
  });
  const end = () => { drag = null; stage.classList.remove('dragging'); };
  stage.addEventListener('pointerup', end);
  stage.addEventListener('pointercancel', end);
  stage.addEventListener('dragover', (e) => { e.preventDefault(); stage.classList.add('over'); });
  stage.addEventListener('dragleave', () => stage.classList.remove('over'));
  stage.addEventListener('drop', (e) => { e.preventDefault(); stage.classList.remove('over'); loadPhoto(e.dataTransfer.files[0]); });
}

$('ph-send').onclick = async () => {
  if (!photo.jpeg) return;
  photo.abort = new AbortController();
  $('ph-cancel').hidden = false;
  await transfer('ph', photo.jpeg, FORMAT.JPEG, 'picture', photo.abort.signal);
  $('ph-cancel').hidden = true;
};
$('ph-cancel').onclick = () => photo.abort && photo.abort.abort();

// ---- satellites ------------------------------------------------------------------------------------

let satCat = null;
let satChoice = store.get('sats', {});       // norad -> true / false, quand l'utilisateur a tranché

async function loadSats() {
  if (satCat) return;
  try {
    const r = await fetch('data/sats.json', { cache: 'no-cache' });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    satCat = await r.json();
    for (const s of satCat.sats) s.keep = sat.pick(s.tx).map((i) => s.tx[i]);
  } catch (e) {
    result('sat-result', L('Catalogue des satellites indisponible : ') + why(e), 'bad');
    return;
  }
  renderSats();
  renderRadioFacts();
}

const satOn = (s) => (s.norad in satChoice ? satChoice[s.norad] : sat.workable(s.tx)) && s.keep.length > 0;

function renderSats() {
  if (!satCat) return;
  const q = $('sat-search').value.trim().toLowerCase();
  const list = satCat.sats.filter((s) => !q || s.name.toLowerCase().includes(q) || s.short.toLowerCase().includes(q) || String(s.norad).includes(q))
    .sort((a, b) => satOn(b) - satOn(a) || (b.tx.length > 0) - (a.tx.length > 0) || a.short.localeCompare(b.short));
  const now = Date.now() / 1000;
  $('sat-table').tBodies[0].replaceChildren(...list.map((s) => {
    const box = el('input', { type: 'checkbox', checked: satOn(s), disabled: !s.keep.length });
    box.setAttribute('aria-label', L('Envoyer ') + s.short);
    box.onchange = () => {
      if (box.checked && satCat.sats.filter(satOn).length >= sat.MAX_SATS) { box.checked = false; result('sat-result', L`Le poste prend ${sat.MAX_SATS} satellites au plus.`, 'bad'); return; }
      satChoice[s.norad] = box.checked;
      store.set('sats', satChoice);
      tr.className = box.checked ? '' : 'off';
      countSats();
    };
    const txs = el('div', { className: 'txs' }, ...s.keep.map((t) => {
      const up = t.u ? ` ↑${mhz(t.u)}` : '';
      const tone = t.c ? ` ${dec((t.c / 10).toFixed(1))} Hz` : '';
      return el('span', { className: 'tx' + (sat.decodable(t.x) ? ' dec' : ''), title: L`${sat.MODE_NAMES[t.m]} — décodeur : ${sat.DEC_NAMES[t.x]}` }, `${t.l} ↓${mhz(t.d)}${up}${tone}`);
    }));
    if (!s.keep.length) txs.append(el('span', { className: 'hint' }, L('aucune fréquence connue à portée du poste')));
    const age = Math.max(0, Math.round((now - sat.elements(s.l1, s.l2).epoch) / 86400));
    const tr = el('tr', { className: satOn(s) ? '' : 'off' },
      el('td', {}, box), el('td', {}, el('b', {}, s.short), s.name !== s.short ? el('div', { className: 'hint' }, s.name) : ''),
      el('td', { className: 'num' }, String(s.norad)), el('td', {}, txs),
      el('td', { className: 'hint' }, age === 0 ? L("aujourd'hui") : L`il y a ${age} j`));
    return tr;
  }));
  countSats();
}
function countSats() {
  if (satCat) $('sat-count').textContent = L`${satCat.sats.filter(satOn).length} choisis sur ${sat.MAX_SATS} au plus`;
}
$('sat-search').oninput = renderSats;
$('sat-auto').onclick = () => { satChoice = {}; store.set('sats', satChoice); renderSats(); };
$('sat-none').onclick = () => { satChoice = {}; for (const s of satCat?.sats || []) satChoice[s.norad] = false; store.set('sats', satChoice); renderSats(); };

$('sat-send').onclick = async () => {
  if (!satCat) return;
  const sel = satCat.sats.filter(satOn).sort((a, b) => a.short.localeCompare(b.short)).slice(0, sat.MAX_SATS)
    .map((s) => ({ short: s.short, norad: s.norad, l1: s.l1, l2: s.l2, txs: s.keep }));
  if (!sel.length) { result('sat-result', L('Aucun satellite choisi.'), 'bad'); return; }
  // la date de la table ne change que si son contenu change
  const body = sat.build(sel, 0);
  let h = 2166136261;
  for (const b of body) h = Math.imul(h ^ b, 16777619) >>> 0;
  let made = store.get('satMade', { h: 0, at: 0 });
  if (made.h !== h || !made.at) { made = { h, at: Math.floor(Date.now() / 1000) }; store.set('satMade', made); }
  await state.session.exclusive(() => state.session.setTime());
  await transfer('sat', sat.build(sel, made.at), FORMAT.SAT, 'sat');
};

// ---- patch SSB ------------------------------------------------------------------------------------

let ssbPatch = null;
$('ssb-file').onchange = async () => {
  const f = $('ssb-file').files[0];
  ssbPatch = null;
  if (!f) { refreshLinkUi(); return; }
  result('ssb-found', L('Recherche du patch…'));
  try {
    ssbPatch = await ssb.extract(new Uint8Array(await f.arrayBuffer()));
  } catch (e) { result('ssb-found', why(e), 'bad'); refreshLinkUi(); return; }
  if (ssbPatch) result('ssb-found', L`Patch trouvé dans « ${f.name} » : ${ssbPatch.length} octets, empreinte vérifiée.`, 'ok');
  else result('ssb-found', L`Pas de patch dans « ${f.name} ». Il faut le fichier de mise à jour d'origine du constructeur (.BTF du RT-950 ou .binX du RM-08) : nos firmwares ne le contiennent pas.`, 'bad');
  refreshLinkUi();
};
$('ssb-send').onclick = () => ssbPatch && transfer('ssb', ssbPatch, FORMAT.SSB, 'ssb');

// ---- départ -------------------------------------------------------------------------------------------

async function start() {
  const missing = [];
  if (!support.serial) missing.push(L('le port série'));
  if (!support.hid) missing.push(L('l\'USB'));
  if (!support.bluetooth) missing.push(L('le Bluetooth'));
  if (missing.length === 1 && !support.bluetooth && LINUX && CHROMIUM) {
    $('support').hidden = false;
    $('support').textContent = NO_BT + L(' Le flash du firmware, lui, marche sans cela.');
  } else if (missing.length) {
    $('support').hidden = false;
    $('support').textContent = missing.length === 3
      ? L('Ce navigateur ne donne aux pages web ni le port série, ni l\'USB, ni le Bluetooth : la page se consulte, mais ne peut pas parler au poste. Utiliser Chrome, Edge ou Opera sur ordinateur.')
      : L`Ce navigateur ne donne pas ${missing.join(L(' ni '))} aux pages web : une partie des fonctions manquera (voir l'onglet Aide).`;
  }
  try {
    state.radios = await (await fetch('radios.json', { cache: 'no-cache' })).json();
  } catch (e) {
    $('support').hidden = false;
    $('support').textContent = L('La page n\'a pas pu charger la liste des postes : ') + why(e);
    return;
  }
  try {
    const r = await fetch('firmware/manifest.json', { cache: 'no-cache' });
    if (r.ok) state.manifest = await r.json();
  } catch { /* pas de copie des publications : fichiers locaux seulement */ }
  fbVersions();
  if (state.manifest) $('help-built').textContent = L`Publications recopiées le ${new Date(state.manifest.generated).toLocaleString(LOCALE)}.`;
  if (!state.radios[state.radio]) state.radio = Object.keys(state.radios)[0];
  const want = location.hash.slice(1);
  showTab(document.querySelector(`[data-tab="${CSS.escape(want)}"]`) ? want : 'firmware');
  selectRadio(state.radio);
  renderApp();
  renderChannels();
  facts('ph-facts', [[L('Image'), L('aucune photo choisie')]]);
  refreshLinkUi();
  if (COUNTER) {
    onCounts((c) => { counts = c; renderRadios(); renderCounts(); renderAppCount(); });
    refreshCounts();
    countOnce('visite');
  }
}

// ---- application Android : la dernière publication de son dépôt, téléchargée depuis GitHub ------

function renderApp() {
  const app = state.manifest?.app;
  $('app-none').hidden = !!app;
  $('app-get').hidden = !app;
  if (!app) return;
  const f = app.file;
  facts('app-facts', [[L('Version'), `${app.name} — ${day(app.published)}`],
    [L('Fichier'), `${f.name} — ${(f.size / 1048576).toLocaleString(LOCALE, { maximumFractionDigits: 1 })} ${L('Mo')}`],
    ...(f.sha256 ? [['SHA-256', f.sha256]] : [])]);
  const get = $('app-get');
  get.href = f.url;
  // un téléchargement lancé d'ici : compté une fois par session, le lien fait le reste
  get.onclick = () => { countOnce('appli/telechargement'); };
  const notes = $('app-notes');
  const en = LANG === 'en' && app.notes_en;
  notes.hidden = !app.notes;
  notes.querySelector('summary').textContent = en || LANG === 'fr' ? L('Notes de cette version') : L('Notes de cette version (en français)');
  notes.querySelector('pre').textContent = en || app.notes;
  renderAppCount();
}

function renderAppCount() {
  if (!counts) return;
  const n = counts['appli/telechargement'] || 0;
  $('app-count').textContent = L`${n.toLocaleString(LOCALE)} téléchargement(s) depuis cette page`;
}

/** Liste des versions du formulaire « Bug / demande » : posée plus bas, si le formulaire existe. */
let fbVersions = () => {};

function renderCounts() {
  const rows = [];
  const n = (k) => (counts[k] || 0).toLocaleString(LOCALE);
  for (const [id, r] of Object.entries(state.radios)) {
    rows.push(el('tr', {}, el('td', {}, r.name), el('td', { className: 'num' }, n(`flash/${id}/ok`)), el('td', { className: 'num' }, n(`flash/${id}/echec`)),
      el('td', { className: 'num' }, n(`liaison/${id}/cable`)), el('td', { className: 'num' }, n(`liaison/${id}/bluetooth`)),
      el('td', { className: 'num' }, n(`envoi/${id}/canaux`)), el('td', { className: 'num' }, n(`envoi/${id}/photo`)),
      el('td', { className: 'num' }, n(`envoi/${id}/satellites`)), el('td', { className: 'num' }, n(`envoi/${id}/ssb`))));
  }
  $('use-table').tBodies[0].replaceChildren(...rows);
  $('use-visits').textContent = L`${n('visite')} visite(s) de la page.`;
  $('use-app').textContent = L`${n('appli/telechargement')} téléchargement(s) de l'application Android.`;
  $('use-card').hidden = false;
}
start();

export { LinkError };

// ---- messages des utilisateurs -----------------------------------------------------------------

if (FEEDBACK) {
  const WHY = {
    short: L('Le message est trop court : décrivez ce qui se passe en quelques mots.'),
    long: L('Le message est trop long (4000 caractères au plus).'),
    rate: L('Trop de messages envoyés depuis une heure : réessayez plus tard.'),
    network: L('Le serveur ne répond pas : vérifiez la connexion et réessayez.'),
    name: L("Indiquez un pseudo (2 caractères au moins) : il est affiché avec le message et permet de suivre l'échange."),
    gone: L("Ce message n'est plus affiché, ou il a déjà trop de commentaires."),
  };
  // le pseudo est gardé par le navigateur, pour le message suivant et les commentaires
  const NAME_KEY = 'mrx.fb.name';
  const savedName = () => { try { return localStorage.getItem(NAME_KEY) || ''; } catch { return ''; } };
  const keepName = (v) => { try { localStorage.setItem(NAME_KEY, v); } catch { /* navigation privée */ } };
  $('fb-name').value = savedName();
  let openId = '';      // le message dont le formulaire de commentaire est ouvert
  // Les messages écrits dans l'autre langue sont traduits par le traducteur intégré au navigateur
  // (Chrome et Edge récents), sur l'appareil : rien n'est envoyé à un service. Sans lui, ou si la
  // langue n'est pas gérée, le texte reste tel qu'il a été écrit. Un message d'avant cette fonction
  // ne dit pas sa langue : il est pris pour du français.
  const translators = {};
  const translator = async (from, asked) => {
    if (!('Translator' in self)) return null;
    if (translators[from]) return translators[from];
    try {
      const pair = { sourceLanguage: from, targetLanguage: LANG };
      const st = await self.Translator.availability(pair);
      if (st === 'unavailable') return null;
      if (st !== 'available' && !asked) return 'ask';       // à télécharger : il faut un clic
      return (translators[from] = await self.Translator.create(pair));
    } catch { return null; }
  };
  const translateList = async (nodes, asked) => {
    let ask = false;
    for (const nd of nodes) {
      if (nd.done) continue;
      const t = await translator(nd.lang, asked);
      if (t === 'ask') { ask = true; continue; }
      if (!t) continue;
      try {
        nd.p.textContent = await t.translate(nd.text);
        nd.p.title = nd.text;                               // le texte d'origine, au survol
        nd.p.after(el('p', { className: 'fb-auto' }, L("Traduction automatique par le navigateur ; le texte d'origine apparaît au survol.")));
        nd.done = true;
      } catch { /* ce texte reste tel quel */ }
    }
    const btn = $('fb-translate');
    btn.hidden = !ask;
    btn.onclick = () => { btn.hidden = true; translateList(nodes, true); };
  };
  // Le formulaire de commentaire d'un message, ouvert par son bouton.
  const replyForm = (it) => {
    const name = el('input', { type: 'text', maxLength: 30, value: $('fb-name').value.trim() || savedName(), autocomplete: 'nickname' });
    const text = el('textarea', { rows: 3, maxLength: 1500 });
    const out = el('p', { className: 'result', role: 'status' });
    const send = el('button', { className: 'primary' }, L('Envoyer le commentaire'));
    send.addEventListener('click', async () => {
      const n = name.value.trim(), t = text.value.trim();
      if (n.length < 2) { out.textContent = WHY.name; return; }
      if (t.length < 2) { out.textContent = L('Le commentaire est trop court.'); return; }
      send.disabled = true;
      out.textContent = L('Envoi…');
      const err = await sendFeedback({ reply: it.id, name: n, text: t, web: $('fb-web').value, lang: LANG });
      send.disabled = false;
      if (err) {
        out.textContent = err === 'long' ? L('Le commentaire est trop long (1500 caractères au plus).')
          : err === 'short' ? L('Le commentaire est trop court.')
          : WHY[err] || L("Le commentaire n'est pas parti : réessayez plus tard.");
        return;
      }
      keepName(n);
      if (!$('fb-name').value) $('fb-name').value = n;
      openId = '';
      await showList();
      $('fb-result').textContent = L('Commentaire envoyé, merci.');
    });
    return el('div', { className: 'fb-reply-form' },
      el('div', { className: 'field' }, el('label', {}, L('Votre pseudo')), name),
      el('div', { className: 'field' }, el('label', {}, L('Votre commentaire')), text),
      el('div', { className: 'run' }, send), out);
  };
  const KIND = { bug: L('Bug'), idee: L('Évolution'), autre: L('Autre') };
  const STATE = { seen: L('pris en compte'), done: L('fait') };
  const RADIO = { rt950: 'RT-950', rd55: 'RD-55', rm08: 'RM-08', site: L('Cette page') };
  async function showList() {
    const items = await listFeedback(), box = $('fb-list'), other = [];
    // un texte et son en-tête ; noté pour la traduction s'il n'est pas dans la langue de la page
    const said = (o, head) => {
      const p = el('p', { className: 'fb-text' }, o.text), lang = o.lang === 'en' ? 'en' : 'fr';
      if (lang !== LANG) other.push({ p, text: o.text, lang });
      return [head, p];
    };
    box.replaceChildren(...items.map((it) => {
      const btn = el('button', { className: 'fb-reply-btn' }, L('Commenter'));
      btn.addEventListener('click', () => { openId = openId === it.id ? '' : it.id; showList(); });
      return el('li', { className: 'fb-item' + (it.state === 'done' ? ' done' : '') },
        ...said(it, el('p', { className: 'fb-head' },
          el('span', { className: 'tag' }, KIND[it.kind] || it.kind), ' ',
          el('strong', {}, RADIO[it.radio] || it.radio),
          it.version ? ` · ${it.version}` : '', it.name ? ` · ${it.name}` : '', ` · ${day(it.day)}`,
          STATE[it.state] ? el('span', { className: 'fb-state' }, ` · ${STATE[it.state]}`) : '')),
        ...(Array.isArray(it.replies) && it.replies.length ? [el('ul', { className: 'fb-replies' },
          ...it.replies.map((r) => el('li', {},
            ...said(r, el('p', { className: 'fb-head' }, el('strong', {}, r.name || '?'), ` · ${day(r.day)}`)))))] : []),
        btn, ...(openId === it.id ? [replyForm(it)] : []));
    }));
    $('fb-list-card').hidden = !items.length;
    translateList(other, false);
  }
  showList();
  $('tab-report-btn').hidden = false;
  $('fb-radio').value = state.radio;
  // Les versions proposées sont celles du poste choisi (publications recopiées
  // sur ce site) ; « Autre » ouvre le champ libre, pour un build qui n'y est pas.
  fbVersions = () => {
    const id = $('fb-radio').value, sel = $('fb-fw'), was = sel.value;
    const rels = state.manifest?.radios[id]?.releases || [];
    sel.replaceChildren(el('option', { value: '' }, L('Je ne sais pas')),
      ...rels.map((r) => el('option', { value: r.tag }, `${r.tag}${r.prerelease ? L(' (pré-version)') : ''}`)),
      el('option', { value: '*' }, L('Autre')));
    if ([...sel.options].some((o) => o.value === was)) sel.value = was;
    $('fb-fw-field').hidden = id === 'site';
    $('fb-version-field').hidden = id === 'site' || sel.value !== '*';
  };
  $('fb-radio').addEventListener('change', () => { $('fb-fw').value = ''; fbVersions(); });
  $('fb-fw').addEventListener('change', fbVersions);
  fbVersions();
  $('fb-send').addEventListener('click', async () => {
    const text = $('fb-text').value.trim(), out = $('fb-result'), name = $('fb-name').value.trim();
    if (name.length < 2) { out.textContent = WHY.name; return; }
    if (text.length < 10) { out.textContent = WHY.short; return; }
    $('fb-send').disabled = true;
    out.textContent = L('Envoi…');
    const err = await sendFeedback({
      kind: $('fb-kind').value, radio: $('fb-radio').value,
      version: $('fb-radio').value === 'site' ? '' : $('fb-fw').value === '*' ? $('fb-version').value : $('fb-fw').value,
      name, contact: $('fb-contact').value, text, web: $('fb-web').value, lang: LANG,
    });
    $('fb-send').disabled = false;
    if (err) { out.textContent = WHY[err] || L("Le message n'est pas parti : réessayez plus tard."); return; }
    out.textContent = L('Message envoyé, merci.');
    keepName(name);
    $('fb-text').value = '';
    showList();
  });
}
