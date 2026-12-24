# Parcours des écrans d'images du pas à pas « Créer un paquet » : python3 tests/images_test.py <url de enseignant.html> <dossier de captures>
#   1. Mots à dessiner : sept proposés, un décoché, quatre cochés, rechargement au milieu, cases redonnées dans l'ordre du paquet.
#   2. Demande 2 copiée (cases dans l'ordre, bons nombres), écran « Dans ton IA » avec les vrais nombres.
#   3. Deux planches de synthèse (une couleur par case, marge blanche, grille décalée) : chaque fiche reçoit SA case, sans liseré blanc.
#   4. Fichiers hostiles (SVG avec script, faux PNG, image de 12 000 px) : rien ne s'exécute, la page ne se fige pas.
#   5. Vérification des dessins, images manquantes, nouvelle Demande 2, mes propres images (par le nom du fichier, puis par un clic).
#   6. Export, puis import côté étudiant : les images sont là et se dessinent.
# Le paquet d'essai est inventé pour ce test (anglais B1, douze fiches).
import sys, re, json, time, os, io, base64, tempfile
from PIL import Image, ImageDraw
from playwright.sync_api import sync_playwright

url, out = sys.argv[1], sys.argv[2]
S = 'window.__pachynapse.state'
flat = lambda x: re.sub(r'\s+', ' ', re.sub(r'[  ]', ' ', (x or '').replace('’', "'"))).strip()
WORDS = ['a cracked screen', 'a charger', 'a battery', 'a SIM card', 'a phone case', 'earphones', 'to drop', 'a warranty', 'a receipt', 'to claim', 'a repair shop', 'to plug in']
DRAWN = WORDS[:7]                                               # ce que l'IA marque « à dessiner »
PICK = [WORDS[i] for i in (0, 2, 3, 4, 5, 6, 7, 8, 10, 11)]      # après les coches de l'enseignant : dix mots, donc deux planches de neuf cases
def card(i, w):
    c = {'word': w, 'definition': f'thing number {i} that you find in this shop', 'translations': {'fr': f'traduction {i}'}, 'examples': [f'Here is [{w}] for you today.', f'I would like [{w}] please.'], 'pos': 'verbe' if w.startswith('to ') else 'nom'}
    if w in DRAWN: c['image'] = f'P1-{DRAWN.index(w) + 1}'; c['draw'] = f'dessin simple numéro {i}'
    return c
ANSWER = '```json\n' + json.dumps({'name': 'At the phone shop', 'lang': 'en', 'level': 'B1', 'cards': [card(i, w) for i, w in enumerate(WORDS)]}, ensure_ascii=False) + '\n```'
PASTE = """(text => { const el = document.querySelector('[data-tupaste]'), dt = new DataTransfer(); dt.setData('text/plain', text); el.focus();
  el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true })); })"""
