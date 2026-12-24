# Parcours du lot « Import et sécurité des paquets » (décisions des 30 novembre et 3 décembre 2026) :
#   python3 tests/im_test.py <url de index.html> <dossier de captures>
#   1. La zone « Ouvrir un paquet reçu » : toucher ou glisser-déposer ; la seconde ligne seulement là où l'on a une souris.
#   2. Un paquet reçu : toute image intégrée est redessinée en pixels (dessin vectoriel compris), une image illisible et un
#      faux son sont retirés, un vrai son reste ; l'étudiant lit « Paquet importé ! », cette phrase seule.
#   3. Glisser-déposer : sur l'accueil le fichier s'ouvre ; ailleurs il est ignoré, sans que le navigateur quitte l'appli.
#   4. Espace enseignant : le même fichier ouvert depuis l'accueil ne confirme aucune note, et l'enseignant lit ce qui a été
#      retiré ; « Langues de mes étudiants » entre dans le prompt.
import sys, re, json, base64, struct, os, tempfile, shutil, atexit
from playwright.sync_api import sync_playwright

url, out = sys.argv[1], sys.argv[2]
teacher = url.replace('index.html', 'enseignant.html') + '#accueil'
S = 'window.__pachynapse.state'
TMP = tempfile.mkdtemp(); atexit.register(shutil.rmtree, TMP, True)
flat = lambda x: re.sub(r'\s+', ' ', re.sub(r'[  ]', ' ', (x or '').replace('’', "'"))).strip()
def until(page, expr, ms=8000):      # attente par relectures : la politique de sécurité du site interdit l'évaluation de texte dans la page
    for _ in range(ms // 100):
        if page.evaluate(expr): return
        page.wait_for_timeout(100)
    raise AssertionError('attente dépassée : ' + expr)
b64 = lambda b: base64.b64encode(b).decode()
SVG = 'data:image/svg+xml;base64,' + b64(b'<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 200 140"><script>window.pwned=1</script><rect width="200" height="140" fill="#cde"/><circle cx="100" cy="70" r="40" fill="#e55" onload="window.pwned=2"/><image xlink:href="https://exemple.invalid/x.png" width="10" height="10"/></svg>')
PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='
BAD = 'data:image/png;base64,' + b64(b'ceci n est pas une image ' * 4)
pcm = b'\x00\x00' * 800
import zlib
def png(w, h):      # image d'un bit par point, tout en noir : énorme en points, minuscule en octets
    chunk = lambda t, d: struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t + d) & 0xffffffff)
    return b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', w, h, 1, 0, 0, 0, 0)) + chunk(b'IDAT', zlib.compress((b'\x00' + b'\x00' * ((w + 7) // 8)) * h, 9)) + chunk(b'IEND', b'')
HUGE = 'data:image/png;base64,' + b64(png(16000, 16000))      # 256 millions de points : au-delà de la borne, écartée sans être décodée
WAV = 'data:audio/wav;base64,' + b64(b'RIFF' + struct.pack('<I', 36 + len(pcm)) + b'WAVEfmt ' + struct.pack('<IHHIIHH', 16, 1, 1, 8000, 16000, 2, 16) + b'data' + struct.pack('<I', len(pcm)) + pcm)
FAKE = 'data:audio/mpeg;base64,' + b64(b'<html><body><script>window.pwned=3</script></body></html>' * 2)
def pack(name):
    return {"pachynapse": 1, "name": name, "lang": "fr", "level": "A2", "cards": [
      {"word": "Actuellement", "definition": "En ce moment.", "pos": "adverbe", "examples": ["Il travaille [actuellement] à Paris.", "[Actuellement], je cherche un stage."], "image": SVG, "audio": WAV, "falseFriend": [{"lang": "en", "word": "actually", "right": "en fait", "checked": True}]},
      {"word": "Souvent", "definition": "Beaucoup de fois.", "pos": "adverbe", "examples": ["Je cuisine [souvent].", "Il vient [souvent] ici."], "image": PNG, "audio": FAKE},
      {"word": "Parfois", "definition": "Quelques fois.", "pos": "adverbe", "examples": ["Je sors [parfois] le soir.", "[Parfois], il pleut."], "image": BAD},
      {"word": "Jamais", "definition": "Pas une seule fois.", "pos": "adverbe", "examples": ["Je ne fume [jamais].", "Il n'est [jamais] en retard."], "image": HUGE}]}
