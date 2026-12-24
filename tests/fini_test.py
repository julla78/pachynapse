# Parcours « Plus », « Paquets finis », suppression (page de l'étudiant) : python3 tests/fini_test.py <url de index.html> <dossier de captures>
# Joue le vrai fichier js/deck.js. Le serveur doit être lancé depuis la racine du dépôt (le parcours lit paquets/les-animaux-a1.json).
#   1. Première visite : la démonstration est là. Un second paquet arrive par « Ouvrir un paquet reçu ».
#   2. Menu « Plus » : nom accessible, aria-expanded, Échap, toucher ailleurs, flèches, focus rendu au bouton.
#   3. « J'ai fini ce paquet » : message et « Annuler », liste « Paquets finis » repliée, rechargement, lien ?paquet=, « Reprendre ».
#   4. « Recommencer à zéro » depuis le menu : la confirmation existante, avec « Annuler ».
#   5. « Supprimer » en deux temps, depuis la liste des paquets finis puis depuis le menu ; rien ne revient au rechargement.
#   6. Un paquet supprimé puis rouvert par son lien revient comme un paquet neuf.
#   7. L'espace enseignant ne change pas : ni bouton « Plus », ni paquet caché. Sauvegarde : « fini » voyage dans le fichier.
#   8. Écran de 390 px et de 1200 px, thème sombre : rien ne dépasse en largeur.
import sys, os, json
from playwright.sync_api import sync_playwright, Page as _P, Locator as _L
def _plain(f): return lambda self, *a, **k: (lambda r: r.replace(' ', ' ') if isinstance(r, str) else r)(f(self, *a, **k))
for _c in (_P, _L):
    for _n in ('inner_text', 'text_content'): setattr(_c, _n, _plain(getattr(_c, _n)))

url, out = sys.argv[1], sys.argv[2]
teacher = url.split('index.html')[0] + 'enseignant.html'
PACKET = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'paquets', 'les-animaux-a1.json')
ANIMAUX = json.load(open(PACKET, encoding='utf-8'))['id']
S = "window.__pachynapse.state"
errors = []

def fits(page, what):      # rien ne dépasse de l'écran en largeur
    bad = page.evaluate("""() => { const w = document.documentElement.clientWidth, out = [];
      if (document.documentElement.scrollWidth > w) out.push('page ' + document.documentElement.scrollWidth);
      for (const el of document.querySelectorAll('#app *')) { const r = el.getBoundingClientRect(); if (r.width && !el.closest('.vh, svg') && (r.right > w + .5 || r.left < -.5)) out.push(el.tagName + '.' + el.className + ' ' + Math.round(r.left) + '-' + Math.round(r.right)); }
      return out.slice(0, 5); }""")
    assert not bad, f'{what} : dépasse en largeur {bad}'

def wait(page, expr):      # la politique de sécurité de la page interdit wait_for_function : on interroge la page à intervalles courts
    for _ in range(100):
        if page.evaluate(expr): return
        page.wait_for_timeout(50)
    raise AssertionError('attente dépassée : ' + expr)
def prog(page):      # la progression du second paquet, fiche par fiche (le rechargement la reconstruit champ par champ : on compare l'essentiel)
    return page.evaluate(f"JSON.stringify(Object.entries({S}.progress['{ANIMAUX}'] || {{}}).filter(([k]) => !k.startsWith('_')).map(([k, v]) => [k, v.box, v.seen, v.fsrs?.due || 0]).sort())")
def more(page, name): return page.locator(f'.morebtn[aria-label="Plus d’actions pour {name}"]')
def focused(page): return page.evaluate("(() => { const a = document.activeElement; return (a?.className || '') + '|' + (a?.dataset?.action || '') + '|' + (a?.dataset?.id || ''); })()")
def keys(page): return page.evaluate("""() => new Promise(res => { const r = indexedDB.open('elefiches'); r.onsuccess = () => { const q = r.result.transaction('kv').objectStore('kv').getAllKeys(); q.onsuccess = () => res(q.result); }; })""")
def big_enough(page, sel):
    for b in page.locator(sel).all():
        box = b.bounding_box(); assert box['width'] >= 44 and box['height'] >= 44, f'zone à toucher trop petite : {sel} {box}'

def new_page(b, width, height, scheme='light'):
    ctx = b.new_context(viewport={'width': width, 'height': height}, device_scale_factor=1, locale='fr-FR', color_scheme=scheme); ctx.add_init_script(__import__('_outils').AUTO_WORD)
    page = ctx.new_page()
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
    page.on('dialog', lambda d: errors.append('boîte du navigateur : ' + d.message))      # jamais confirm() ni alert()
    return ctx, page

