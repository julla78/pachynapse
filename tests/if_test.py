# Parcours du lot « Image par forme » (30 novembre 2026) :
#   python3 tests/if_test.py <url de index.html> <dossier de captures>
#   1. Étudiant : à la découverte d'un nom de personne à deux formes, les deux images ; dans la question, l'image de la forme
#      demandée ; dans le retour après une erreur, la même.
#   2. Enseignant : la seconde image dans « Modifier la fiche » (seulement pour un nom à deux formes), « Retirer », le conseil du
#      contrôle du paquet, puis la seconde image remise.
#   3. Une démonstration déjà installée, restée intacte, reçoit la seconde image ; une démonstration modifiée n'est pas touchée.
import sys, re, os, zlib, struct, tempfile
from playwright.sync_api import sync_playwright
from _controle import controle, blocs, constats

url, out = sys.argv[1], sys.argv[2]
teacher = url.replace('index.html', 'enseignant.html') + '#accueil'
S = 'window.__pachynapse.state'
WORD = 'Un serveur / une serveuse'
flat = lambda x: re.sub(r'\s+', ' ', re.sub(r'[  ]', ' ', (x or '').replace('’', "'"))).strip()
def png(path, rgb=(200, 170, 120), n=48):      # une petite image unie
    row = b'\x00' + bytes(rgb) * n; raw = zlib.compress(row * n)
    chunk = lambda t, d: struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t + d) & 0xffffffff)
    open(path, 'wb').write(b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', n, n, 8, 2, 0, 0, 0)) + chunk(b'IDAT', raw) + chunk(b'IEND', b''))

def until(page, expr, ms=8000):      # attente par relectures : la politique de sécurité du site interdit l'évaluation de texte dans la page
    for _ in range(ms // 100):
        if page.evaluate(expr): return
        page.wait_for_timeout(100)
    raise AssertionError('attente dépassée : ' + expr)

FORCE = """async ([word, want]) => {
  const m = await import('./js/session.js'), S = window.__pachynapse.state, d = S.session.deck, card = d.cards.find(c => c.word === word);
  let a = null; for (let turn = 0; turn < 8 && !(a && a.ask === want); turn++) a = m.buildActivity(d, card, 3, Math.random, { force: 'type', vary: true, turn });
  const st = window.__pachynapse.step; st.card = card; st.activity = a; st.intro = false; S.local = null; S.feedback = null; window.__pachynapse.rerender(); return a.ask; }"""
INTRO = """word => { const S = window.__pachynapse.state, st = window.__pachynapse.step; st.card = S.session.deck.cards.find(c => c.word === word); st.activity = null; st.intro = true; S.local = null; S.feedback = null; window.__pachynapse.rerender(); }"""
CARD = f"{S}.decks[0].cards.find(c => c.word === '{WORD}')"

with sync_playwright() as p:
    b = p.chromium.launch(); c = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, locale='fr-FR'); c.add_init_script(__import__('_outils').AUTO_WORD); page = c.new_page()
    errs = []; page.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None); page.on('pageerror', lambda e: errs.append(str(e)))
    page.goto(url); page.wait_for_selector('.deck')
    img1, img2 = page.evaluate(f"[{CARD}.image, {CARD}.image2]")
    assert img1 and img2 and img1 != img2, 'la démonstration a deux images pour le serveur et la serveuse'
    page.click('.deck [data-action=place]'); page.wait_for_selector('.placelist'); page.click('[data-action=place-skip]'); page.wait_for_selector('.paces')
    page.click('[data-action=pace][data-pace=mid]'); page.wait_for_selector('.intro')

    # ---- 1. Découverte : les deux images, dans l'ordre des deux formes ; une fiche à une forme n'en a qu'une.
    assert page.locator('.intro .twoforms').count() == 0 and page.locator('.intro img.illus').count() == 1, 'un mot à une forme : une image'
    page.evaluate(INTRO, WORD); page.wait_for_selector('.intro .twoforms')
    srcs = page.eval_on_selector_all('.intro .twoforms img', 'els => els.map(e => e.getAttribute("src"))')
    assert srcs == [img1, img2], 'le serveur à gauche, la serveuse à droite'
    boxes = page.eval_on_selector_all('.intro .twoforms img', 'els => els.map(e => { const r = e.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.right), Math.round(r.width), Math.round(r.height), e.naturalWidth]; })')
    assert all(bx[4] > 0 for bx in boxes), 'les deux dessins se chargent'
    assert boxes[0][1] <= boxes[1][0] and abs(boxes[0][2] - boxes[1][2]) <= 1 and abs(boxes[0][3] - boxes[1][3]) <= 1, f'côte à côte, même taille : {boxes}'
    assert boxes[1][0] - boxes[0][1] == 10, f'dix pixels entre les deux dessins (la grille du lot, pas une autre règle) : {boxes}'
    edge = page.evaluate("Math.round(document.querySelector('.intro .word').getBoundingClientRect().left)"); assert boxes[0][0] == edge, f'règle B : le premier dessin sur le bord du texte ({boxes[0][0]}, {edge})'
    assert page.evaluate("document.documentElement.scrollWidth") <= 390
    page.screenshot(path=f'{out}/if-1-decouverte-deux-images.png')

    # ---- La question : l'image de la forme demandée.
    assert page.evaluate(FORCE, [WORD, 'f']) == 'f'; page.wait_for_selector('.question .formword')
    # A1, début de l'apprentissage : l'image fait partie de l'échafaudage (16 décembre 2026), et c'est celle de la forme demandée.
    assert page.get_attribute('.card.study img.illus', 'src') == img2, 'au féminin : la serveuse'
    assert page.locator('.card .twoforms').count() == 0
    page.screenshot(path=f'{out}/if-1-question-au-feminin.png')
    # Le retour après une erreur : la même image, à côté du mot.
    page.fill('input[data-typed], .typed input, input[type=text]', 'une table'); page.keyboard.press('Enter')
    page.wait_for_function(f"!!{S}.feedback"); page.wait_for_selector('.feedback .recapimg')
    assert page.get_attribute('.feedback .recapimg', 'src') == img2, 'retour : l’image de la forme demandée'
    page.screenshot(path=f'{out}/if-1-retour-au-feminin.png')
    assert page.evaluate(FORCE, [WORD, 'm']) == 'm'; page.wait_for_selector('.question .formword')
    page.fill('input[data-typed], .typed input, input[type=text]', 'une table'); page.keyboard.press('Enter')
    page.wait_for_function(f"!!{S}.feedback"); page.wait_for_selector('.feedback .recapimg')
    assert page.get_attribute('.feedback .recapimg', 'src') == img1, 'retour au masculin : le serveur'
    page.screenshot(path=f'{out}/if-1-question-au-masculin.png')

    # ---- 2. Enseignant : la seconde image dans la fiche.
    page.goto('about:blank'); page.goto(teacher); page.wait_for_selector('.deck'); page.click('[data-action=teacher]')
    page.wait_for_selector('.decklist [data-action=edit]'); page.locator('.decklist [data-action=edit]').first.click(); page.wait_for_selector('.cardlist')
    page.locator('.cardrow[data-action=card]', has_text='serveuse').click(); page.wait_for_selector('form[data-submit=card]')
    box = page.locator('[data-img2]'); assert box.is_visible()
    assert flat(box.locator('legend').inner_text()) == 'Image de « une serveuse »', box.locator('legend').inner_text()
    one = page.locator('[data-img1]'); assert flat(one.inner_text()) == 'Image de « Un serveur »', one.inner_text()
    assert flat(box.locator('.sethint').inner_text()) == 'Seulement si le mot désigne une personne. Même tenue et mêmes couleurs que la première image.'
    assert box.locator('[data-preview=image2]').get_attribute('src') == img2
    box.scroll_into_view_if_needed(); page.screenshot(path=f'{out}/if-2-fiche-seconde-image.png')
    # Un adjectif à deux formes n'a pas de seconde image ; un nom à une forme non plus ; le champ suit la catégorie et le mot.
    gone = page.locator('[data-img2gone]'); assert not gone.is_visible()
    page.select_option('select[name=pos]', 'adjectif'); assert not box.is_visible(), 'adjectif : pas de seconde image'
    assert gone.is_visible() and flat(gone.inner_text()) == "La seconde image sera retirée à l'enregistrement : elle ne sert que pour un nom à deux formes.", 'jamais de perte silencieuse'
    assert flat(one.inner_text()) == 'Image', 'une seule image : son nom habituel'
    page.select_option('select[name=pos]', 'nom'); assert box.is_visible() and not gone.is_visible()
    page.fill('input[name=word]', 'Un serveur'); page.dispatch_event('input[name=word]', 'change'); assert not box.is_visible(), 'une seule forme : pas de seconde image'
    page.fill('input[name=word]', 'Un vendeur / une vendeuse'); page.dispatch_event('input[name=word]', 'change'); assert box.is_visible()
    assert flat(box.locator('legend').inner_text()) == 'Image de « une vendeuse »'
    page.fill('input[name=word]', WORD); page.dispatch_event('input[name=word]', 'change')
    # « Retirer », enregistrer : la fiche garde la première image, et le contrôle du paquet le dit, avec son action.
    box.locator('[data-action=clear]').click(); assert not box.locator('[data-preview=image2]').is_visible() and not gone.is_visible()
    page.click('form[data-submit=card] button.primary'); page.wait_for_selector('.cardlist')
    assert page.evaluate(f"[!!{CARD}.image, {CARD}.image2 === undefined]") == [True, True]
    page.goto('about:blank'); page.goto(teacher); page.wait_for_selector('.deck'); page.click('[data-action=teacher]')
    n = controle(page, page.evaluate(f"{S}.decks[0].name"))      # le contrôle est une page à part : celle du paquet
    tip = blocs(page, 'tip').filter(has_text='à deux formes'); assert tip.count() == 1 and n['tip'] >= 1 and blocs(page).filter(has_text='à deux formes').count() == 1, 'un conseil, rangé dans « Conseils »'
    assert flat(tip.locator('h3').inner_text()) == '1 nom(s) à deux formes avec une seule image.', tip.locator('h3').inner_text()
    assert flat(tip.locator('h3 + p').inner_text()) == 'Si le mot désigne une personne, ouvre la fiche et ajoute l\'image de la seconde forme. Sinon, ne change rien.', tip.locator('h3 + p').inner_text()
    assert [flat(x) for x in tip.locator('.ctrow b').all_inner_texts()] == [WORD], 'la fiche du conseil, et elle seule'
    tip.scroll_into_view_if_needed(); page.screenshot(path=f'{out}/if-2-conseil-une-seule-image.png')
    # Le mot du conseil ouvre la fiche ; une image choisie devient la seconde image.
    tip.locator('.ctrow [data-action=ct-open]').first.click(); page.wait_for_selector('form[data-submit=card]')
    assert page.input_value('form[data-submit=card] input[name=word]') == WORD
    tmp = os.path.join(tempfile.mkdtemp(), 'serveuse.png'); png(tmp)
    page.set_input_files('input[data-file=image2]', tmp); until(page, "!document.querySelector('[data-preview=image2]').hidden")
    page.click('form[data-submit=card] button.primary'); page.wait_for_selector('.ctmsg')      # fiche ouverte depuis le contrôle : on y revient, le conseil est réglé
    assert 'Réglé à l\'instant' in flat(blocs(page, 'tip').filter(has_text='à deux formes').locator('.ctrow.solved').inner_text())
    got = page.evaluate(f"{CARD}.image2"); assert got and got.startswith('data:image/') and got != img2
    assert page.evaluate(f"JSON.parse(JSON.stringify({S}.decks[0].cards.map(c => !!c.image2))).filter(Boolean).length") == 1

    # ---- 3. Une démonstration installée avant ce lot (sans seconde image), restée intacte : elle la reçoit à l'ouverture.
    c2 = b.new_context(viewport={'width': 390, 'height': 844}, locale='fr-FR'); c2.add_init_script(__import__('_outils').AUTO_WORD); p2 = c2.new_page(); p2.on('pageerror', lambda e: errs.append(str(e)))
    p2.goto(url); p2.wait_for_selector('.deck')
    strip = "async () => { const store = await import('./js/store.js'), ds = await store.get('decks'); for (const c of ds[0].cards) delete c.image2; %s await store.set('decks', ds); return ds[0].cards.filter(c => c.image2).length; }"
    assert p2.evaluate(strip % '') == 0
    p2.goto('about:blank'); p2.goto(url); p2.wait_for_selector('.deck')
    assert p2.evaluate(f"{CARD}.image2") == img2, 'démonstration intacte : la serveuse arrive'
    assert p2.evaluate("async () => { const store = await import('./js/store.js'); return (await store.get('decks'))[0].cards.filter(c => c.image2).length; }") == 1, 'et elle est enregistrée'
    # Modifiée par l'enseignant (une définition réécrite) : elle n'est pas touchée.
    assert p2.evaluate(strip % "ds[0].cards[0].definition = 'Ma définition.';") == 0
    p2.goto('about:blank'); p2.goto(url); p2.wait_for_selector('.deck')
    assert p2.evaluate(f"{CARD}.image2 === undefined"), 'démonstration modifiée : rien n’est ajouté'
    assert not errs, errs
    b.close()
print('if_test : ok')