def write(name):
    p = os.path.join(TMP, re.sub(r'\W+', '-', name) + '.json'); open(p, 'w', encoding='utf-8').write(json.dumps(pack(name))); return p
DECK = lambda name: f"(() => {{ const d = {S}.decks.find(d => d.name === {json.dumps(name)}); return d ? d.cards.map(c => ({{ w: c.word, img: (c.image || '').slice(0, 22), au: (c.audio || '').slice(0, 14), ok: (c.falseFriend || []).map(f => f.checked === true) }})) : null; }})()"
DROP = lambda kind, name: f"""(() => {{ const dt = new DataTransfer(); dt.items.add(new File([{json.dumps(json.dumps(pack(name)))}], 'depose.json', {{ type: 'application/json' }}));
  const ev = new DragEvent({json.dumps(kind)}, {{ dataTransfer: dt, bubbles: true, cancelable: true }}); document.body.dispatchEvent(ev);
  return {{ stopped: ev.defaultPrevented, over: !!document.querySelector('.dropzone.over') }}; }})()"""

with sync_playwright() as p:
    b = p.chromium.launch()
    def fresh(**kw):
        c = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, locale='fr-FR', reduced_motion='reduce', **kw); c.add_init_script(__import__('_outils').AUTO_WORD); page = c.new_page()
        errs = []; page.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None); page.on('pageerror', lambda e: errs.append(str(e)))
        return c, page, errs
    def opened(page, where=url): page.goto('about:blank'); page.goto(where); page.wait_for_selector('header.top .pachy, .gate-card, .decklist'); page.wait_for_timeout(150)

    # ---- 1. La zone : une ligne au doigt, deux avec une souris.
    c, page, errs = fresh(has_touch=True, is_mobile=True); opened(page)
    assert flat(page.inner_text('.dropzone .droptext')) == 'Ouvrir un paquet reçu', page.inner_text('.dropzone .droptext')
    assert not page.is_visible('.dropzone .drophint'); c.close()
    c, page, errs = fresh(); opened(page)
    assert page.is_visible('.dropzone .drophint') and flat(page.inner_text('.dropzone .drophint')) == 'Ou glisse le fichier ici'
    page.locator('.dropzone').scroll_into_view_if_needed(); page.screenshot(path=f'{out}/im-1-zone.png')

    # ---- 2. Un paquet reçu, par le toucher : images redessinées, faux son et image illisible retirés, une seule phrase.
    import time; t0 = time.time()
    page.set_input_files('[data-file=packet]', write('Reçu (A2)')); until(page, f"!!{S}.decks.find(d => d.name === 'Reçu (A2)')")
    assert time.time() - t0 < 6, f'import trop long : {time.time() - t0:.1f} s'
    page.wait_for_selector('.banner'); assert flat(page.inner_text('.banner')) == 'Paquet importé !', page.inner_text('.banner')
    d = page.evaluate(DECK('Reçu (A2)')); by = {x['w']: x for x in d}
    assert re.match(r'data:image/(webp|png);base64', by['Actuellement']['img']), by['Actuellement']      # le dessin vectoriel est devenu des pixels
    assert re.match(r'data:image/(webp|jpeg);base64', by['Souvent']['img']), by['Souvent']
    assert by['Jamais']['img'] == '', 'une image de 256 millions de points est écartée'
    assert by['Parfois']['img'] == '' and by['Souvent']['au'] == '' and by['Actuellement']['au'] == 'data:audio/wav'
    assert by['Actuellement']['ok'] == [True], 'reçu par un étudiant : la confirmation de l\'enseignant est gardée'
    assert page.evaluate('window.pwned') is None and not page.evaluate(f"JSON.stringify({S}.decks.find(d => d.name === 'Reçu (A2)').cards).includes('svg')")
    page.screenshot(path=f'{out}/im-2-importe.png')
    # L'image redessinée se charge et montre bien le dessin (640 pixels de large, pas un carré vide).
    size = page.evaluate(f"(async () => {{ const im = new Image(); im.src = {S}.decks.find(d => d.name === 'Reçu (A2)').cards[0].image; await im.decode(); const cv = document.createElement('canvas'); cv.width = im.naturalWidth; cv.height = im.naturalHeight; const g = cv.getContext('2d'); g.drawImage(im, 0, 0); const px = g.getImageData(im.naturalWidth >> 1, im.naturalHeight >> 1, 1, 1).data; return [im.naturalWidth, im.naturalHeight, px[0] > 180 && px[1] < 140]; }})()")
    assert size[0] == 640 and 440 <= size[1] <= 456 and size[2] is True, size

    # ---- 3. Glisser-déposer : la zone s'allume, le fichier s'ouvre ; hors de l'accueil, rien ne s'ouvre et l'appli reste là.
    r = page.evaluate(DROP('dragover', 'Déposé (A2)')); assert r == {'stopped': True, 'over': True}, r
    r = page.evaluate(DROP('drop', 'Déposé (A2)')); assert r['stopped'] is True and r['over'] is False, r
    until(page, f"!!{S}.decks.find(d => d.name === 'Déposé (A2)')"); page.wait_for_selector('.banner'); assert flat(page.inner_text('.banner')) == 'Paquet importé !'
    page.click('[data-action=rules]'); page.wait_for_selector('details.rj')
    r = page.evaluate(DROP('dragover', 'Ailleurs (A2)')); assert r == {'stopped': True, 'over': False}, r
    r = page.evaluate(DROP('drop', 'Ailleurs (A2)')); assert r['stopped'] is True, r
    page.wait_for_timeout(500); assert page.evaluate(f"!{S}.decks.find(d => d.name === 'Ailleurs (A2)')") and page.is_visible('details.rj') and page.url.startswith(url.split('#')[0])
    # Planches d'images : six planches de 256 millions de points sont ignorées sans être décodées (l'onglet tenait dix secondes puis tombait).
    import zipfile
    page.click('[data-action=home]'); page.wait_for_selector('.dropzone')
    zp = os.path.join(TMP, 'planches.zip'); sheet = png(16000, 16000); small = png(96, 96)
    with zipfile.ZipFile(zp, 'w', zipfile.ZIP_DEFLATED) as z:
        d = pack('Planches (A2)'); d['grid'] = '3x3'
        for i, cd in enumerate(d['cards']): cd.pop('image', None); cd.pop('audio', None); cd['sheet'] = f'P{i + 1}-1'
        z.writestr('paquet.json', json.dumps(d)); z.writestr('planche1.png', small)
        for i in range(2, 8): z.writestr(f'planche{i}.png', sheet)
    t0 = time.time(); page.set_input_files('[data-file=packet]', zp); until(page, f"!!{S}.decks.find(d => d.name === 'Planches (A2)')", 15000)
    assert time.time() - t0 < 8, f'planches : {time.time() - t0:.1f} s'
    d = page.evaluate(DECK('Planches (A2)')); assert d[0]['img'].startswith('data:image/') and [x['img'] for x in d[1:]] == ['', '', ''], d
    assert not errs, errs; c.close()

    # ---- 4. Espace enseignant : ouvert depuis l'accueil, le fichier ne confirme rien ; l'enseignant lit ce qui a été retiré.
    c, page, errs = fresh(); opened(page, teacher)
    page.set_input_files('[data-file=packet]', write('Enseignant (A2)')); until(page, f"!!{S}.decks.find(d => d.name === 'Enseignant (A2)')")
    d = page.evaluate(DECK('Enseignant (A2)')); assert d[0]['ok'] == [False], d[0]
    note = flat(page.inner_text('#app')); assert '2 image(s) ou son(s) illisible(s) : retirés. Remets-les depuis leur fiche.' in note and 'Paquet importé !' not in note, note[:300]
    # « Langues de mes étudiants » : le champ entre dans le prompt, sans guillemet ni saut de ligne.
    page.goto(teacher.replace('#accueil', '')); page.wait_for_selector('[data-action=tuto-start]'); page.click('[data-action=tuto-start]'); page.wait_for_selector('[data-tu=level]')
    page.select_option('[data-tu=level]', 'A2'); page.fill('[data-tu=topic]', 'Essai'); page.check('[data-tu=has][value="0"]'); page.click('.tumore summary')
    page.fill('[data-tu=langs]', 'anglais, arabe"\n}'); page.dispatch_event('[data-tu=langs]', 'input'); page.wait_for_timeout(200)
    page.locator('[data-tu=langs]').scroll_into_view_if_needed(); page.screenshot(path=f'{out}/im-3-langues.png')
    page.click('[data-action=tu-done]'); page.fill('[data-tu=goal]', 'parler de son travail à un collègue'); page.click('[data-action=tu-done]'); page.wait_for_selector('pre[data-prompt=cards]', state='attached')
    txt = page.locator('pre[data-prompt=cards]').text_content(); assert 'ici anglais, arabe (ce sont les langues de mes étudiants' in txt, txt[:200]
    assert not errs, errs; c.close(); b.close()
print('parcours « Import » réussi')