KV = """key => new Promise(res => { const r = indexedDB.open('elefiches', 1); r.onsuccess = () => { const q = r.result.transaction('kv').objectStore('kv').get(key); q.onsuccess = () => res(q.result ?? null); }; })"""
DECK = f"{S}.decks.find(x => x.id === {S}.tuto.deckId)"
COLORS = [(214, 40, 40), (247, 127, 0), (252, 191, 73), (0, 48, 73), (42, 157, 143), (131, 56, 236), (255, 0, 110), (58, 134, 255), (6, 214, 160), (120, 80, 30)]
def board(colors, size=1024, margin=34, gap=18, dx=9, dy=-7):      # une planche : marge blanche, grille décalée de quelques points, une couleur par case
    im = Image.new('RGB', (size, size), 'white'); g = ImageDraw.Draw(im); cell = (size - 2 * margin - 2 * gap) / 3
    for i, col in enumerate(colors):
        x = margin + dx + (i % 3) * (cell + gap); y = margin + dy + (i // 3) * (cell + gap); g.rectangle([round(x), round(y), round(x + cell) - 1, round(y + cell) - 1], fill=col)
    return im
def png(im, path): im.save(path); return path
def until(page, expr, ms=10000):
    for _ in range(ms // 100):
        if page.evaluate(expr): return
        page.wait_for_timeout(100)
    raise AssertionError('attente dépassée : ' + expr)
def title(page): return flat(page.inner_text('.tucard h1'))
def go(page, part): until(page, "document.querySelector('.tucard h1')?.textContent.includes(%s)" % json.dumps(part))
def shots(page, name):
    for w in (1200, 390):
        page.set_viewport_size({'width': w, 'height': 900}); page.wait_for_timeout(80); page.screenshot(path=f'{out}/{name}-{w}.png', full_page=True)
        over = page.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth"); assert over <= 0, (name, w, 'la page dépasse en largeur', over)
        raw = flat(page.inner_text('#app')); assert 'undefined' not in raw and not re.search(r'\bim[A-Z]\w+', raw), (name, 'texte brut', raw[:200])
    page.set_viewport_size({'width': 1200, 'height': 900})
# Couleur d'un dessin posé sur une fiche : le centre et les quatre coins (un liseré blanc se verrait dans un coin).
PIXELS = """async word => { const S = window.__pachynapse.state, d = S.decks.find(x => x.id === S.tuto.deckId), c = d.cards.find(x => x.word === word); if (!c || !c.image) return null;
  const im = new Image(); im.src = c.image; await im.decode(); const w = im.naturalWidth, h = im.naturalHeight, cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const g = cv.getContext('2d'); g.drawImage(im, 0, 0); const px = (x, y) => [...g.getImageData(x, y, 1, 1).data].slice(0, 3);
  return { w, h, sheet: c.sheet || '', pts: [px(w >> 1, h >> 1), px(1, 1), px(w - 2, 1), px(1, h - 2), px(w - 2, h - 2)] }; }"""
def same(a, b, tol=14): return all(abs(x - y) <= tol for x, y in zip(a, b))
def colour_ok(page, word, col, tol=14):      # tol : une planche en JPEG bave un peu au bord de ses cases (un liseré blanc donnerait un écart de plus de 100)
    r = page.evaluate(PIXELS, word); assert r, (word, 'pas d’image')
    assert same(r['pts'][0], col) and all(same(p, col, tol) for p in r['pts']), (word, col, r)      # la bonne case, entière, sans blanc au bord
    assert 250 <= r['w'] <= 480 and 250 <= r['h'] <= 480, r
    return r

with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    c = b.new_context(viewport={'width': 1200, 'height': 900}, locale='fr-FR', accept_downloads=True); c.add_init_script(__import__('_outils').AUTO_WORD); c.grant_permissions(['clipboard-read', 'clipboard-write'])
    page = c.new_page(); errs = []
    def watch(pg): pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None); pg.on('pageerror', lambda e: errs.append(str(e)))
    watch(page); tmp = tempfile.mkdtemp()
    clip = lambda: page.evaluate("navigator.clipboard.readText()")

    # ---- 0. Jusqu'au choix des images.
    page.goto(url); page.click('[data-action=tuto-start]'); page.wait_for_selector('[data-tu=topic]')
    page.select_option('[data-tu=lang]', 'en'); page.select_option('[data-tu=level]', 'B1'); page.fill('[data-tu=topic]', 'At the phone shop'); page.fill('[data-tu=words]', '\n'.join(WORDS))
    page.click('[data-action=tu-done]'); page.fill('[data-tu=goal]', 'parler de son travail à un collègue'); 
    for part in ('Copie', 'dans ton IA', 'Colle ici'): page.click('[data-action=tu-done]'); go(page, part)
    page.evaluate(PASTE, ANSWER); page.wait_for_selector('.tugot'); until(page, f"{S}.tuto.deckId !== ''")
    assert page.evaluate(f"{DECK}.cards.filter(c => c.sheet).length") == 7 and page.evaluate(f"{DECK}.cards.filter(c => c.draw).length") == 7
    page.click('.tuacts [data-action=tu-done]'); go(page, 'Relis'); page.click('[data-action=tu-done]'); go(page, 'scènes'); page.click('[data-action=tu-scskip]'); go(page, 'images')
    page.click('[data-action=tu-pick][data-v=ai]'); go(page, 'Change les mots')

    # ---- 1. Les mots à dessiner.
    assert page.evaluate("document.activeElement?.tagName === 'H1'") and flat(page.inner_text('.tuplace')) == 'Ici'
    assert 'Ton IA propose de dessiner ces 7 mots' in flat(page.inner_text('.tucard')) and flat(page.inner_text('.tuwhere')) == 'Ici Étape 3 sur 4 · images · facultatif'
    assert [flat(x) for x in page.locator('.imword').all_inner_texts()] == DRAWN and page.locator('[data-imw]:checked').count() == 7, 'la liste proposée est montrée d’office, cochée'
    assert flat(page.inner_text('[data-imcount]')) == '7 mots à dessiner sur 12'
    shots(page, 'images-1-mots')
    page.locator('.imword', has_text='a charger').locator('input').focus(); page.keyboard.press('Space')      # décoché au clavier
    assert flat(page.inner_text('[data-imcount]')) == '6 mots à dessiner sur 12' and page.evaluate("document.activeElement?.dataset.imw !== undefined"), 'le compteur suit sans redessiner la page'
    page.click('[data-action=im-all]'); assert page.locator('[data-imw]').count() == 12 and page.locator('[data-imw]:checked').count() == 6
    for w in ('a warranty', 'a receipt', 'a repair shop', 'to plug in'): page.locator('.imword', has_text=w).locator('input').check()
    assert flat(page.inner_text('[data-imcount]')) == '10 mots à dessiner sur 12'
    shots(page, 'images-1-mots-tous')
    page.wait_for_timeout(400); page.reload(); page.wait_for_selector('[data-action=tuto-open]'); page.click('[data-action=tuto-open]'); go(page, 'Change les mots')      # rechargement au milieu
    assert page.locator('[data-imw]:checked').count() == 10 and flat(page.inner_text('[data-imcount]')) == '10 mots à dessiner sur 12', 'les coches survivent au rechargement'
    page.click('[data-action=im-save]'); go(page, 'Demande 2')
    cells = page.evaluate(f"{DECK}.cards.map(c => [c.word, c.sheet || ''])")
    assert cells == [[w, (f'P{PICK.index(w) // 9 + 1}-{PICK.index(w) % 9 + 1}' if w in PICK else '')] for w in WORDS], cells

    # ---- 2. La Demande 2.
    assert flat(page.inner_text('.tuwhere')) == 'Ici Étape 3 sur 4 · images · geste 1 sur 4'
    assert 'Pachynapse y a écrit les 10 mots à dessiner.' in flat(page.inner_text('.tucard')) and flat(page.inner_text('[data-action=im-words]')) == 'Voir ou changer ces 10 mots'
    page.click('[data-action=tu-copy][data-k=d2]'); until(page, "document.querySelector('[data-copied=d2]').textContent !== ''")
    assert flat(page.inner_text('[data-copied=d2]')) == 'Demande 2 copiée' and flat(page.inner_text('.tusee')) == 'Tu vois : « Demande 2 copiée », à côté du bouton.'
    d2 = clip(); want = 'PLANCHE 1\n' + '\n'.join(f'Case {i + 1} : {w}.' + (f' Dessin : dessin simple numéro {WORDS.index(w)}.' if w in DRAWN else '') for i, w in enumerate(PICK[:9])) + f'\n\nPLANCHE 2\nCase 1 : {PICK[9]}.\nCases 2 à 9 : vides.'
    assert d2.endswith(want), d2[-700:]; assert 'coupée en 9 cases' in d2 and 'a charger' not in d2 and 'to claim' not in d2
    assert d2 == page.locator('pre[data-prompt=sheets]').text_content()
    shots(page, 'images-2-demande2')
    page.click('[data-action=tu-done]'); go(page, 'Fais dessiner')
    assert flat(page.inner_text('.tuplace')) == 'Dans ton IA' and page.locator('.tunum li').count() == 3
    txt = flat(page.inner_text('.tucard')); assert 'coupée en 9 cases' in txt and 'Écris « suivante ». Ton IA dessine la planche 2.' in txt and 'parle d\'une limite' in txt, txt
    shots(page, 'images-3-dans-ton-ia')
    page.click('[data-action=tu-done]'); go(page, 'Dépose tes planches')

    # ---- 3. Les planches, chacune à sa place.
    assert page.locator('.imslot').count() == 2 and flat(page.inner_text('.imslot:nth-child(1)')).startswith('Planche 1 a cracked screen, a battery… Dépose ici') and 'to plug in' in flat(page.inner_text('.imslot:nth-child(2)'))
    assert flat(page.inner_text('.tusee')) == 'Tu vois : « 0 planches reçues sur 2 : 0 dessins posés sur leurs fiches ».'
    shots(page, 'images-4-deposer-vide')
    # Fichiers hostiles d'abord : rien ne s'exécute, rien n'est gardé, la page ne se fige pas.
    svg = os.path.join(tmp, 'planche.svg'); open(svg, 'w').write('<svg xmlns="http://www.w3.org/2000/svg" width="900" height="900" onload="window.__pwn=1"><script>window.__pwn=1</script><rect width="900" height="900" fill="red"/></svg>')
    page.set_input_files('.imslot:nth-child(1) input', svg); page.wait_for_selector('[data-imnote]'); assert 'Ce fichier ne convient pas' in flat(page.inner_text('[data-imnote]'))
    fake = os.path.join(tmp, 'faux.png'); open(fake, 'w').write('<script>window.__pwn=1</script> pas une image')
    page.set_input_files('.imslot:nth-child(1) input', fake); until(page, "(document.querySelector('[data-imnote]')?.textContent || '').includes('ne peut pas lire')")
    huge = os.path.join(tmp, 'geante.png'); Image.new('1', (12000, 12000), 1).save(huge); t0 = time.time()
    page.set_input_files('.imslot:nth-child(1) input', huge); until(page, "!!document.querySelector('[data-imnote]') && !document.querySelector('[data-imnote]').textContent.includes('ne peut pas lire cette image') || true")
    page.wait_for_timeout(600); took = time.time() - t0; assert took < 6, ('l’image de 12 000 px fige la page', took)
    assert page.locator('.imslot.got').count() == 0 and page.evaluate(f"{DECK}.cards.every(c => !c.image)") and page.evaluate("window.__pwn === undefined"), 'aucun fichier hostile n’est gardé ni exécuté'
    assert page.get_attribute('[data-imnote]', 'role') == 'alert'
    # Planche 1 par le bouton de choix de fichier, planche 2 par un dépôt à la souris.
    s1 = png(board(COLORS[:9]), os.path.join(tmp, 'planche1.png')); s2 = os.path.join(tmp, 'planche2.jpg'); board([COLORS[9]], dx=-6, dy=8).save(s2, quality=95, subsampling=0)
    page.set_input_files('.imslot:nth-child(1) input', s1); page.wait_for_selector('.imslot.got')
    assert flat(page.inner_text('[data-imnote]')) == 'Planche 1 reçue. 9 dessins posés sur leurs fiches.' and page.get_attribute('[data-imnote]', 'role') == 'status'
    assert flat(page.inner_text('.tusee')) == 'Tu vois : « 1 planche reçue sur 2 : 9 dessins posés sur leurs fiches ».' and 'Il te manque des planches ?' in flat(page.inner_text('.tucard'))
    assert page.locator('.imslot.got img').count() == 1 and flat(page.inner_text('.imslot.got')).startswith('Planche 1') and 'Reçue' in flat(page.inner_text('.imslot.got'))
    for i, w in enumerate(PICK[:9]): colour_ok(page, w, COLORS[i])
    page.wait_for_timeout(300); page.reload(); page.wait_for_selector('[data-action=tuto-open]'); page.click('[data-action=tuto-open]'); go(page, 'Dépose tes planches')      # rechargement au milieu
    assert page.locator('.imslot.got').count() == 1 and page.locator('.imslot.got img').count() == 1, 'la planche reçue survit au rechargement'
    for i, w in enumerate(PICK[:9]): colour_ok(page, w, COLORS[i])
    shots(page, 'images-4-deposer-une')
    page.evaluate("""([b64, n]) => { const bin = atob(b64), a = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i);
      const dt = new DataTransfer(); dt.items.add(new File([a], 'planche2.jpg', { type: 'image/jpeg' })); const el = document.querySelector(`.imslot:nth-child(${n})`);
      for (const k of ['dragover', 'drop']) el.dispatchEvent(new DragEvent(k, { dataTransfer: dt, bubbles: true, cancelable: true })); }""", [base64.b64encode(open(s2, 'rb').read()).decode(), 2])
    until(page, "document.querySelectorAll('.imslot.got').length === 2")
    assert flat(page.inner_text('.tusee')) == 'Tu vois : « 2 planches reçues sur 2 : 10 dessins posés sur leurs fiches ».' and 'Il te manque des planches ?' not in flat(page.inner_text('.tucard'))
    colour_ok(page, PICK[9], COLORS[9], 40); assert page.evaluate(f"{DECK}.cards.filter(c => c.image).length") == 10
    assert page.evaluate(f"{DECK}.cards.every(c => !c.image || /^data:image\\/(webp|jpeg|png);base64,/.test(c.image))"), 'chaque dessin est une image redessinée par l’appli'
    shots(page, 'images-4-deposer-toutes')
    page.click('.tuacts [data-action=tu-done]'); go(page, 'Vérifie chaque dessin')

    # ---- 4. Chaque dessin à côté de son mot.
    assert flat(page.inner_text('.tuwhere')) == 'Ici Étape 3 sur 4 · images · geste 4 sur 4'
    assert page.locator('.imcard').count() == 10 and [flat(x) for x in page.locator('.imcard b').all_inner_texts()] == PICK
    assert flat(page.inner_text('[data-imdone]')) == '0 dessins vérifiés sur 10' and flat(page.inner_text('[data-imleft]')) == 'Il reste 10 dessins à vérifier.'
    assert page.evaluate("Math.min(...[...document.querySelectorAll('.imcard img')].map(i => Math.min(i.getBoundingClientRect().width, i.getBoundingClientRect().height)))") >= 120
    page.click('.imcard:nth-child(1) [data-action=im-ok]'); assert flat(page.inner_text('.imcard:nth-child(1) .imjudge')) == 'Bon dessin Annuler' and page.evaluate("document.activeElement?.dataset.action") == 'im-undo'
    page.click('.imcard:nth-child(2) [data-action=im-out]'); assert flat(page.inner_text('.imcard:nth-child(2) .imjudge')) == 'Dessin retiré Remettre'
    assert page.evaluate(f"!{DECK}.cards.find(c => c.word === 'a battery').image") and flat(page.inner_text('[data-imdone]')) == '2 dessins vérifiés sur 10'
    page.click('.imcard:nth-child(2) [data-action=im-put]'); colour_ok(page, 'a battery', COLORS[1]); assert flat(page.inner_text('[data-imdone]')) == '1 dessin vérifié sur 10'
    page.click('.imcard:nth-child(2) [data-action=im-out]'); page.click('.imcard:nth-child(3) [data-action=im-ok]'); page.click('.imcard:nth-child(3) [data-action=im-undo]')
    assert flat(page.inner_text('.imcard:nth-child(3) .imjudge')) == 'C\'est le bon dessin Retirer' and flat(page.inner_text('[data-imleft]')) == 'Il reste 8 dessins à vérifier.'
    shots(page, 'images-5-verifier')
    page.wait_for_timeout(300); saved = page.evaluate(KV, 'tuto'); assert saved['at'] == 'imcheck' and len(saved['seen']) == 1 and len(saved['want']) == 10 and [g['n'] for g in saved['got']] == [1, 2], saved
    page.click('.tuacts [data-action=tu-done]'); go(page, 'Il manque')

    # ---- 5. Les images manquantes, puis une nouvelle Demande 2 pour elles seules.
    assert flat(page.inner_text('.tuwhere')) == 'Ici Étape 3 sur 4 · images · fin'
    assert title(page) == 'Il manque 1 image' and flat(page.inner_text('.tucount')) == '9 images sur 10' and [flat(x) for x in page.locator('.imchips .chip').all_inner_texts()] == ['a battery']
    assert page.locator('[data-action=im-miss]').count() == 3 and 'Aujourd\'hui, ou un autre jour.' in flat(page.inner_text('.tupicks')) and 'Choisis pour continuer.' in flat(page.inner_text('.tuacts'))
    shots(page, 'images-6-manquantes')
    page.reload(); page.wait_for_selector('[data-action=tuto-open]'); page.click('[data-action=tuto-open]'); assert title(page) == 'Il manque 1 image', 'Pachynapse retient où l’enseignant en est'
    page.click('[data-action=im-miss][data-v=ask]'); go(page, 'Demande 2')
    assert page.evaluate(f"{DECK}.cards.filter(c => c.sheet).map(c => c.word + ' ' + c.sheet)") == ['a battery P1-1'] and page.evaluate(f"{DECK}.cards.filter(c => c.image).length") == 9
    page.click('[data-action=tu-copy][data-k=d2]'); until(page, "document.querySelector('[data-copied=d2]').textContent !== ''")
    assert clip().endswith('PLANCHE 1\nCase 1 : a battery. Dessin : dessin simple numéro 2.\nCases 2 à 9 : vides.'), clip()[-200:]
    for i, w in enumerate(PICK[:9]):
        if w != 'a battery': colour_ok(page, w, COLORS[i])      # les images déjà posées n'ont pas bougé
    page.click('[data-action=tu-done]'); go(page, 'Fais dessiner'); assert page.locator('.tunum li').count() == 2, 'une seule planche : pas de « suivante »'
    page.click('[data-action=tu-done]'); go(page, 'Dépose'); assert page.locator('.imslot').count() == 1
    blank = png(Image.new('RGB', (900, 900), 'white'), os.path.join(tmp, 'vide.png')); page.set_input_files('.imslot:nth-child(1) input', blank); page.wait_for_selector('.imslot.got')      # l'IA a rendu une planche vide
    assert flat(page.inner_text('[data-imnote]')) == 'Planche 1 reçue. 0 dessins posés sur leurs fiches.' and page.evaluate(f"!{DECK}.cards.find(c => c.word === 'a battery').image"), 'une case vide ne pose pas de dessin blanc'
    page.click('.tuacts [data-action=tu-done]'); go(page, 'Vérifie'); assert 'Aucun dessin' in flat(page.inner_text('.tucard'))
    page.click('.tuacts [data-action=tu-done]'); go(page, 'Il manque'); page.click('[data-action=im-miss][data-v=own]'); go(page, 'Ajoute tes propres images')

    # ---- 6. Mes propres images : par le nom du fichier, puis par un clic sur le mot.
    assert flat(page.inner_text('.tuwhere')) == 'Ici Étape 3 sur 4 · images · mes propres images'
    assert page.locator('.tunum li').count() == 2 and 'images libres de droits' in flat(page.inner_text('.tucard')) and flat(page.inner_text('.tucount')) == '9 fiches ont une image sur 12'
    shots(page, 'images-7-mes-images')
    named = png(Image.new('RGB', (300, 200), (10, 120, 200)), os.path.join(tmp, 'battery.png')); other = png(Image.new('RGB', (200, 300), (200, 30, 160)), os.path.join(tmp, 'photo <b>1.png'))
    evil = os.path.join(tmp, 'mal.svg'); open(evil, 'w').write('<svg xmlns="http://www.w3.org/2000/svg" width="50" height="50"><script>window.__pwn=1</script><image href="https://example.com/x.png" width="50" height="50"/></svg>')
    page.set_input_files('[data-file=imown]', [named, other, evil, fake]); page.wait_for_selector('.imloose')
    note = flat(page.inner_text('[data-imnote]')); assert note.startswith('1 image posée sur sa fiche. ') and 'attend' in note and 'refusé' in note, note
    r = page.evaluate(PIXELS, 'a battery'); assert r and same(r['pts'][0], (10, 120, 200)), r
    assert flat(page.inner_text('.imloose b')) == 'Quel mot cette image illustre-t-elle ?' and 'a battery' not in page.locator('.imgive button').all_inner_texts()
    shots(page, 'images-7-mes-images-quel-mot')
    while page.locator('.imloose').count():      # la photo va sur « a charger » ; le dessin vectoriel, s'il a été redessiné, est passé
        src = page.get_attribute('.imloose img', 'src'); assert src.startswith('data:image/') and 'svg' not in src[:30]
        if page.evaluate("""async () => { const im = new Image(); im.src = document.querySelector('.imloose img').src; await im.decode(); const cv = document.createElement('canvas'); cv.width = im.naturalWidth; cv.height = im.naturalHeight; const g = cv.getContext('2d'); g.drawImage(im, 0, 0); const p = g.getImageData(im.naturalWidth >> 1, im.naturalHeight >> 1, 1, 1).data; return p[0] > 150 && p[2] > 110 && p[1] < 80; }"""):
            page.locator('.imgive button', has_text='a charger').click()
        else: page.click('[data-action=im-skip]')
        page.wait_for_timeout(120)
    r = page.evaluate(PIXELS, 'a charger'); assert r and same(r['pts'][0], (200, 30, 160)), r
    assert flat(page.inner_text('.tucount')) == '11 fiches ont une image sur 12' and page.evaluate("window.__pwn === undefined && !document.querySelector('#app b b')")
    page.click('.tuacts [data-action=tu-done]'); go(page, 'Exporte')      # plus aucune image cochée ne manque : étape 4

    # ---- 7. Export, puis import côté étudiant.
    with page.expect_download() as dl: page.click('[data-action=tu-export]')
    path = os.path.join(tmp, dl.value.suggested_filename); dl.value.save_as(path); text = open(path, encoding='utf-8').read(); pack = json.loads(text)
    assert sum(1 for x in pack['cards'] if str(x.get('image', '')).startswith('data:image/')) == 11 and not any('draw' in x for x in pack['cards']), 'les images voyagent dans le paquet, pas les descriptions'
    print('poids du paquet exporté (11 images) :', len(text.encode()), 'octets')
    base = url.rsplit('/', 1)[0] + '/'; st = c.new_page(); watch(st); st.goto(base + 'index.html'); st.wait_for_selector('.deck'); st.set_input_files('input[data-file=packet]', path); st.wait_for_selector('.banner.good')
    got = st.evaluate("""async () => { const d = window.__pachynapse.state.decks.find(x => x.name === 'At the phone shop'); let ok = 0;
      for (const c of d.cards) if (c.image) { const im = new Image(); im.src = c.image; await im.decode(); if (im.naturalWidth > 100) ok++; } return [d.cards.length, ok]; }""")
    assert got == [12, 11], got; st.close()
    whole = page.evaluate("import('./js/i18n.js').then(m => Object.values(m.STR).flatMap(L => Object.entries(L).filter(([k]) => /^im[A-Z]/.test(k)).map(([, v]) => String(v))).join(' '))")
    assert not re.search(r'chatgpt|gemini|claude|copilot|mistral|[—–]', whole, re.I), 'aucun nom d’IA, aucun tiret long dans les textes des images'
    keys = page.evaluate("import('./js/i18n.js').then(m => Object.values(m.STR).map(L => Object.keys(L).filter(k => /^im[A-Z]/.test(k) && !k.startsWith('img')).sort().join()))")
    assert keys[0] == keys[1] == keys[2] and len(keys[0].split(',')) > 80, 'les trois langues ont les mêmes textes'

    # ---- 8. Aucun mot coché : retour au choix des images, avec une phrase claire.
    page.click('[data-action=tu-back]'); go(page, 'propres images'); page.click('[data-action=tu-back]'); go(page, 'Veux-tu'); page.click('[data-action=tu-pick][data-v=ai]'); go(page, 'Change les mots')
    for _ in range(page.locator('[data-imw]:checked').count()): page.locator('[data-imw]:checked').first.uncheck()
    page.click('[data-action=im-save]'); go(page, 'Veux-tu'); assert 'Tu n\'as coché aucun mot.' in flat(page.inner_text('[data-tuerr]'))
    shots(page, 'images-0-aucun-mot')

    print('ERREURS CONSOLE:', errs or 'aucune'); assert not errs
    b.close()
print('parcours des images du pas à pas réussi')
