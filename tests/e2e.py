#!/usr/bin/env python3
"""Essai de l'interface dans Chrome, contre de faux postes (tests/fakes.js).

  python3 -m http.server 8950 &        (à la racine du site, après « npm run sync »)
  python3 tests/e2e.py [fichier de mise à jour d'origine, pour le patch SSB]

Pilote la page par le protocole de débogage de Chrome : flash des trois
postes, connexion Bluetooth, canaux, photo, satellites, patch SSB.
"""
import asyncio, json, os, subprocess, sys, tempfile, time, urllib.request
import websockets

HERE = os.path.dirname(os.path.abspath(__file__))
URL = "http://localhost:8950/?lang=fr"      # le banc lit les textes français
PORT = 9357
SHOTS = os.environ.get("SHOTS", "")


class Page:
    def __init__(self, ws):
        self.ws, self.n, self.errors = ws, 0, []

    async def cmd(self, method, **params):
        self.n += 1
        me = self.n
        await self.ws.send(json.dumps({"id": me, "method": method, "params": params}))
        while True:
            m = json.loads(await self.ws.recv())
            if m.get("method") == "Runtime.exceptionThrown":
                d = m["params"]["exceptionDetails"]
                self.errors.append(d.get("exception", {}).get("description") or d.get("text"))
            elif m.get("method") == "Runtime.consoleAPICalled" and m["params"]["type"] in ("error", "warning"):
                self.errors.append(" ".join(str(a.get("value", a.get("description"))) for a in m["params"]["args"]))
            if m.get("id") == me:
                if "error" in m:
                    raise RuntimeError(f"{method}: {m['error']}")
                return m["result"]

    async def js(self, expr):
        r = await self.cmd("Runtime.evaluate", expression=expr, awaitPromise=True, returnByValue=True)
        if "exceptionDetails" in r:
            raise RuntimeError(r["exceptionDetails"].get("exception", {}).get("description", str(r)))
        return r["result"].get("value")

    async def wait(self, expr, what, timeout=60):
        end = time.time() + timeout
        while time.time() < end:
            if await self.js(expr):
                return
            await asyncio.sleep(0.1)
        state = await self.js("[...document.querySelectorAll('.result')].map(e=>e.id+': '+e.textContent).join(' | ') + ' || ' + document.getElementById('log').textContent.slice(-600)")
        raise AssertionError(f"attente dépassée : {what}\n  {state}")

    async def shot(self, name):
        if SHOTS:
            r = await self.cmd("Page.captureScreenshot", format="png")
            import base64
            open(os.path.join(SHOTS, name + ".png"), "wb").write(base64.b64decode(r["data"]))


SAME = """(async (got, path, skip) => {
  const want = new Uint8Array(await (await fetch(path)).arrayBuffer()).subarray(skip);
  if (got.length < want.length) return 'court : ' + got.length + ' / ' + want.length;
  for (let i = 0; i < want.length; i++) if (got[i] !== want[i]) return 'différent en ' + i;
  return 'identique';
})"""


async def flash(p, index, name, got, path_expr, skip=0):
    await p.js(f"document.querySelectorAll('#radios button')[{index}].click()")
    await p.wait("!document.getElementById('fw-go').disabled", f"{name} : fichier prêt")
    await p.js("document.getElementById('fw-go').click()")
    await p.wait("document.getElementById('ask').open", f"{name} : confirmation")
    await p.js("document.getElementById('ask-yes').click()")
    await p.wait("document.getElementById('fw-result').className.includes('ok') || document.getElementById('fw-result').className.includes('bad')", f"{name} : fin du flash", 120)
    res = await p.js("document.getElementById('fw-result').textContent")
    assert "envoyé" in res.lower(), f"{name} : {res}"
    same = await p.js(f"{SAME}(window.__fake.{got}, {path_expr}, {skip})")
    assert same == "identique", f"{name} : image reçue par le faux chargeur {same}"
    print(f"ok  flash {name} : {res}")


