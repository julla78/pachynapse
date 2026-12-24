# Parcours du pas à pas « Créer un paquet » : python3 tests/tuto_test.py <url de enseignant.html> <dossier de captures>
#   1. Accueil enseignant, réglages, refus si le niveau manque, compte des mots, clavier.
#   2. Copie de la Demande 1 (presse-papiers vérifié), échec de copie, rechargement puis « Reprendre ».
#   3. Dépannage, réponse illisible, réponse incomplète entourée de phrases, « Coller la suite », fichier déposé.
#   4. Les trois nombres, repli du contrôle, images, export (fichier relu), message aux étudiants, fin.
#   5. Collage hostile : rien ne s'exécute, la page ne se fige pas.
# Le paquet d'essai est inventé pour ce test (anglais B1, cinq fiches).
import sys, re, json, time, os, tempfile
from playwright.sync_api import sync_playwright
from _controle import GROUPS, titres, pastilles, controle, retour, ligne

url, out = sys.argv[1], sys.argv[2]
S = 'window.__pachynapse.state'
flat = lambda x: re.sub(r'\s+', ' ', re.sub(r'[  ]', ' ', (x or '').replace('’', "'"))).strip()
WORDS = ['a flat tyre', 'to pump up', 'a brake', 'a saddle', 'a helmet']
def card(w, d, tr, a, b): return {'word': w, 'definition': d, 'translations': {'fr': tr}, 'examples': [a, b], 'pos': 'nom'}
CARDS = [card('a flat tyre', 'a wheel cover with no air left inside', 'un pneu à plat', 'I cannot ride today: I have [a flat tyre].', 'She fixed [a flat tyre] in ten minutes.'),
         card('to pump up', 'to fill something with air', 'gonfler', 'You need [to pump up] the front wheel.', 'He forgot [to pump up] his wheels.'),
         card('a brake', 'the part that makes a bike slow down or stop', 'un frein', 'Press [a brake] gently on wet roads.', 'The shop checked [a brake] for free.'),
         card('a saddle', 'the seat of a bike', 'une selle', 'This is [a saddle] for long trips.', 'I bought [a saddle] last week.'),
         card('a helmet', 'a hard hat that protects your head', 'un casque', 'Always wear [a helmet] in town.', 'He left [a helmet] at the shop.')]
CARDS[3]['doubt'] = 'I am not sure « a saddle » is the word for a motorbike seat.'      # un doute de l'IA : un nombre « à vérifier » qui n'est pas zéro
def answer(cards): return 'Voici vos fiches :\n```json\n' + json.dumps({'name': 'At the bike shop (B1)', 'lang': 'en', 'level': 'B1', 'cards': cards}, ensure_ascii=False, indent=1) + '\n```\nBonne continuation !'
PASTE = """(text => { const el = document.querySelector('[data-tupaste]'), dt = new DataTransfer(); dt.setData('text/plain', text); el.focus();
  el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true })); })"""
DROP = """(([name, text]) => { const dt = new DataTransfer(); dt.items.add(new File([text], name)); const el = document.querySelector('[data-tudrop]');
  for (const k of ['dragover', 'drop']) el.dispatchEvent(new DragEvent(k, { dataTransfer: dt, bubbles: true, cancelable: true })); })"""