def two_decks(page):
    page.goto(url); page.wait_for_selector('.deck')
    assert page.evaluate(f"{S}.decks.length === 1 && {S}.decks[0].demo === true"), 'première visite : la démonstration est là'
    page.set_input_files('[data-file=packet]', PACKET); wait(page, f"{S}.decks.length === 2 && !!{S}.progress['{ANIMAUX}']")
    wait(page, "document.querySelectorAll('.deck').length === 2")

with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    ctx, page = new_page(b, 390, 844)

    # ---- 1. Première visite, puis un second paquet. Un mot est travaillé, pour que la progression ne soit pas vide.
    two_decks(page)
    assert page.locator('.morebtn').count() == 2 and not page.locator('.moremenu, details.finis, .finmsg, .ask').count()
    assert more(page, 'Au café (A1)').count() == 1 and more(page, 'Les animaux (A1)').count() == 1, 'nom accessible : « Plus d’actions pour <paquet> »'
    assert more(page, 'Au café (A1)').get_attribute('aria-expanded') == 'false'
    big_enough(page, '.morebtn'); fits(page, 'accueil')
    page.click(f'.deck [data-action=start][data-id="{ANIMAUX}"]'); page.wait_for_selector('.intro, .study')
    for _ in range(12):
        if page.evaluate("!!window.__pachynapse.step?.activity"): break
        page.click('[data-action=next]'); page.wait_for_timeout(60)
    page.click('[data-action=quit]'); page.wait_for_selector('.deck')
    before = prog(page)
    assert page.evaluate(f"Object.keys({S}.progress['{ANIMAUX}']).filter(k => !k.startsWith('_')).length") >= 1, 'un mot au moins est découvert'

    # ---- 2. Le menu.
    more(page, 'Au café (A1)').click(); page.wait_for_selector('.moremenu')
    assert [x.replace('\u00a0', ' ').strip() for x in page.locator('.moremenu button').all_inner_texts()] == ['Rejoindre un camarade', 'Renommer ce paquet', 'J’ai fini ce paquet', 'Recommencer à zéro', 'Supprimer ce paquet']
    assert more(page, 'Au café (A1)').get_attribute('aria-expanded') == 'true' and more(page, 'Les animaux (A1)').get_attribute('aria-expanded') == 'false'
    assert focused(page).startswith('moreitem|join-mate|'), 'à l’ouverture, le focus va sur le premier choix'
    big_enough(page, '.moremenu button'); fits(page, 'menu ouvert')
    page.screenshot(path=f'{out}/390-menu-ouvert.png', full_page=True)
    page.keyboard.press('ArrowDown'); assert focused(page).startswith('moreitem|name-ask|')
    page.keyboard.press('ArrowDown'); assert focused(page).startswith('moreitem|fin|')
    page.keyboard.press('ArrowUp'); page.keyboard.press('ArrowUp'); page.keyboard.press('ArrowUp'); assert focused(page).startswith('moreitem danger|drop|'), 'les flèches tournent dans le menu'
    page.keyboard.press('Escape')
    assert not page.locator('.moremenu').count() and more(page, 'Au café (A1)').get_attribute('aria-expanded') == 'false', 'Échap ferme le menu'
    assert focused(page).startswith('morebtn|more|'), 'Échap rend le focus au bouton'
    page.keyboard.press('Enter'); page.wait_for_selector('.moremenu')      # au clavier : Entrée sur le bouton
    page.mouse.click(8, 8); assert not page.locator('.moremenu').count(), 'un toucher ailleurs ferme le menu'
    more(page, 'Au café (A1)').click(); more(page, 'Les animaux (A1)').click()
    assert page.locator('.moremenu').count() == 1 and more(page, 'Les animaux (A1)').get_attribute('aria-expanded') == 'true', 'un seul menu ouvert à la fois'
    more(page, 'Les animaux (A1)').click(); assert not page.locator('.moremenu').count(), 'le bouton referme son menu'

    # ---- 3. « J'ai fini ce paquet ».
    more(page, 'Les animaux (A1)').click(); page.click('.moremenu [data-action=fin]'); page.wait_for_selector('.finmsg')
    assert page.locator('.deck').count() == 1 and not more(page, 'Les animaux (A1)').count(), 'le paquet fini quitte la liste'
    assert page.inner_text('.finmsg').replace('\n', ' ').strip() == 'Bravo ! « Les animaux (A1) » est rangé dans « Paquets finis ». Annuler'
    assert focused(page).startswith('link|fin-undo|'), 'le focus va sur « Annuler »'
    assert page.inner_text('details.finis > summary').strip() == 'Paquets finis (1)' and not page.evaluate("document.querySelector('details.finis').open"), 'liste repliée par défaut'
    assert page.evaluate(f"{S}.decks.length") == 2 and prog(page) == before, 'rien n’est effacé'
    big_enough(page, '.finmsg button'); fits(page, 'message fini')
    page.screenshot(path=f'{out}/390-fini-message.png', full_page=True)
    page.click('.finmsg [data-action=fin-undo]')
    assert page.locator('.deck').count() == 2 and not page.locator('details.finis, .finmsg').count(), '« Annuler » remet le paquet'
    assert focused(page) == f'morebtn|more|{ANIMAUX}'
    more(page, 'Les animaux (A1)').click(); page.click('.moremenu [data-action=fin]'); page.wait_for_selector('.finmsg'); page.wait_for_timeout(300)
    page.reload(); page.wait_for_selector('.deck')
    assert page.locator('.deck').count() == 1 and page.inner_text('details.finis > summary').strip() == 'Paquets finis (1)' and not page.locator('.finmsg').count(), 'toujours fini après rechargement'
    assert prog(page) == before, 'la progression est gardée au rechargement'
    assert not page.locator(f'[data-action=start][data-id="{ANIMAUX}"], [data-action=race][data-id="{ANIMAUX}"], [data-action=herd][data-id="{ANIMAUX}"]').count(), 'un paquet fini ne propose plus de séance'
    page.click('details[data-k=set] > summary'); assert 'Les animaux' not in page.inner_text('details[data-k=set]'), 'ni dans les réglages'
    page.click('details[data-k=set] > summary')
    # Un bouton resté à l'écran (ou forgé) ne lance rien.
    for act in ('start', 'start-force', 'race', 'herd', 'challenge', 'second'):
        page.evaluate(f"(() => {{ const x = document.createElement('button'); x.dataset.action = '{act}'; x.dataset.id = '{ANIMAUX}'; x.className = 'vh forge'; document.getElementById('app').append(x); x.click(); }})()")
        assert page.evaluate(f"({S}.view || 'home') === 'home' && !{S}.session && !{S}.race && !{S}.defi"), f'paquet fini : « {act} » ne lance rien'
    page.click('details.finis > summary'); page.wait_for_selector('.finlist li')
    assert 'Un paquet fini ne te propose plus de séances. Tu peux le reprendre quand tu veux : rien n’est effacé.' in page.inner_text('details.finis')
    assert page.inner_text('.finlist li h3').strip() == 'Les animaux (A1)' and page.inner_text('.finlist li .meta').strip() == 'English · A1 · 20 mots'
    assert [x.replace('\u00a0', ' ').strip() for x in page.locator('.finlist li button').all_inner_texts()] == ['Reprendre', 'Supprimer']
    assert page.locator('.finlist [data-action=resume]').get_attribute('aria-label').replace('\u00a0', ' ') == 'Reprendre « Les animaux (A1) »'
    big_enough(page, '.finlist button'); big_enough(page, 'details.finis > summary'); fits(page, 'liste des paquets finis')
    page.screenshot(path=f'{out}/390-paquets-finis.png', full_page=True)
    page.click('.finlist [data-action=resume]')
    assert page.locator('.deck').count() == 2 and not page.locator('details.finis').count() and focused(page) == f'morebtn|more|{ANIMAUX}', '« Reprendre » remet le paquet dans l’accueil'
    assert prog(page) == before, 'avec sa progression'
    page.wait_for_timeout(200); page.reload(); page.wait_for_selector('.deck'); assert page.locator('.deck').count() == 2 and not page.locator('details.finis').count()

    # ---- 4. « Recommencer à zéro » depuis le menu : la confirmation existante, et « Annuler ».
    more(page, 'Les animaux (A1)').click(); page.click('.moremenu [data-action=reset-ask]'); page.wait_for_selector('.ask.soft')
    assert [x.replace('\u00a0', ' ').strip() for x in page.locator('.ask button').all_inner_texts()] == ['Effacer ma progression ?', 'Annuler']
    fits(page, 'confirmation de remise à zéro'); big_enough(page, '.ask button')
    page.click('.ask [data-action=ask-no]'); assert not page.locator('.ask').count() and focused(page) == f'morebtn|more|{ANIMAUX}'
    assert prog(page) == before
    more(page, 'Les animaux (A1)').click(); page.click('.moremenu [data-action=reset-ask]'); page.keyboard.press('Escape'); assert not page.locator('.ask').count(), 'Échap annule'
    more(page, 'Les animaux (A1)').click(); page.click('.moremenu [data-action=reset-ask]'); page.wait_for_timeout(900); page.click('.ask [data-action=reset-yes]')
    assert prog(page) == '[]' and not page.locator('.ask').count(), 'remise à zéro faite'

    # ---- 5. Supprimer, en deux temps. D'abord depuis la liste des paquets finis.
    more(page, 'Les animaux (A1)').click(); page.click('.moremenu [data-action=fin]'); page.click('details.finis > summary')
    page.click('.finlist [data-action=drop]'); page.wait_for_selector('.finlist .ask')
    assert page.inner_text('.ask p').strip() == 'Supprimer ce paquet ? Le paquet et ta progression seront effacés de cet appareil.'
    assert [x.replace('\u00a0', ' ').strip() for x in page.locator('.ask button').all_inner_texts()] == ['Supprimer définitivement', 'Annuler']
    big_enough(page, '.ask button'); fits(page, 'confirmation de suppression')
    page.screenshot(path=f'{out}/390-suppression.png', full_page=True)
    page.click('.ask [data-action=drop-yes]'); assert page.evaluate(f"{S}.decks.length") == 2, 'un double toucher ne supprime pas'
    page.click('.ask [data-action=ask-no]'); assert not page.locator('.ask').count() and page.evaluate(f"{S}.decks.length") == 2 and focused(page).startswith('link|drop|'), '« Annuler » ne supprime rien'
    page.click('.finlist [data-action=drop]'); page.wait_for_timeout(900); page.click('.ask [data-action=drop-yes]'); page.wait_for_timeout(300)
    assert page.evaluate(f"{S}.decks.length === 1 && !{S}.done.length && !('{ANIMAUX}' in {S}.progress)") and not page.locator('details.finis, .ask').count()
    assert page.inner_text('.banner.good').strip() == 'Paquet supprimé.'
    assert not [k for k in keys(page) if ANIMAUX in k], 'la progression du paquet a quitté l’appareil'
    page.reload(); page.wait_for_selector('.deck'); assert page.evaluate(f"{S}.decks.length === 1 && {S}.decks[0].demo === true"), 'toujours supprimé après rechargement'
    # Puis la démonstration, depuis le menu de sa carte.
    more(page, 'Au café (A1)').click(); page.click('.moremenu [data-action=drop]'); page.wait_for_selector('.deck .ask')
    assert focused(page).startswith('ask|'), 'le focus va sur la question'
    fits(page, 'confirmation dans la carte'); page.screenshot(path=f'{out}/390-suppression-carte.png', full_page=True)
    page.keyboard.press('Escape'); assert not page.locator('.ask').count() and focused(page).startswith('morebtn|more|'), 'Échap annule la suppression'
    more(page, 'Au café (A1)').click(); page.click('.moremenu [data-action=drop]'); page.wait_for_timeout(900); page.click('.ask [data-action=drop-yes]'); page.wait_for_timeout(300)
    assert page.evaluate(f"{S}.decks.length") == 0 and not page.locator('.deck').count()
    assert page.inner_text('.nodeck').strip() == 'Aucun paquet en cours. Ouvre un paquet reçu.'
    fits(page, 'accueil sans paquet'); page.screenshot(path=f'{out}/390-aucun-paquet.png', full_page=True)
    page.reload(); page.wait_for_selector('.nodeck')
    assert page.evaluate(f"{S}.decks.length") == 0, 'la démonstration supprimée ne revient pas au rechargement'
    assert not [k for k in keys(page) if k.startswith('progress:') or k.startswith('essai:')], 'plus aucune progression sur l’appareil'

    # ---- 6. Un paquet supprimé, rouvert par son lien : il revient comme un paquet neuf.
    page.goto(url + '?paquet=les-animaux-a1'); page.wait_for_selector('.deck')
    assert page.evaluate(f"{S}.decks.length === 1 && {S}.decks[0].id === '{ANIMAUX}' && !{S}.done.length ") and prog(page) == '[]'
    assert 'Les animaux (A1)' in page.inner_text('.banner.good') and page.locator(f'.deck [data-action=start][data-id="{ANIMAUX}"]').count() == 1

    # ---- 7. Sauvegarde : « fini » voyage dans le fichier. Espace enseignant : rien ne change.
    more(page, 'Les animaux (A1)').click(); page.click('.moremenu [data-action=fin]'); page.wait_for_timeout(200)
    # Le lien d'un paquet fini ne le relance pas : il reste fini, et l'accueil dit où le reprendre.
    page.goto(url + '?paquet=les-animaux-a1'); page.wait_for_selector('details.finis')
    assert not page.locator('.deck').count() and page.evaluate(f"{S}.done.includes('{ANIMAUX}')"), 'lien d’un paquet fini : il reste fini'
    assert 'Paquet déjà fini : « Les animaux (A1) »' in page.inner_text('.banner.good') and page.evaluate("document.querySelector('details.finis').open")
    fits(page, 'lien d’un paquet fini'); page.screenshot(path=f'{out}/390-lien-paquet-fini.png', full_page=True)
    page.goto(url); page.wait_for_selector('details.finis')
    page.click('details[data-k=bk] > summary')
    with page.expect_download() as dl: page.click('[data-action=backup]')
    saved = out + '/_sauvegarde.json'; dl.value.save_as(saved); bk = json.load(open(saved, encoding='utf-8'))
    assert bk['settings']['done'] == [ANIMAUX] and sorted(k for k in bk if k not in ('elefiches', 'pachynapse')) == ['date', 'decks', 'progress', 'settings', 'version'], 'la sauvegarde garde sa forme'
    tp = ctx.new_page(); tp.on('pageerror', lambda e: errors.append(str(e))); tp.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
    tp.goto(teacher + '#accueil'); tp.wait_for_selector('.deck')
    assert tp.locator('.deck').count() == 1 and not tp.locator('.morebtn, details.finis').count(), 'espace enseignant : tous les paquets, sans bouton « Plus »'
    tp.close(); ctx.close()
    # Un autre appareil reçoit la sauvegarde : le paquet arrive fini.
    ctx, page = new_page(b, 390, 844)
    page.goto(url); page.wait_for_selector('.deck'); page.click('details[data-k=bk] > summary')
    page.set_input_files('[data-file=backup]', saved); page.wait_for_selector('[data-action=backup-yes]')
    page.click('[data-action=backup-yes]'); wait(page, f"{S}.decks.some(d => d.id === '{ANIMAUX}')")
    assert page.evaluate(f"{S}.done.includes('{ANIMAUX}')") and page.inner_text('details.finis > summary').strip() == 'Paquets finis (1)', 'paquet fini dans la sauvegarde : il arrive fini'
    ctx.close()

    # ---- 8. Thème sombre (390 px), puis écran de 1200 px.
    ctx, page = new_page(b, 390, 844, 'dark'); two_decks(page)
    more(page, 'Au café (A1)').click(); page.wait_for_selector('.moremenu'); fits(page, 'sombre, menu'); page.screenshot(path=f'{out}/390-sombre-menu-ouvert.png', full_page=True)
    page.click('.moremenu [data-action=fin]'); page.click('details.finis > summary'); page.click('.finlist [data-action=drop]'); page.wait_for_selector('.ask')
    fits(page, 'sombre, suppression'); page.screenshot(path=f'{out}/390-sombre-finis-suppression.png', full_page=True)
    ctx.close()
    ctx, page = new_page(b, 1200, 900); two_decks(page)
    more(page, 'Au café (A1)').click(); page.wait_for_selector('.moremenu'); fits(page, '1200, menu'); page.screenshot(path=f'{out}/1200-menu-ouvert.png', full_page=True)
    page.click('.moremenu [data-action=fin]'); page.wait_for_selector('.finmsg'); fits(page, '1200, message'); page.screenshot(path=f'{out}/1200-fini-message.png', full_page=True)
    page.click('details.finis > summary'); fits(page, '1200, liste'); page.screenshot(path=f'{out}/1200-paquets-finis.png', full_page=True)
    page.click('.finlist [data-action=drop]'); page.wait_for_selector('.ask'); fits(page, '1200, suppression'); page.screenshot(path=f'{out}/1200-suppression.png', full_page=True)
    ctx.close(); b.close()

for f in ('_sauvegarde.json',):
    try: os.remove(os.path.join(out, f))
    except OSError: pass
assert not errors, errors
print('fini_test : tout est bon')