async def run(stock):
    targets = json.load(urllib.request.urlopen(f"http://localhost:{PORT}/json"))
    ws_url = next(t["webSocketDebuggerUrl"] for t in targets if t["type"] == "page")
    async with websockets.connect(ws_url, max_size=None) as ws:
        p = Page(ws)
        await p.cmd("Runtime.enable")
        await p.cmd("Page.enable")
        await p.cmd("DOM.enable")
        await p.cmd("Page.addScriptToEvaluateOnNewDocument", source=open(os.path.join(HERE, "fakes.js")).read())
        await p.cmd("Page.navigate", url=URL)
        await p.wait("document.querySelectorAll('#radios button').length === 3", "page chargée")
        path = "(m => m.files.find(f => f.role === 'firmware').path)"
        man = "(await (await fetch('firmware/manifest.json')).json()).radios"

        # --- firmware des trois postes ---
        await p.js("window.__fake.serialKind = 'rt950'")
        await flash(p, 0, "RT-950", "rt950", "'firmware/rt950/' + document.getElementById('fw-release').value + '/sarsat_rt950.BTF'")
        assert await p.js("window.__fake.rt950Done === true")
        await p.js(f"(async () => {{ const r = {man}; const f = r.rd55.releases[0].files[0]; window.__fake.serialKind = 'rd55'; window.__fake.rd55Size = f.size - 0x50; }})()")
        await flash(p, 1, "RD-55", "rd55", "'firmware/rd55/' + document.getElementById('fw-release').value + '/sarsat_rd55.dat'", 0x50)
        assert await p.js("window.__fake.rd55Done === true"), "RD-55 : somme finale fausse"
        await flash(p, 2, "RM-08", "rm08", "'firmware/rm08/' + document.getElementById('fw-release').value + '/sarsat_rm08.binX'")
        assert await p.js("window.__fake.rm08Done === true")
        await p.shot("e2e_flash")

        # --- liaison par le câble (RT-950) : mêmes trames, texte de console mêlé ---
        await p.js("window.__fake.serialKind = 'link'; document.querySelectorAll('#radios button')[0].click()")
        assert await p.js("!document.getElementById('cable-btn').hidden"), "pas de bouton Câble pour le RT-950"
        await p.js("document.getElementById('cable-btn').click()")
        await p.wait("document.getElementById('link-text').textContent.includes('connecté par le câble')", "connexion par le câble")
        await p.js("document.querySelector('[data-tab=channels]').click(); document.getElementById('ch-read').click()")
        await p.wait("document.getElementById('ch-result').textContent.includes('lus')", "lecture des canaux par le câble")
        print("ok  câble : " + await p.js("document.getElementById('link-text').textContent"))
        await p.js("document.getElementById('link-btn').click()")
        await p.wait("document.getElementById('link-text').textContent.includes('non connecté')", "déconnexion du câble")
        await p.js("document.querySelector('[data-tab=firmware]').click()")
        assert await p.js("document.querySelectorAll('#radios button')[1].click() || document.getElementById('cable-btn').hidden"), "bouton Câble montré pour le RD-55"

        # --- liaison : le poste simulé se dit RM-08, la page doit le suivre ---
        await p.js("document.querySelectorAll('#radios button')[1].click()")
        await p.js("document.getElementById('link-btn').click()")
        await p.wait("document.getElementById('link-text').textContent.includes('RM-08 connecté')", "connexion Bluetooth")
        assert await p.js("document.querySelectorAll('#radios button')[2].getAttribute('aria-checked') === 'true'"), "le poste choisi n'a pas suivi le modèle annoncé"
        assert await p.js("window.__fake.radio.time > 1700000000"), "heure non envoyée au poste"
        print("ok  connexion : " + await p.js("document.getElementById('link-text').textContent") + " — " + (await p.js("document.getElementById('log').textContent.trim().split('\\n').slice(-2)[0]")))

        # --- canaux ---
        await p.js("document.querySelector('[data-tab=channels]').click(); document.getElementById('ch-read').click()")
        await p.wait("document.getElementById('ch-result').textContent.includes('lus')", "lecture des canaux")
        await p.js("document.getElementById('ch-add').click()")
        await p.wait("document.getElementById('ch-edit').open", "éditeur de canal")
        await p.js("""(() => { const f = document.getElementById('ch-form');
          f.name.value = 'F1ZRE'; f.rx.value = '430,325'; f.tx.value = '439.725'; f.loc.value = 'jn19tn';
          f.pwr.value = '2'; f.wide.value = '0'; f.txtone.value = '2';
          f.querySelector('button.primary').click(); })()""")
        await p.wait("document.getElementById('ch-result').textContent.includes('enregistré')", "écriture du canal")
        ch0 = await p.js("window.__fake.radio.chans[0]")
        rx = int.from_bytes(bytes(ch0[0:4]), "little"); tx = int.from_bytes(bytes(ch0[4:8]), "little")
        assert (rx, tx) == (430325000, 439725000), (rx, tx)
        assert int.from_bytes(bytes(ch0[8:12]), "little") == 5000 and ch0[12] == 0 and ch0[15] == 0x82 and ch0[14] == 0
        assert bytes(ch0[18:23]) == b"F1ZRE" and len(ch0) == 42
        lat = int.from_bytes(bytes(ch0[34:38]), "little", signed=True) / 1e6
        assert 49.5 < lat < 49.6, lat
        csv = "nom;rx_mhz;tx_mhz;puissance;largeur;modulation;ecoute_seule;ctcss_rx;ctcss_tx\\nR1;145.6125;145.0125;H;12.5;FM;0;;88.5\\nLFPG TWR;118.650;118.650;L;25;AM;1;;\\n"
        await p.js(f"""(() => {{ const dt = new DataTransfer(); dt.items.add(new File(["{csv}"], 'liste.csv'));
          const i = document.getElementById('ch-file'); i.files = dt.files; i.onchange(); }})()""")
        await p.wait("document.getElementById('ask').open", "confirmation de l'import")
        await p.js("document.getElementById('ask-yes').click()")
        await p.wait("document.getElementById('ch-result').textContent.includes('2 canal')", "import CSV")
        assert await p.js("window.__fake.radio.chans.length") == 3
        assert await p.js("window.__fake.radio.chans[2][12]") == (1 | 4 | 16)       # 25 kHz, écoute seule, AM
        await p.js("document.querySelectorAll('#ch-table tbody tr')[0].querySelector('button[title=Supprimer]').click()")
        await p.wait("document.getElementById('ask').open", "confirmation de suppression")
        await p.js("document.getElementById('ask-yes').click()")
        await p.wait("document.getElementById('ch-result').textContent.includes('supprimé')", "suppression")
        names = await p.js("[...document.querySelectorAll('#ch-table tbody tr')].map(r => r.cells[1].textContent)")
        assert names == ["R1", "LFPG TWR"], names
        assert await p.js("window.__fake.radio.chans.length") == 2
        await p.shot("e2e_canaux")
        print("ok  canaux : ajout, import CSV, suppression — " + ", ".join(names))

        # --- photo ---
        await p.js("document.querySelector('[data-tab=photo]').click()")
        await p.js("""(async () => { const c = document.createElement('canvas'); c.width = 1600; c.height = 900;
          const g = c.getContext('2d'); const gr = g.createLinearGradient(0, 0, 1600, 900);
          gr.addColorStop(0, '#f80'); gr.addColorStop(1, '#08f'); g.fillStyle = gr; g.fillRect(0, 0, 1600, 900);
          g.fillStyle = '#fff'; g.font = '160px sans-serif'; g.fillText('F4DVK', 500, 500);
          const b = await new Promise(r => c.toBlob(r, 'image/png'));
          const dt = new DataTransfer(); dt.items.add(new File([b], 'photo.png', { type: 'image/png' }));
          const i = document.getElementById('ph-file'); i.files = dt.files; i.onchange(); })()""")
        await p.wait("!document.getElementById('ph-send').disabled", "photo prête")
        await p.js("document.getElementById('ph-zoom').value = '2'; document.getElementById('ph-zoom').oninput()")
        await asyncio.sleep(0.5)
        await p.wait("!document.getElementById('ph-send').disabled", "photo prête après agrandissement")
        await p.shot("e2e_photo")
        await p.js("document.getElementById('ph-send').click()")
        await p.wait("document.getElementById('ph-result').className.includes('ok')", "envoi de la photo", 120)
        jp = await p.js("(r => ({ ok: r.done, fmt: r.format, len: r.len, head: r.data.slice(0, 3), sof: (() => { const d = r.data; for (let i = 2; i + 9 < d.length && d[i] === 0xff;) { if (d[i+1] === 0xc0) return [d[i+5]*256+d[i+6], d[i+7]*256+d[i+8]]; if (d[i+1] === 0xc2) return 'progressif'; i += 2 + d[i+2]*256 + d[i+3]; } return null; })() }))(window.__fake.radio)")
        assert jp["ok"] and jp["fmt"] == 1 and jp["head"] == [0xFF, 0xD8, 0xFF], jp
        assert jp["sof"] == [496, 640], jp
        print(f"ok  photo : JPEG de base 640 x 496, {jp['len']} octets, vérifié par le poste")

        # --- satellites ---
        await p.js("document.querySelector('[data-tab=sats]').click()")
        await p.wait("document.querySelectorAll('#sat-table tbody tr').length > 20", "catalogue des satellites")
        n = await p.js("document.getElementById('sat-count').textContent")
        await p.js("document.getElementById('sat-send').click()")
        await p.wait("document.getElementById('sat-result').className.includes('ok')", "envoi de la table", 120)
        st = await p.js("(r => ({ ok: r.done, fmt: r.format, len: r.len, head: String.fromCharCode(...r.data.slice(0, 4)), n: r.data[5] }))(window.__fake.radio)")
        assert st["ok"] and st["fmt"] == 0x4B and st["head"] == "SATS" and st["len"] == 16 + 168 * st["n"], st
        print(f"ok  satellites : {n}, table de {st['n']} satellites ({st['len']} octets) vérifiée par le poste")

        # --- patch SSB ---
        if stock:
            await p.js("document.querySelector('[data-tab=ssb]').click()")
            doc = await p.cmd("DOM.getDocument")
            node = await p.cmd("DOM.querySelector", nodeId=doc["root"]["nodeId"], selector="#ssb-file")
            await p.cmd("DOM.setFileInputFiles", nodeId=node["nodeId"], files=[stock])
            await p.wait("document.getElementById('ssb-found').className.includes('ok')", "patch trouvé")
            await p.js("document.getElementById('ssb-send').click()")
            await p.wait("document.getElementById('ssb-result').className.includes('ok')", "envoi du patch", 120)
            sb = await p.js("(r => ({ ok: r.done, fmt: r.format, len: r.len }))(window.__fake.radio)")
            assert sb == {"ok": True, "fmt": 0x53, "len": 15832}, sb
            await p.wait("document.getElementById('ssb-facts').textContent.includes('présent dans la mémoire')", "état du patch relu")
            await p.shot("e2e_ssb")
            print("ok  patch SSB : trouvé dans le fichier d'origine, envoyé, état relu")
        else:
            print("--  patch SSB : pas de fichier d'origine donné, non essayé")

        await p.js("document.getElementById('link-btn').click()")
        await p.wait("document.getElementById('link-text').textContent.includes('non connecté')", "déconnexion")
        # --- les deux langues : le choix recharge la page, textes de la page et du code traduits ---
        await p.js("document.querySelector('#lang [data-lang=en]').click()")
        await p.wait("document.documentElement.lang === 'en' && document.querySelectorAll('#radios button').length === 3", "page en anglais")
        en = await p.js("[document.querySelector('[data-tab=channels]').textContent, document.getElementById('link-text').textContent,"
                        " document.querySelector('#fw-steps li').textContent, document.querySelector('#lang [aria-pressed=true]').dataset.lang, location.search]")
        assert en[0] == "Channels" and "not connected" in en[1] and "radio" in en[2].lower() and en[3] == "en" and en[4] == "?lang=en", en
        await p.shot("e2e_en")
        await p.js("document.querySelector('#lang [data-lang=fr]').click()")
        await p.wait("document.documentElement.lang === 'fr' && document.querySelectorAll('#radios button').length === 3", "retour au français")
        assert await p.js("document.querySelector('[data-tab=channels]').textContent") == "Canaux"
        print("ok  langue : anglais puis retour au français")

        errs = [e for e in p.errors if e]
        assert not errs, "erreurs dans la console :\n  " + "\n  ".join(errs)
        print("ok  aucune erreur dans la console")


def main():
    stock = sys.argv[1] if len(sys.argv) > 1 else ""
    with tempfile.TemporaryDirectory() as prof:
        chrome = subprocess.Popen(["google-chrome", "--headless=new", "--no-sandbox", "--disable-gpu", f"--remote-debugging-port={PORT}",
                                   f"--user-data-dir={prof}", "--window-size=1280,1000", "about:blank"],
                                  stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        try:
            for _ in range(50):
                try:
                    urllib.request.urlopen(f"http://localhost:{PORT}/json", timeout=1)
                    break
                except OSError:
                    time.sleep(0.2)
            asyncio.run(run(stock))
        finally:
            chrome.terminate()
            chrome.wait(10)


if __name__ == "__main__":
    main()