KV = """key => new Promise(res => { const r = indexedDB.open('elefiches', 1); r.onsuccess = () => { const q = r.result.transaction('kv').objectStore('kv').get(key); q.onsuccess = () => res(q.result ?? null); }; })"""
def until(page, expr, ms=8000):      # attente par relectures : la politique de sécurité du site interdit l'évaluation de texte dans la page
    for _ in range(ms // 100):
        if page.evaluate(expr): return
        page.wait_for_timeout(100)
    raise AssertionError('attente dépassée : ' + expr)
def title(page): return flat(page.inner_text('.tucard h1'))
def on_title(page): return page.evaluate("document.activeElement?.tagName === 'H1'")

def shots(page, name):      # chaque écran en 1200 px et en 390 px, taille réelle
    for w in (1200, 390):
        page.set_viewport_size({'width': w, 'height': 900}); page.wait_for_timeout(80); page.screenshot(path=f'{out}/{name}-{w}.png', full_page=True)
        over = page.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth"); assert over <= 0, (name, w, 'la page dépasse en largeur', over)
    page.set_viewport_size({'width': 1200, 'height': 900})

def describe(page, topic):
    page.select_option('[data-tu=lang]', 'en'); page.select_option('[data-tu=level]', 'B1'); page.fill('[data-tu=topic]', topic); page.fill('[data-tu=words]', '\n'.join(WORDS))

with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    c = b.new_context(viewport={'width': 1200, 'height': 900}, locale='fr-FR', accept_downloads=True); c.add_init_script(__import__('_outils').AUTO_WORD); c.grant_permissions(['clipboard-read', 'clipboard-write'])
    page = c.new_page(); errs = []
    def watch(pg): pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None); pg.on('pageerror', lambda e: errs.append(str(e)))
    watch(page)
    clip = lambda: page.evaluate("navigator.clipboard.readText()")

    # ---- 1. Accueil, puis écran 1.
    page.goto(url); page.wait_for_selector('[data-action=tuto-start]')
    home = flat(page.inner_text('#app')); assert "Crée ton paquet, relis-le, puis envoie-le à tes étudiants." in home and 'Mes paquets' in home
    assert not page.is_visible('form[data-submit=import]') and page.locator('details.tfold').count() >= 3, 'import, essai et tableur sont repliés'
    assert page.locator('.tdeck [data-action=audit]').count() == page.locator('.tdeck').count() >= 1
    shots(page, 'tuto-0-accueil')
    page.click('[data-action=tuto-start]'); page.wait_for_selector('.tucard h1'); assert title(page) == 'Décris ton paquet' and on_title(page)
    assert page.locator('.tufrise li[aria-current=step]').count() == 1 and flat(page.inner_text('.tufrise li[aria-current=step]')) == '1 Décris'
    assert flat(page.inner_text('.tuplace')) == 'Ici' and 'Étape 1 sur 4' in flat(page.inner_text('.tuwhere'))
    page.click('[data-action=tu-done]'); err = page.locator('[data-tuerr]')
    assert err.is_visible() and flat(err.inner_text()) == 'Choisis le niveau.' and title(page) == 'Décris ton paquet', 'sans niveau : refus'
    assert page.evaluate("document.activeElement?.dataset.tu") == 'level', 'le champ fautif reçoit le focus'
    page.select_option('[data-tu=lang]', 'en'); page.select_option('[data-tu=level]', 'B1'); assert err.is_hidden()
    page.click('[data-action=tu-done]'); assert flat(err.inner_text()) == 'Écris le nom du paquet.'
    page.fill('[data-tu=topic]', 'At the bike shop'); page.fill('[data-tu=words]', 'a flat tyre\nto pump up')
    assert flat(page.inner_text('p[data-tucount]')) == '2 mots'
    page.click('[data-action=tu-done]'); assert 'au moins 3 mots' in flat(err.inner_text())
    page.locator('[data-tu=words]').focus(); page.keyboard.press('Control+A'); page.keyboard.type('\n'.join(WORDS))      # au clavier : le compte suit la saisie, le curseur reste dans la case
    assert flat(page.inner_text('p[data-tucount]')) == '5 mots' and '« 5 mots », sous la case.' in flat(page.inner_text('.tusee'))
    assert page.evaluate("document.activeElement?.dataset.tu") == 'words', 'la saisie ne redessine pas la page'
    page.click('.tumore summary'); page.select_option('[data-tu=examples]', '2'); assert page.is_visible('[data-exwarn]')
    page.select_option('[data-tu=examples]', '4'); assert page.is_hidden('[data-exwarn]'); assert page.locator('[data-tu=grid] option').count() == 5
    shots(page, 'tuto-1-decrire')
    page.locator('[data-action=tu-done]').focus(); page.keyboard.press('Enter'); page.wait_for_selector('[data-tu=goal]'); page.click('[data-action=tu-done]'); assert 'doivent pouvoir faire' in flat(page.inner_text('[data-tuerr]')); shots(page, 'tuto-1b-objectif'); page.fill('[data-tu=goal]', 'réparer un vélo avec un collègue'); page.locator('[data-action=tu-done]').focus(); page.keyboard.press('Enter'); until(page, "document.querySelector('.tucard h1')?.textContent.includes('Copie')")      # « C'est fait » au clavier

    # ---- 2. Copier la Demande 1.
    assert on_title(page) and 'geste 1 sur 2' in flat(page.inner_text('.tuwhere')) and flat(page.inner_text('.tufrise li.done')) == '✓ Décris (faite)'
    assert not page.is_visible('pre[data-prompt=cards]'), 'la Demande n’est pas affichée d’office'
    page.click('[data-action=tu-copy][data-k=d1]'); until(page, "document.querySelector('[data-copied=d1]').textContent !== ''")
    assert flat(page.inner_text('[data-copied=d1]')) == 'Demande 1 copiée' and page.get_attribute('[data-copied=d1]', 'role') == 'status'
    d1 = clip(); assert 'At the bike shop' in d1 and all(w in d1 for w in WORDS) and len(d1) > 500, d1[:200]
    assert d1 == page.locator('pre[data-prompt=cards]').text_content() and page.is_hidden('[data-fail=d1]')
    shots(page, 'tuto-2a-copier')
    page.evaluate("(() => { navigator.clipboard.writeText = () => Promise.reject(new Error('refus')); })()")      # échec de copie
    page.click('[data-action=tu-copy][data-k=d1]'); page.wait_for_selector('[data-fail=d1]:not([hidden])')
    fail = flat(page.inner_text('[data-fail=d1]')); assert "La copie n'a pas marché." in fail and 'Ctrl + A' in fail and 'Ctrl + C' in fail, fail
    assert page.input_value('[data-manual=d1]') == d1 and flat(page.inner_text('[data-copied=d1]')) == '' and page.evaluate("document.activeElement?.dataset.manual") == 'd1'
    shots(page, 'tuto-2a-copie-echec')
    page.reload(); page.wait_for_selector('[data-action=tuto-open]')      # la page fermée au milieu : « Reprendre »
    assert 'At the bike shop : tu en es à l\'étape 2 sur 4.' in flat(page.inner_text('.turesume')), flat(page.inner_text('.turesume'))
    saved = page.evaluate(KV, 'tuto'); assert saved['at'] == 'copy' and saved['level'] == 'B1' and saved['topic'] == 'At the bike shop', saved
    page.click('[data-action=tuto-new]'); assert 'sera oublié' in flat(page.inner_text('.tcreate .banner')); shots(page, 'tuto-0-accueil-reprendre')
    page.click('[data-action=tuto-new-no]'); assert page.locator('.tcreate .banner').count() == 0
    page.click('[data-action=tuto-open]'); page.wait_for_selector('.tucard h1'); assert title(page) == 'Copie la Demande 1'
    page.click('[data-action=tu-done]'); page.wait_for_selector('.tuplace.ai')

    # ---- 3. Dans ton IA, puis dépannage.
    assert title(page) == 'Colle la Demande 1 dans ton IA' and flat(page.inner_text('.tuplace')) == 'Dans ton IA' and page.locator('.tunum li').count() == 3
    see = flat(page.inner_text('.tusee')); assert see.startswith('Tu vois : un bloc de texte qui ressemble à du code.') and 'Attends que ton IA ait fini.' in see, see
    shots(page, 'tuto-2b-ia')
    page.click('[data-action=tu-help]'); page.wait_for_selector('.tucase'); assert title(page) == 'Que vois-tu à la place ?' and on_title(page)
    cases = [flat(x) for x in page.locator('.tucase > summary').all_inner_texts()]
    assert cases[0] == 'Mon IA me pose une question' and cases[-1] == 'Autre chose' and len(cases) == 8, cases
    page.click('.tucase:first-of-type > summary'); page.click('[data-action=tu-copy][data-k=ask]'); until(page, "document.querySelector('[data-copied=ask]').textContent !== ''")
    assert clip() == 'Fais comme tu penses, sans me poser de question.'
    page.click('.tucase:nth-of-type(2) > summary'); page.click('[data-action=tu-copy][data-k=cont]'); until(page, "document.querySelector('[data-copied=cont]').textContent !== ''"); assert clip() == 'continue'
    page.click('.tucase:last-of-type > summary'); assert page.locator('.tucase a[href^="mailto:"]').count() == 0 and 'Pachynapse a gardé où tu en étais' in flat(page.inner_text('.tucase:last-of-type'))      # plus d'adresse de contact : un geste à faire
    shots(page, 'tuto-depannage')
    page.click('[data-action=tu-help-off]'); assert title(page) == 'Colle la Demande 1 dans ton IA'
    page.click('[data-action=tu-done]'); until(page, "document.querySelector('.tucard h1')?.textContent.includes('Colle ici')")

    # ---- 4. La réponse de l'IA.
    assert 'geste 1 sur 5' in flat(page.inner_text('.tuwhere')); n0 = page.evaluate(f"{S}.decks.length")
    page.click('[data-action=tu-read]'); page.wait_for_selector('.tubad'); assert "Colle d'abord la réponse" in flat(page.inner_text('.tubad'))
    page.evaluate(PASTE, 'Bonjour ! Je ne peux pas écrire ces fiches aujourd’hui. { pas du JSON }'); page.wait_for_selector('.tubad')      # réponse illisible
    assert 'Je ne trouve pas de fiches' in flat(page.inner_text('.tubad')) and page.evaluate(f"{S}.decks.length") == n0 and page.locator('.tubad [data-case=notcards]').count() == 1
    shots(page, 'tuto-2c-illisible')
    page.evaluate("t => navigator.clipboard.writeText(t)", answer(CARDS[:3])); page.locator('[data-tupaste]').focus(); page.keyboard.press('Control+V')      # un vrai collage : trois fiches sur cinq, entourées de phrases
    page.wait_for_selector('.tugot'); got = flat(page.inner_text('.tugot'))
    assert got.startswith('3 fiches reçues sur 5. Il manque 2 fiches.') and 'écris « continue »' in got, got
    d = page.evaluate(f"(() => {{ const d = {S}.decks.find(x => x.id === {S}.tuto.deckId); return {{ name: d.name, lang: d.lang, level: d.level, n: d.cards.length }}; }})()")
    assert d == {'name': 'At the bike shop', 'lang': 'en', 'level': 'B1', 'n': 3}, d
    assert any(x['name'] == 'At the bike shop' and len(x['cards']) == 3 for x in page.evaluate(KV, 'decks')), 'le paquet est enregistré tout de suite'
    assert flat(page.inner_text('[data-action=tu-done]')) == 'Continuer avec 3 fiches'
    shots(page, 'tuto-2c-incomplet')
    page.click('[data-action=tu-more]'); assert page.input_value('[data-tupaste]') == '' and page.evaluate("document.activeElement?.dataset.tupaste") == ''
    page.evaluate(PASTE, answer(CARDS[2:])); until(page, f"{S}.decks.find(x => x.id === {S}.tuto.deckId).cards.length === 5")      # la suite, avec une fiche répétée : aucun doublon
    until(page, "(document.querySelector('.tugot')?.innerText || '').trim().search(/^5\\s/) === 0")      # l'écran se redessine après l'enregistrement du paquet
    got = flat(page.inner_text('.tugot')); assert got.startswith('5 fiches reçues sur 5.') and '2 fiches ajoutées à la suite.' in got and 'manque' not in got, got
    shots(page, 'tuto-2c-complet')
    page.click('.tuacts [data-action=tu-done]'); until(page, "document.querySelector('.tucard h1')?.textContent.includes('Relis')")

    # ---- 5. Relire : les trois nombres, le repli du contrôle.
    see = flat(page.inner_text('.tusee')); assert see == 'Tu vois : « At the bike shop : 5 fiches reçues ».', see
    want = page.evaluate(f"import('./js/deck.js').then(m => m.auditCounts({S}.decks.find(x => x.id === {S}.tuto.deckId)))")
    nums = [int(x) for x in page.locator('.tunums b').all_inner_texts()]; assert nums == [want['fix'], want['check'], want['tip']], (nums, want)
    shots(page, 'tuto-3a-relire')
    assert want['check'] == 1 and want['tip'] >= 1, want      # des nombres qui ne sont pas tous à zéro : la comparaison qui suit dit quelque chose
    tunums = lambda: dict(zip(GROUPS, [int(x) for x in page.locator('.tunums b').all_inner_texts()]))
    links = lambda: [(flat(x.inner_text()), x.get_attribute('data-action')) for x in page.locator('#app > button.link').all()]
    def to_audit():      # « Ouvrir le contrôle » ouvre la vraie page du contrôle, dont la seule sortie est le retour au pas à pas
        bt = page.locator('.tucard [data-action=audit]'); assert bt.get_attribute('data-back') == 'tuto' and bt.get_attribute('data-id') == page.evaluate(f"{S}.tuto.deckId")
        bt.click(); page.wait_for_selector('.ctsec')
        assert page.evaluate(f"[{S}.view, {S}.auditId === {S}.tuto.deckId, {S}.auditBack, {S}.tuto.at]") == ['audit', True, 'tuto', 'review']
        assert flat(page.inner_text('#app h1')) == 'Contrôle du paquet' and on_title(page) and flat(page.inner_text('#app .lead')).startswith('At the bike shop · ')
        assert links() == [('← Retour au pas à pas', 'tuto-open')] and page.locator('#app [data-action=teacher]').count() == 0, links()
    def to_tuto():       # « Retour au pas à pas » ramène au même écran, titre annoncé
        page.click('#app > button.link[data-action=tuto-open]'); page.wait_for_selector('.tucard h1')
        assert title(page) == 'Relis ton paquet' and on_title(page) and page.evaluate(f"[{S}.view, {S}.tuto.at]") == ['tuto', 'review']
    before = tunums(); to_audit(); assert titres(page) == before, ('écran « Relis ton paquet »', before, 'page du contrôle', titres(page))
    assert page.locator('.cttable tbody tr').count() == 1 and 'a saddle' in flat(page.inner_text('.cttable tbody tr'))
    shots(page, 'tuto-3a-controle'); to_tuto(); assert tunums() == before
    # Depuis le contrôle ouvert par le pas à pas : « Ouvrir la fiche », puis « Enregistrer », ramène au contrôle ; le retour au pas à pas marche encore.
    to_audit(); blk = page.locator('.ctblock:has(h3[data-fh=auNoSituation])'); assert blk.locator('.ctrow:not(.solved)').count() == 5
    blk.locator('.ctrow', has_text='a helmet').locator('[data-action=ct-open]').click(); page.wait_for_selector('form[data-submit=card]')
    assert page.input_value('form[data-submit=card] input[name=word]') == 'a helmet' and links() == [('← Contrôle du paquet', 'ct-back')], links()
    page.click('#app > button.link[data-action=ct-back]'); page.wait_for_selector('.ctsec')      # sans enregistrer : le contrôle, et toujours le retour au pas à pas
    assert page.evaluate(f"[{S}.view, {S}.auditBack]") == ['audit', 'tuto'] and links() == [('← Retour au pas à pas', 'tuto-open')] and page.locator('.ctmsg').count() == 0
    blk.locator('.ctrow', has_text='a helmet').locator('[data-action=ct-open]').click(); page.wait_for_selector('form[data-submit=card]')
    page.fill('form[data-submit=card] [name=situation]', 'You are choosing safety gear in a bike shop.'); shots(page, 'tuto-3a-fiche'); page.click('form[data-submit=card] button.primary'); page.wait_for_selector('.ctmsg')
    assert page.evaluate(f"[{S}.view, {S}.auditBack, {S}.decks.find(x => x.id === {S}.tuto.deckId).cards.find(c => c.word === 'a helmet').situation]") == ['audit', 'tuto', 'You are choosing safety gear in a bike shop.']
    assert 'Fiche enregistrée.' in flat(page.inner_text('.ctmsg')) and "Réglé à l'instant" in flat(blk.locator('.ctrow.solved', has_text='a helmet').inner_text()) and blk.locator('.ctrow:not(.solved)').count() == 4
    assert links() == [('← Retour au pas à pas', 'tuto-open')] and titres(page) == before, (links(), titres(page))
    # « Vu » sur le doute : le nombre « à vérifier » baisse, et il baisse PARTOUT (page du contrôle, écran du pas à pas, « Mes paquets »).
    page.click('.cttable [data-action=ct-seen]'); until(page, f"!{S}.decks.find(x => x.id === {S}.tuto.deckId).cards.some(c => c.doubt)")
    after = titres(page); assert after == {**before, 'check': 0}, (before, after)
    to_tuto(); assert tunums() == after, ('page du contrôle', after, 'écran « Relis ton paquet »', tunums())
    page.click('[data-action=tuto-quit]'); page.wait_for_selector('.tdeck'); assert page.evaluate(f"{S}.view") == 'teacher'
    assert pastilles(page, 'At the bike shop') == after, ('page du contrôle', after, '« Mes paquets »', pastilles(page, 'At the bike shop'))
    assert page.locator('.tdeck .tupill').count() == 0 and page.locator('.tdeck [data-action=audit][data-back]').count() == 0, 'sur « Mes paquets » : les pastilles du contrôle, et un bouton sans retour au pas à pas'
    # Le contrôle ouvert depuis « Mes paquets » ne ramène pas au pas à pas ; « Reprendre » retrouve l'écran quitté.
    assert controle(page, 'At the bike shop') == after and links() == [('← Mes paquets', 'teacher')] and page.evaluate(f"{S}.auditBack") is None, links()
    retour(page); assert 'étape 3 sur 4' in flat(page.inner_text('.turesume')); page.click('[data-action=tuto-open]'); page.wait_for_selector('.tucard h1'); assert title(page) == 'Relis ton paquet' and tunums() == after
    page.click('[data-action=tu-done]'); until(page, "document.querySelector('.tucard h1')?.textContent.includes('scènes')"); page.click('[data-action=tu-scskip]'); until(page, "document.querySelector('.tucard h1')?.textContent.includes('images')")

    # ---- 6. Images : trois choix.
    assert page.locator('[data-action=tu-pick]').count() == 3 and page.locator('.tuacts [data-action=tu-done]').count() == 0 and 'Choisis pour continuer.' in flat(page.inner_text('.tuacts'))
    shots(page, 'tuto-3b-images')
    page.click('[data-action=tu-pick][data-v=own]'); until(page, "document.querySelector('.tucard h1')?.textContent.includes('propres images')")      # le choix mène à l'écran d'images du pas à pas, plus à la page « Images »
    assert page.evaluate(f"{S}.view") == 'tuto'; page.click('[data-action=tu-back]'); assert title(page) == 'Veux-tu ajouter des images ?'
    assert page.get_attribute('[data-action=tu-pick][data-v=own]', 'aria-pressed') == 'true' and page.locator('.tuacts [data-action=tu-done]').count() == 1
    page.click('[data-action=tu-back]'); assert title(page) == 'Colle les scènes'; page.click('[data-action=tu-back]'); page.click('[data-action=tu-back]'); assert title(page) == 'Relis ton paquet'; page.click('[data-action=tu-done]'); page.click('[data-action=tu-scskip]')
    page.click('[data-action=tu-pick][data-v=none]'); until(page, "document.querySelector('.tucard h1')?.textContent.includes('Exporte')")

    # ---- 7. Exporter et envoyer.
    assert flat(page.inner_text('.tufrise li[aria-current=step]')) == '4 Envoie' and 'at-the-bike-shop-b1.json' in flat(page.inner_text('.tusee'))
    with page.expect_download() as dl: page.click('[data-action=tu-export]')
    path = os.path.join(tempfile.mkdtemp(), dl.value.suggested_filename); dl.value.save_as(path); text = open(path, encoding='utf-8').read()
    assert dl.value.suggested_filename == 'at-the-bike-shop-b1.json' and re.match(r'^\{\s*"pachynapse": 1,', text), text[:60]
    back = page.evaluate("t => import('./js/deck.js').then(m => { const d = m.deckFromJSON(t); return { name: d.name, lang: d.lang, level: d.level, words: d.cards.map(c => c.word) }; })", text)
    assert back == {'name': 'At the bike shop', 'lang': 'en', 'level': 'B1', 'words': WORDS}, back
    base = url.rsplit('/', 1)[0] + '/'; msg = page.input_value('[data-manual=msg]')
    assert '« At the bike shop »' in msg and base in msg and '.html' not in msg and 'Touche « Ouvrir un paquet reçu »' in msg and 'Tu vois « Paquet importé ! »' in msg and ' ' not in msg, msg
    page.click('[data-action=tu-copy][data-k=msg]'); until(page, "document.querySelector('[data-copied=msg]').textContent !== ''"); assert clip() == msg
    shots(page, 'tuto-4-exporter')
    st = c.new_page(); watch(st); st.goto(base + 'index.html'); st.wait_for_selector('.deck')      # la page étudiant dit bien ces mots-là
    assert 'Ouvrir un paquet reçu' in flat(st.inner_text('#app')); st.set_input_files('input[data-file=packet]', path)
    st.wait_for_selector('.banner.good'); assert 'Paquet importé !' in flat(st.inner_text('.banner.good'))
    # La page de l'étudiant n'affiche ni le pas à pas ni le contrôle : ni par une adresse, ni par un état posé à la main, ni par un bouton forgé.
    PRO = '.ctsec, .ctsum, .tucard, .tufrise, [data-action=audit], [data-action=tuto-start], [data-action=tuto-open], [data-action^=ct-], [data-action^=tu-]'
    assert st.evaluate(f"{S}.decks.some(d => d.name === 'At the bike shop')") and st.locator(PRO).count() == 0
    for h in ('#audit', '#tuto', '#controle', '#accueil'):
        st.goto('about:blank'); st.goto(base + 'index.html' + h); st.wait_for_selector('.deck'); assert st.evaluate(f"{S}.view || 'home'") == 'home' and st.locator(PRO).count() == 0, h
    home_txt = flat(st.inner_text('#app'))
    FORGE = "(v => { const S = window.__pachynapse.state, d = S.decks.find(x => x.name === 'At the bike shop'); S.view = v; S.auditId = d.id; S.auditBack = 'tuto'; S.audit = null; S.tuto = { at: 'review', lang: 'en', level: 'B1', topic: 'x', has: true, words: 'a\\nb\\nc', count: 20, examples: 4, langs: '', grid: '3x3', deckId: d.id, pick: '' }; window.__pachynapse.rerender(); })"
    for v in ('audit', 'tuto'):
        st.evaluate(FORGE, v); st.wait_for_timeout(150)
        assert st.locator(PRO).count() == 0 and st.locator('.deck').count() >= 1 and flat(st.inner_text('#app')) == home_txt, (v, 'la page étudiant affiche autre chose que son accueil')
    st.evaluate("(() => { const S = window.__pachynapse.state, d = S.decks.find(x => x.name === 'At the bike shop'); S.view = 'home'; delete S.tuto; window.__pachynapse.rerender(); for (const [id, a] of [['f1', 'audit'], ['f2', 'tuto-start'], ['f3', 'tuto-open'], ['f4', 'ct-open']]) { const b = document.createElement('button'); b.id = id; b.dataset.action = a; b.dataset.id = d.id; b.dataset.back = 'tuto'; b.textContent = a; document.querySelector('#app').append(b); } })()")
    for f in ('f1', 'f2', 'f3', 'f4'):
        st.click('#' + f); st.wait_for_timeout(120); assert st.evaluate(f"{S}.view || 'home'") == 'home' and st.locator('.ctsec, .tucard').count() == 0, (f, 'un bouton forgé ouvre une page de l’enseignant')
    st.close()
    whole = page.evaluate("import('./js/i18n.js').then(m => Object.values(m.STR).flatMap(L => Object.entries(L).filter(([k]) => /^tu[A-Z]/.test(k)).map(([, v]) => String(v))).join(' '))")
    # Deux IA seulement sont citées, en exemple, dans une seule phrase (décision du 13 décembre 2026 : elles ont passé l'essai).
    assert not re.search(r'claude|copilot|mistral|[—–]', whole, re.I), 'aucun autre nom d’IA, aucun tiret long dans les textes du pas à pas'
    assert len(re.findall(r'chatgpt', whole, re.I)) == len(re.findall(r'gemini', whole, re.I)) <= 3, 'ChatGPT et Gemini : cités ensemble, une fois par langue au plus'
    page.click('.tuacts [data-action=tu-done]'); page.wait_for_selector('[data-action=tuto-start]')      # « C'est fini »
    assert page.evaluate(KV, 'tuto') is None and page.locator('.tdeck', has_text='At the bike shop').count() == 1 and 'est prêt' in flat(page.inner_text('.banner.good'))

    # ---- 8. Fichier déposé, nom déjà pris, puis collage hostile (autre pas à pas).
    page.click('[data-action=tuto-start]'); describe(page, 'At the bike shop'); page.click('[data-action=tu-done]'); page.wait_for_selector('[data-tu=goal]'); page.fill('[data-tu=goal]', 'parler de son travail à un collègue'); page.click('[data-action=tu-done]'); page.click('[data-action=tu-done]'); page.click('[data-action=tu-done]')
    until(page, "document.querySelector('.tucard h1')?.textContent.includes('Colle ici')")
    page.evaluate(DROP, ['image.png', 'x']); page.wait_for_selector('.tubad'); assert 'Ce fichier ne convient pas' in flat(page.inner_text('.tubad'))
    page.evaluate(DROP, ['reponse.md', answer(CARDS)]); page.wait_for_selector('.tugot'); got = flat(page.inner_text('.tugot'))
    assert got.startswith('5 fiches reçues sur 5.') and 'Le nouveau s\'appelle « At the bike shop (2) »' in got, got      # le premier paquet n'est pas écrasé
    assert sorted(x['name'] for x in page.evaluate(KV, 'decks') if x['name'].startswith('At the bike')) == ['At the bike shop', 'At the bike shop (2)']
    page.click('[data-action=tuto-quit]'); page.click('[data-action=tuto-new]'); page.wait_for_timeout(900); page.click('[data-action=tuto-new-yes]'); page.wait_for_selector('[data-tu=topic]')
    describe(page, 'Hostile'); page.click('[data-action=tu-done]'); page.wait_for_selector('[data-tu=goal]'); page.fill('[data-tu=goal]', 'parler de son travail à un collègue'); page.click('[data-action=tu-done]'); page.click('[data-action=tu-done]'); page.click('[data-action=tu-done]'); until(page, "document.querySelector('.tucard h1')?.textContent.includes('Colle ici')")
    evil = '<img src=x onerror="window.__pwn=1">'
    bad = json.dumps({'__proto__': {'pwn': 1}, 'name': evil, 'lang': evil, 'cards': [{'word': evil + str(i), 'definition': evil, 'translations': {'__proto__': 'x', 'fr': evil}, 'examples': [evil], '__proto__': {'pwn': 1}} for i in range(3)]})
    t0 = time.time(); page.evaluate(PASTE, bad + '\n' + 'x{"a":[' * 10 + 'y' * (4_999_000 - len(bad))); page.wait_for_selector('.tugot, .tubad'); took = time.time() - t0
    assert took < 2, ('le collage de 5 Mo fige la page', took)
    page.evaluate(PASTE, 'z' * 5_000_001); page.wait_for_selector('.tubad'); assert 'trop long' in flat(page.inner_text('.tubad'))
    page.click('[data-action=tuto-quit]'); page.wait_for_selector('.tdeck'); page.wait_for_timeout(300)
    assert page.evaluate("window.__pwn === undefined && ({}).pwn === undefined && !document.querySelector('img[src=x]')"), 'rien de collé ne s’exécute'
    assert page.evaluate(f"{S}.decks.some(d => d.name === 'Hostile' && d.lang === 'en' && d.cards.length === 3)"), 'le paquet hostile est lu comme du texte'

    # ---- 9. Le paquet d'un pas à pas en cours est supprimé dans « Mes paquets » : « Reprendre » ne casse rien.
    page.click('[data-action=tuto-open]'); page.wait_for_selector('.tucard h1'); assert title(page) == 'Colle ici la réponse de ton IA'
    page.click('.tuacts [data-action=tu-done]'); until(page, "document.querySelector('.tucard h1')?.textContent.includes('Relis')")
    gone = page.evaluate(f"{S}.tuto.deckId"); assert page.evaluate(f"{S}.decks.find(d => d.id === {S}.tuto.deckId).name") == 'Hostile'
    page.click('.tucard [data-action=audit]'); page.wait_for_selector('.ctsec'); page.click('#app > button.link[data-action=tuto-open]'); page.wait_for_selector('.tucard h1')      # le contrôle a été ouvert sur ce paquet
    page.click('[data-action=tuto-quit]'); page.wait_for_selector('.tdeck'); n = page.locator('.tdeck').count()
    ligne(page, 'Hostile').locator('[data-action=del]').click(); page.wait_for_timeout(900); ligne(page, 'Hostile').locator('[data-action=del-yes]').click()
    until(page, f"!{S}.decks.some(d => d.id === {json.dumps(gone)})"); page.wait_for_timeout(200)
    assert page.locator('.tdeck').count() == n - 1 and page.locator('.turesume [data-action=tuto-open]').count() == 1 and 'Hostile : tu en es à' in flat(page.inner_text('.turesume')), flat(page.inner_text('.tcreate'))
    page.click('[data-action=tuto-open]'); page.wait_for_selector('.tucard h1')
    assert title(page) == 'Colle ici la réponse de ton IA' and on_title(page) and page.locator('.tugot').count() == 0, 'le paquet n’existe plus : on revient à l’écran qui le crée'
    now = page.evaluate(f"[{S}.view, {S}.tuto.at, {S}.decks.some(d => d.id === {S}.tuto.deckId)]"); assert now == ['tuto', 'paste', False] and page.locator('.tucard [data-action=audit]').count() == 0, now
    page.evaluate(f"(() => {{ {S}.view = 'audit'; window.__pachynapse.rerender(); }})()"); page.wait_for_timeout(150)
    assert page.locator('.ctsec').count() == 0, 'le contrôle d’un paquet supprimé ne s’affiche pas'
    page.evaluate(f"(() => {{ {S}.view = 'tuto'; window.__pachynapse.rerender(); }})()"); page.wait_for_selector('.tucard h1')
    page.evaluate(PASTE, answer(CARDS)); page.wait_for_selector('.tugot'); assert flat(page.inner_text('.tugot')).startswith('5 fiches reçues sur 5.')      # et le pas à pas repart : un paquet neuf
    page.click('.tuacts [data-action=tu-done]'); until(page, "document.querySelector('.tucard h1')?.textContent.includes('Relis')")
    fresh = page.evaluate(f"(() => {{ const d = {S}.decks.find(x => x.id === {S}.tuto.deckId); return d ? [d.name, d.cards.length, {S}.decks.filter(x => x.name === d.name).length] : null; }})()"); assert fresh == ['Hostile', 5, 1], fresh
    page.reload(); page.wait_for_selector('[data-action=tuto-open]'); assert 'étape 3 sur 4' in flat(page.inner_text('.turesume'))

    print('ERREURS CONSOLE:', errs or 'aucune'); assert not errs
    b.close()
print('parcours du pas à pas « Créer un paquet » réussi')
