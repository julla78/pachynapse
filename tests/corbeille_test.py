# Parcours « Fiches supprimées » : une fiche supprimée par erreur se récupère, même après avoir fermé la page.
#   python3 tests/corbeille_test.py <url de index.html> <dossier de captures>
import sys, re
from playwright.sync_api import sync_playwright

url, out = sys.argv[1], sys.argv[2]
teacher = url.replace('index.html', 'enseignant.html') + '#accueil'
S = 'window.__pachynapse.state'
flat = lambda x: re.sub(r'\s+', ' ', re.sub(r'[  ]', ' ', (x or '').replace('’', "'"))).strip()

with sync_playwright() as p:
    b = p.chromium.launch(); c = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, locale='fr-FR'); c.add_init_script(__import__('_outils').AUTO_WORD); page = c.new_page()
    errs = []; page.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None); page.on('pageerror', lambda e: errs.append(str(e)))
    def editor():
        page.goto('about:blank'); page.goto(teacher); page.wait_for_selector('.deck'); page.click('[data-action=teacher]')
        page.wait_for_selector('.decklist [data-action=edit]'); page.locator('.decklist [data-action=edit]').first.click(); page.wait_for_selector('.cardlist')
    words = lambda: page.evaluate(f"{S}.decks[0].cards.map(c => c.word)")
    editor(); before = words(); assert len(before) == 15 and page.locator('details.trash').count() == 0
    # Supprimer la deuxième fiche.
    page.locator('.cardrow[data-action=card]').nth(1).click(); page.wait_for_selector('[data-action=del-card]'); page.click('[data-action=del-card]'); page.wait_for_selector('.cardlist')
    assert flat(page.inner_text('.toast')) == "Fiche supprimée. Tu peux la remettre : « Fiches supprimées », en bas de la liste.", page.inner_text('.toast')
    assert words() == before[:1] + before[2:]
    trash = page.locator('details.trash'); assert flat(trash.locator('summary').inner_text()) == 'Fiches supprimées (1)' and not trash.evaluate('e => e.open')
    # La fiche supprimée survit à la fermeture de la page, et n'est plus dans le paquet.
    editor(); assert words() == before[:1] + before[2:]
    trash = page.locator('details.trash'); trash.locator('summary').click()
    assert flat(trash.locator('li span').first.inner_text()) == before[1]
    assert flat(trash.locator('.sethint').inner_text()) == 'Elles ne partent pas dans le paquet des étudiants. Les 30 dernières sont gardées.'
    trash.scroll_into_view_if_needed(); page.screenshot(path=f'{out}/corbeille-1-fiches-supprimees.png')
    wide = page.evaluate("document.documentElement.scrollWidth"); assert wide <= 390, wide
    # Remettre : la fiche revient à sa place.
    trash.locator('[data-action=undel-card]').first.click(); page.wait_for_timeout(150)
    assert words() == before, 'la fiche est revenue à sa place'
    assert flat(page.inner_text('.toast')) == 'Fiche remise dans le paquet.' and page.locator('details.trash').count() == 0
    editor(); assert words() == before and page.locator('details.trash').count() == 0
    assert not errs, errs
    b.close()
print('corbeille_test : ok')
