# Page « Tester les défis » (16 décembre 2026) : python3 tests/lab_test.py <url de enseignant.html> <dossier de captures>
#   enseignant.html#defis ouvre directement la page ; chaque jeu, à chaque niveau, se lance tout de suite et se quitte ;
#   les variantes suivent le niveau choisi ; rien n'est enregistré.
import sys, json
from playwright.sync_api import sync_playwright
url, out = sys.argv[1].split('#')[0], sys.argv[2]
S = 'window.__pachynapse.state'
FIRST = {'stolen': '.defi input[name=answer]', 'cross': '.cwg', 'pass': '.grid3', 'phrase': 'textarea[name=mine]', 'taboo': '[data-action=du-rules]', 'mime': '[data-action=du-rules]', 'who': '[data-action=tw-begin]', 'slip': '[data-action=tw-begin]'}
with sync_playwright() as p:
    b = p.chromium.launch(); c = b.new_context(viewport={'width': 390, 'height': 844}, locale='fr-FR', device_scale_factor=2); page = c.new_page(); errs = []
    page.on('pageerror', lambda e: errs.append(str(e)))
    page.goto(url + '#defis'); page.wait_for_selector('[data-action=lab-go]')
    before = page.evaluate(f"JSON.stringify({S}.progress)")
    assert page.locator('h1').inner_text().strip() == 'Tester les défis'
    seen = {}
    for lv in ['A1', 'A2', 'B1', 'B2', 'C1']:
        page.click(f'[data-action=lab-level][data-v={lv}]'); page.wait_for_timeout(100)
        page.screenshot(path=f'{out}/lab-{lv}.png', full_page=True)
        on = page.evaluate("[...document.querySelectorAll('[data-action=lab-go]:not([disabled])')].map(b => b.dataset.v)")
        seen[lv] = on
        for g in on:
            page.click(f'[data-action=lab-go][data-v="{g}"]')
            page.wait_for_selector('.defi [data-action=defi-mode]' if g == '' else FIRST[g])
            assert page.evaluate(f"{S}.defi.preview && {S}.defi.level === '{lv}'")
            if g == 'taboo': page.click('[data-action=du-rules]'); assert page.locator('.taboo span').count() <= (6 if lv != 'A1' and lv != 'A2' else 4)
            if g == 'slip' and lv in ('B1', 'B2', 'C1'):
                page.click('[data-action=tw-begin]'); page.click('[data-action=du-rules]'); page.click('[data-action=who-peek]'); page.click('[data-action=sl-seen]')
                assert 'pour' in page.inner_text('.defi .bub') and 'contre' in page.inner_text('.defi .bub'), 'débat à partir du B1'
            page.click('[data-action=defi-quit]'); page.wait_for_selector('[data-action=lab-go]')
    print('JEUX PAR NIVEAU:', json.dumps(seen))
    # tous les jeux s'essaient, à tous les niveaux (décision du 16 décembre 2026) ; la règle de niveau des étudiants est rappelée
    assert all(set(['', 'cross', 'pass', 'phrase', 'stolen', 'taboo', 'mime', 'who', 'slip']) <= set(v) for v in seen.values()), seen
    assert 'A1 seulement' in page.inner_text('[data-action=lab-go][data-v=who]') and 'partir du A2' in page.inner_text('[data-action=lab-go][data-v=slip]')
    assert page.evaluate(f"JSON.stringify({S}.progress)") == before, 'rien n’est enregistré'
    # le bouton de l'espace enseignant mène à la page
    page.goto(url); page.wait_for_selector('[data-action=defis]'); page.click('[data-action=defis]'); page.wait_for_selector('[data-action=lab-go]')
    assert not errs, errs; b.close()
print('page « Tester les défis » : ok')
