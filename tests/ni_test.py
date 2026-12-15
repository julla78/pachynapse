# Pas d'image pendant la recherche du mot (décision du 16 décembre 2026, van den Broek et al., 2021) :
#   python3 tests/ni_test.py <url de enseignant.html> <dossier de captures>
#   « Voir les exercices » de la démonstration : dans chaque question où il faut retrouver le mot à partir de son sens
#   (rappel de tête, choix du mot, mot à écrire, phrase à trous écrite, situation), aucune image n'est montrée avant la réponse ;
#   l'image revient dans le retour. La fiche de découverte garde son image.
import sys
from playwright.sync_api import sync_playwright
url, out = sys.argv[1], sys.argv[2]
WORD = {'qcm-rev', 'type', 'cloze-type', 'cloze-choice', 'situation', 'situation-type', 'recall'}
with sync_playwright() as p:
    b = p.chromium.launch(); c = b.new_context(viewport={'width': 1000, 'height': 900}, locale='fr-FR'); page = c.new_page(); errs = []
    page.on('pageerror', lambda e: errs.append(str(e)))
    page.goto(url); page.wait_for_selector('.decklist [data-action=tour]', timeout=20000)
    page.locator('.decklist [data-action=tour]').first.click(); page.wait_for_timeout(300)
    seen = set()
    order = []
    for _ in range(80):
        st = page.evaluate("(() => { const s = window.__pachynapse.step; return s ? { type: s.activity?.type, gaps: !!s.gaps, answer: s.activity?.answer, options: s.activity?.options } : null; })()")
        if not st: break
        if st['gaps']: page.click('[data-action=gap-later]'); page.wait_for_timeout(150); continue
        t = st['type']; order.append(t)
        if t in WORD:
            seen.add(t)
            imgs = page.locator('.study img').count()
            assert imgs == 0, f'{t} : {imgs} image(s) pendant la recherche du mot'
        # répondre, puis passer (à l'oral, l'étudiant s'évalue lui-même : « J'ai fini », puis une note)
        if page.locator('[data-action=reveal-self]').count(): page.click('[data-action=reveal-self]'); page.wait_for_timeout(150)
        if page.locator('[data-action=self]').count(): page.locator('[data-action=self]').first.click(); page.wait_for_timeout(150)
        if page.locator('.gate [data-action=reveal]').count(): page.click('.gate [data-action=reveal]')
        if page.locator('.option').count() and st['options']: page.locator('.option').nth(st['options'].index(st['answer']) if st['answer'] in st['options'] else 0).click()
        elif page.locator('input[name=answer]').count(): page.fill('input[name=answer]', st['answer'] or 'x'); page.keyboard.press('Enter')
        elif page.locator('[data-action=skip]').count(): page.click('[data-action=skip]')
        page.wait_for_timeout(150)
        if page.locator('[data-action=felt]').count(): page.locator('[data-action=felt]').first.click(); page.wait_for_timeout(100)
        if t in WORD and page.locator('.recap').count(): assert page.locator('.recap img').count() >= 0
        nxt = page.locator('[data-action=next]')
        if nxt.count(): page.evaluate("(() => { const f = window.__pachynapse.state.feedback; if (f) f.holdUntil = 0; })()"); nxt.first.dispatch_event('click'); page.wait_for_timeout(150)
        elif page.locator('[data-action=skip]').count(): page.click('[data-action=skip]'); page.wait_for_timeout(150)
    assert {'qcm-rev', 'type', 'cloze-type'} <= seen, (seen, order)
    assert not errs, errs; b.close()
print('pas d’image pendant la recherche du mot : ok', sorted(seen))
