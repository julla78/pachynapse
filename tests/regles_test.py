# Page « Règles du jeu » (lot « Mode d'emploi » du 13 décembre 2026, rubrique « Les scènes » du 16 décembre) :
#   python3 tests/regles_test.py <url de index.html> <dossier de captures>
#   Huit rubriques repliées, une seule ouverte à la fois ; « Les scènes » a son illustration ; choix de langue sur la page ;
#   bouton de copie ; à 320 pixels rien ne déborde ; thème sombre lisible.
import sys
from playwright.sync_api import sync_playwright
url, out = sys.argv[1], sys.argv[2]
with sync_playwright() as p:
    b = p.chromium.launch()
    for w, scheme in ((375, 'light'), (320, 'dark')):
        c = b.new_context(viewport={'width': w, 'height': 800}, device_scale_factor=2, locale='fr-FR', color_scheme=scheme, permissions=['clipboard-read', 'clipboard-write'])
        page = c.new_page(); errs = []
        page.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None); page.on('pageerror', lambda e: errs.append(str(e)))
        page.goto(url); page.wait_for_selector('.deck'); page.click('[data-action=rules]'); page.wait_for_selector('details.rj')
        heads = page.locator('details.rj summary h2').all_inner_texts()
        assert len(heads) == 8 and heads[4] == 'Les scènes', heads
        assert page.locator('details.rj[open]').count() == 0
        page.locator('details.rj').nth(4).locator('summary').click(); page.wait_for_timeout(150)
        sc = page.locator('details.rj').nth(4)
        assert sc.get_attribute('open') is not None and sc.locator('.rjscene').count() == 2 and sc.locator('.gap.num').count() == 1
        txt = sc.inner_text().replace(' ', ' ')
        assert 'avec des trous' in txt and 'Plus tard' in txt and 'compte comme une question' in txt, txt
        page.locator('details.rj').nth(1).locator('summary').click(); page.wait_for_timeout(150)
        assert page.locator('details.rj[open]').count() == 1, 'une seule rubrique ouverte'
        assert 'à partir de son sens' in page.locator('details.rj').nth(1).inner_text()
        assert 'Il te rejoint avec le bouton' in page.locator('details.rj').nth(1).inner_text(), 'Rejoindre un camarade dans les règles'
        page.locator('details.rj').nth(4).locator('summary').click(); page.wait_for_timeout(150)
        assert page.evaluate('document.documentElement.scrollWidth') <= w, 'rien ne déborde'
        page.screenshot(path=f'{out}/rj-scenes-{w}.png', full_page=True)
        page.click('[data-action=rj-lang][data-value=en]'); page.wait_for_timeout(150)
        assert page.locator('details.rj summary h2').nth(4).inner_text() == 'Scenes'
        page.click('[data-action=rj-copy]'); page.wait_for_timeout(300)
        clip = page.evaluate('navigator.clipboard.readText()')
        assert 'Scenes' in clip and 'Each gap counts as a question' in clip and 'designed by' in clip, clip[:200]
        assert not errs, errs
        c.close()
    b.close()
print('parcours « Règles du jeu » réussi')
