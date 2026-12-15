# Parcours enseignant du lot « Scènes » (décision du 15 décembre 2026) :
#   python3 tests/sct_test.py <url de enseignant.html> <dossier de captures>
#   1. Un paquet collé depuis une IA garde ses scènes ; du code glissé dans une scène reste du texte (jamais exécuté).
#   2. La page « Modifier le paquet » montre les scènes, leurs mots, et ce qui ne désigne aucune fiche.
#   3. Corriger une marque et enregistrer : la scène est relue, le constat disparaît du contrôle du paquet.
#   4. Le fichier donné aux étudiants contient les scènes.
import sys, json, re
from playwright.sync_api import sync_playwright

url, out = sys.argv[1], sys.argv[2]
S = 'window.__pachynapse.state'
BAD = '<img src=x onerror="window.__pwn=1">'
words = [('a kettle', 'A machine that boils water.'), ('to boil', 'To heat water until it bubbles.'), ('a mug', 'A large cup with a handle.'),
         ('a spoon', 'A small tool to stir or eat soup.'), ('to pour', 'To make a liquid flow from a container.'), ('a teabag', 'A small bag with dry leaves inside.'),
         ('a sink', 'The place in a kitchen where you wash dishes.'), ('a fridge', 'A cold cupboard for food.'), ('to stir', 'To move a spoon round in a drink.')]
PACK = json.dumps({'pachynapse': 1, 'name': 'Cuisine (A2)', 'lang': 'en', 'level': 'A2', 'cards': [
    {'word': w, 'definition': d, 'pos': 'verbe' if w.startswith('to ') else 'nom', 'examples': [f'I use the [{w.split()[-1]}] every day.']} for w, d in words],
    'scenes': ['Sam [boils|to boil] water in [a kettle]. He takes [a mug] and [a teabag]. ' + BAD + ' [<img src=x onerror="window.__pwn=2">]',
               'Mia [pours|to pour] milk and [stirs|to stur] it with [a spoon]. The milk goes back in [the fridge|a fridge].']})

with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(viewport={'width': 1200, 'height': 900}, locale='fr-FR', accept_downloads=True); ctx.add_init_script(__import__('_outils').AUTO_WORD); page = ctx.new_page()
    errs = []; page.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None); page.on('pageerror', lambda e: errs.append(str(e)))
    page.goto(url); page.wait_for_selector('form[data-submit=import]', state='attached')
    page.click('details.tfold.import > summary'); page.wait_for_selector('form[data-submit=import]')
    page.evaluate("document.querySelectorAll('form[data-submit=import] details').forEach(d => { d.open = true; })")
    page.fill('form[data-submit=import] textarea[name=text]', PACK); page.click('form[data-submit=import] button.primary')
    for _ in range(300):
        if page.evaluate(f"!!({S}.notice && !document.querySelector('form[data-submit=import]'))"): break
        page.wait_for_timeout(100)
    d = f"{S}.decks.find(x => x.name.startsWith('Cuisine'))"
    # 1. Scènes gardées, code inerte.
    assert page.evaluate(f"{d}.scenes.length") == 2 and page.evaluate(f"{d}.sceneList[1].lost") == ['to stur'] and len(page.evaluate(f"{d}.sceneList[0].lost")) == 1
    # 2. Page « Modifier le paquet ».
    page.click('[data-action=teacher]'); page.wait_for_selector('.tdeck')
    page.locator('.tdeck', has_text='Cuisine').locator('[data-action=edit]').click(); page.wait_for_selector('.scenes-edit')
    assert page.locator('.scenes-edit textarea[name=scene]').count() == 3, 'deux scènes et un champ vide pour en ajouter une'
    hint = page.inner_text('.scenes-edit')
    assert 'Introuvable dans le paquet' in hint and 'to stur' in hint and 'mot(s) du paquet ne sont dans aucune scène' in hint.replace(' ', ' '), hint
    assert page.evaluate('window.__pwn') is None
    page.locator('.scenes-edit').screenshot(path=f'{out}/sct-1-editeur.png')
    # 3. Correction de la marque, ajout d'une scène, enregistrement ; le constat disparaît du contrôle.
    page.locator('.scenes-edit textarea[name=scene]').nth(0).fill('Sam [boils|to boil] water in [a kettle]. He takes [a mug] and [a teabag].')
    page.locator('.scenes-edit textarea[name=scene]').nth(1).fill('Mia [pours|to pour] milk and [stirs|to stir] it with [a spoon]. The milk goes back in [the fridge|a fridge].')
    page.locator('.scenes-edit textarea[name=scene]').nth(2).fill('Then Sam washes his mug in [the sink|a sink].')
    page.click('.scenes-edit button.primary'); page.wait_for_timeout(200)
    assert page.evaluate(f"{d}.sceneList.length") == 3 and page.evaluate(f"{d}.sceneList.flatMap(s => s.lost)") == []
    assert page.evaluate(f"new Set({d}.sceneList.flatMap(s => s.ids)).size") == 9, 'tous les mots sont dans une scène'
    page.reload(); page.wait_for_selector('.deck, .tdeck, .tfold', state='attached')
    assert page.evaluate(f"{d}.scenes.length") == 3, 'gardé après rechargement'
    page.evaluate(f"(() => {{ const x = {d}; x.scenes = [...x.scenes, '[a nothing|zzz] here']; }})()")
    page.click('[data-action=teacher]') if page.locator('[data-action=teacher]').count() else None
    page.wait_for_selector('.tdeck')
    # vider une scène la retire
    page.locator('.tdeck', has_text='Cuisine').locator('[data-action=edit]').click(); page.wait_for_selector('.scenes-edit')
    page.locator('.scenes-edit textarea[name=scene]').nth(3).fill(''); page.click('.scenes-edit button.primary'); page.wait_for_timeout(200)
    assert page.evaluate(f"{d}.scenes.length") == 3
    # contrôle du paquet : aucun constat de scène
    page.click('[data-action=teacher]'); page.wait_for_selector('.tdeck')
    page.locator('.tdeck', has_text='Cuisine').locator('[data-action=audit]').click(); page.wait_for_selector('.ctsec')
    assert not page.locator('.ctblock:has(h3[data-fh=auSceneLost])').count() and not page.locator('.ctblock:has(h3[data-fh=auNoScene])').count()
    # 4. Fichier des étudiants.
    js = page.evaluate(f"(async () => (await import('./js/deck.js')).deckToJSON({d}))()")
    assert len(json.loads(js)['scenes']) == 3
    assert not errs, errs
    b.close()
print('ERREURS CONSOLE: aucune')
print('parcours enseignant « Scènes » réussi')
