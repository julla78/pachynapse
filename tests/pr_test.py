# Parcours du lot « Pronoms » (décembre 2026) :
#   python3 tests/pr_test.py <url de index.html> <dossier de captures>
#   1. Un paquet reçu par l'enseignant propose la case « le pronom reste après le verbe » pour « Penser à quelqu'un » et, à
#      tort, pour « Téléphoner à quelqu'un » : le contrôle du paquet demande de confirmer la première et de décocher la seconde.
#   2. Tant que l'enseignant n'a pas confirmé, « penser à lui » reste refusé ; « se souvenir de lui » est accepté sans case.
#   3. La fiche : la case est visible pour un verbe en « à », cochée (proposée), et disparaît pour un nom. Enregistrer confirme.
#   4. Après confirmation : « penser à lui » est accepté ; « téléphoner à lui » ne l'est jamais, case cochée ou non.
import sys, re, os, json, tempfile, shutil, atexit
from playwright.sync_api import sync_playwright

url, out = sys.argv[1], sys.argv[2]
teacher = url.replace('index.html', 'enseignant.html') + '#accueil'
S = 'window.__pachynapse.state'
TMP = tempfile.mkdtemp(); atexit.register(shutil.rmtree, TMP, True)
def until(page, expr, ms=8000):      # attente par relectures : la politique de sécurité du site interdit l'évaluation de texte dans la page
    for _ in range(ms // 100):
        if page.evaluate(expr): return
        page.wait_for_timeout(100)
    raise AssertionError('attente dépassée : ' + expr)
flat = lambda x: re.sub(r'\s+', ' ', re.sub(r'[  ]', ' ', (x or '').replace('’', "'"))).strip()
noun = lambda w, d, e: {"word": w, "definition": d, "pos": "nom", "gender": 'f' if w.startswith('Une') else 'm', "examples": [e, e.replace('.', ' aussi.')]}
PACK = {"pachynapse": 1, "name": "Pronoms (B1)", "lang": "fr", "level": "B1", "cards": [
  {"word": "Penser à quelqu'un", "definition": "Avoir quelqu'un à l'esprit.", "pos": "verbe prépositionnel", "tonic": True, "examples": ["Je [pense à] mon frère tous les jours.", "Tu [penses à] ta sœur ?"]},
  {"word": "Téléphoner à quelqu'un", "definition": "Appeler quelqu'un avec un téléphone.", "pos": "verbe prépositionnel", "tonic": True, "examples": ["Je [téléphone à] ma mère le dimanche.", "Il [téléphone à] son ami."]},
  {"word": "Se souvenir de quelqu'un", "definition": "Garder quelqu'un en mémoire.", "pos": "verbe prépositionnel", "examples": ["Je [me souviens de] ce professeur.", "Tu [te souviens de] Léa ?"]},
  noun('Un loyer', 'Argent payé chaque mois pour un logement.', 'Je paie [un loyer] de six cents euros.'),
  noun('Une clé', 'Petit objet qui ouvre une porte.', "J'ai perdu [une clé] dans le métro."),
  noun('Un colis', 'Paquet envoyé par la poste.', "Le facteur apporte [un colis] ce matin.")]}
JUDGE = """async ([name, word, typed]) => {
  const m = await import('./js/session.js'), k = await import('./js/match.js'), S = window.__pachynapse.state;
  const d = S.decks.find(x => x.name === name), c = d.cards.find(x => x.word === word), a = m.buildActivity(d, c, 3, () => 0.3, { force: 'type' });
  return [a.type, k.check(typed, a.accepted || [], 5, { lang: 'fr' }).ok === true, c.tonic === undefined ? null : c.tonic]; }"""

with sync_playwright() as p:
    b = p.chromium.launch(); all_errs = []
    c = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, locale='fr-FR', reduced_motion='reduce'); page = c.new_page()
    page.on('console', lambda m: all_errs.append(m.text) if m.type == 'error' else None); page.on('pageerror', lambda e: all_errs.append(str(e)))
    judge = lambda word, typed: page.evaluate(JUDGE, ['Pronoms (B1)', word, typed])
    def home():
        page.goto('about:blank'); page.goto(teacher); page.wait_for_selector('.deck'); page.click('[data-action=teacher]'); page.wait_for_selector('.decklist')
        page.evaluate("document.querySelectorAll('details.audit').forEach(d => { d.open = true; })"); page.wait_for_timeout(150)
    tips = lambda: [flat(x) for x in page.locator('details.audit .aulist li').all_inner_texts()]

    # ---- 1. Import par l'espace enseignant : la case est proposée, pas confirmée.
    path = os.path.join(TMP, 'pronoms.json'); open(path, 'w', encoding='utf-8').write(json.dumps(PACK))
    page.goto(teacher); page.wait_for_selector('.deck'); page.click('[data-action=teacher]'); page.wait_for_selector('form[data-submit=import]', state='attached'); page.evaluate("document.querySelectorAll('details.tfold').forEach(d => { d.open = true; })")
    page.evaluate("document.querySelectorAll('details.tfold, form[data-submit=import] details').forEach(d => { d.open = true; })")
    page.fill('form[data-submit=import] input[name=name]', PACK['name']); page.set_input_files('input[name=files]', path)
    page.select_option('form[data-submit=import] select[name=lang]', 'fr'); page.select_option('form[data-submit=import] select[name=level]', 'B1')
    page.click('form[data-submit=import] button.primary'); until(page, f"{S}.decks.some(d => d.name === 'Pronoms (B1)')")
    home(); T = tips()
    ask = [x for x in T if 'le pronom reste après le verbe' in x and 'à confirmer' in x]; no = [x for x in T if 'cochée à tort' in x]
    assert len(ask) == 1 and "Penser à quelqu'un" in ask[0] and 'Téléphoner' not in ask[0], T
    assert len(no) == 1 and "Téléphoner à quelqu'un" in no[0] and 'lui téléphoner' in no[0] and 'Penser' not in no[0], T
    li = page.locator('details.audit .aulist li', has_text='à confirmer').filter(has_text='pronom'); li.scroll_into_view_if_needed(); page.screenshot(path=f'{out}/pr-1-controle-du-paquet.png')

    # ---- 2. Sans confirmation : rien ne change après « à » ; après « de », le pronom est juste sans case.
    assert judge("Penser à quelqu'un", 'penser à lui') == ['type', False, 'ask']
    assert judge("Se souvenir de quelqu'un", 'se souvenir de lui')[:2] == ['type', True] and judge("Se souvenir de quelqu'un", "se souvenir d'elle")[1] is True
    assert judge("Téléphoner à quelqu'un", 'téléphoner à lui')[1] is False

    # ---- 3. La fiche : case visible et cochée pour « Penser à quelqu'un », cachée pour un nom ; enregistrer confirme.
    li.locator('.chipbtn', has_text='Penser').click(); page.wait_for_selector('form[data-submit=card]')
    box = page.locator('form[data-submit=card] [data-tonic]'); assert box.is_visible() and page.is_checked('form[data-submit=card] input[name=tonic]')
    txt = flat(box.inner_text()); assert 'Avec « à », le pronom reste après le verbe' in txt and 'penser à lui' in txt and 'lui téléphoner' in txt and 'Enregistrer la fiche confirme' in txt, txt
    box.scroll_into_view_if_needed(); page.wait_for_timeout(150); page.screenshot(path=f'{out}/pr-2-case-de-la-fiche.png')
    vals = page.evaluate("[...document.querySelector('form[data-submit=card] select[name=pos]').options].map(o => o.value)")
    page.select_option('form[data-submit=card] select[name=pos]', 'nom'); assert not box.is_visible(), 'un nom : pas de case'
    page.select_option('form[data-submit=card] select[name=pos]', 'verbe prépositionnel'); assert box.is_visible(), vals
    page.fill('form[data-submit=card] input[name=word]', "Penser de quelqu'un"); page.dispatch_event('form[data-submit=card] input[name=word]', 'change'); assert not box.is_visible(), 'sans « à » : pas de case'
    page.fill('form[data-submit=card] input[name=word]', "Penser à quelqu'un"); page.dispatch_event('form[data-submit=card] input[name=word]', 'change'); assert box.is_visible()
    if not page.is_checked('form[data-submit=card] input[name=tonic]'): page.check('form[data-submit=card] input[name=tonic]')
    page.click('form[data-submit=card] button.primary'); until(page, f"{S}.decks.find(d => d.name === 'Pronoms (B1)').cards.find(c => c.word.startsWith('Penser')).tonic === true")

    # ---- 4. Après confirmation.
    assert judge("Penser à quelqu'un", 'penser à lui') == ['type', True, True] and judge("Penser à quelqu'un", 'penser à elles')[1] is True and judge("Penser à quelqu'un", 'lui penser')[1] is False
    assert judge("Téléphoner à quelqu'un", 'téléphoner à lui')[1] is False
    home(); T = tips(); assert not any('à confirmer' in x and 'pronom' in x for x in T) and sum('cochée à tort' in x for x in T) == 1, T
    # La case cochée à tort : même enregistrée (confirmée), elle ne fait rien accepter, et le contrôle continue de le dire.
    page.locator('details.audit .aulist li', has_text='cochée à tort').locator('.chipbtn', has_text='Téléphoner').click(); page.wait_for_selector('form[data-submit=card]')
    page.click('form[data-submit=card] button.primary'); until(page, f"{S}.decks.find(d => d.name === 'Pronoms (B1)').cards.find(c => c.word.startsWith('Téléphoner')).tonic === true")
    assert judge("Téléphoner à quelqu'un", 'téléphoner à lui')[1] is False
    home(); T = tips(); assert sum('cochée à tort' in x for x in T) == 1, T
    page.locator('details.audit .aulist li', has_text='cochée à tort').scroll_into_view_if_needed(); page.screenshot(path=f'{out}/pr-3-case-cochee-a-tort.png')
    c.close(); b.close()

errs = [e for e in all_errs if 'favicon' not in e]
print('ERREURS CONSOLE:', errs or 'aucune'); assert not errs
print('parcours du lot « Pronoms » réussi')
