# Parcours des lots « Chercher de tête dès le premier jour » (14 décembre 2026) et « Le sens d'abord » (15 décembre 2026) :
#   python3 tests/gt_test.py <url de index.html> <dossier de captures>
#   1. Après la fiche de découverte, le premier choix (« Que veut dire ce mot ? ») s'ouvre sur « Cherche d'abord le sens
#      dans ta tête » ; les choix n'arrivent qu'après « J'ai ma réponse en tête ».
#   2. La fiche de découverte ne fait naître aucun éléphanteau ; la première réussite, si.
#   3. Même parcours en anglais : la consigne a sa traduction.
import sys, re
from playwright.sync_api import sync_playwright

url, out = sys.argv[1], sys.argv[2]
S = 'window.__pachynapse.state'
flat = lambda x: re.sub(r'\s+', ' ', (x or '').replace(' ', ' ').replace('’', "'")).strip()
HERD = f"(() => {{ const d = {S}.decks[0], P = {S}.progress[d.id] || {{}}; return Object.keys(P).filter(k => !k.startsWith('_') && P[k].seen && (P[k].hatched === true || (P[k].box || 1) >= 2)).length; }})()"

def run(lang, gate_text):
    with sync_playwright() as p:
        b = p.chromium.launch(); c = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, locale=lang); page = c.new_page()
        errs = []; page.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None); page.on('pageerror', lambda e: errs.append(str(e)))
        page.goto(url); page.wait_for_selector('.deck')
        page.evaluate(f"{S}.lang = '{lang[:2]}'")      # langue de l'interface (réglage de l'étudiant)
        page.click('.deck [data-action=place]'); page.wait_for_selector('.placelist'); page.click('[data-action=place-skip]'); page.wait_for_selector('.paces')
        page.click('[data-action=pace][data-pace=mid]'); page.wait_for_selector('.intro')
        # 0. Fiche en deux temps (15 décembre 2026) : le sens seul, sans le mot ni l'exemple ni le son ; puis le mot.
        word = page.evaluate("window.__pachynapse.step.card.word")
        assert page.locator('.intro.sense-first .def').count() == 1 and not page.locator('.intro .word').count() and not page.locator('.intro .example').count(), 'le sens d’abord'
        assert word not in page.inner_text('.intro'), 'le mot n’est pas encore écrit'
        page.screenshot(path=f'{out}/gt-{lang}-0-sens.png')
        page.click('[data-action=showword]'); page.wait_for_selector('.intro .word')
        assert word in page.inner_text('.intro .word') and page.locator('.intro .def').count() == 1, 'le mot, et le sens reste'
        page.screenshot(path=f'{out}/gt-{lang}-0-mot.png')
        # 2. Trois fiches de découverte d'affilée : des mots vus, aucun éléphanteau.
        for _ in range(3):
            if not page.locator('.intro').count(): break
            if page.locator('[data-action=showword]').count(): page.click('[data-action=showword]')
            page.click('[data-action=next]'); page.wait_for_timeout(80)
        seen = page.evaluate(f"(() => {{ const d = {S}.decks[0], P = {S}.progress[d.id] || {{}}; return Object.keys(P).filter(k => !k.startsWith('_') && P[k].seen).length; }})()")
        assert seen >= 1 and page.evaluate(HERD) == 0, f'découverts : {seen}, aucun éléphanteau attendu'
        # 1. Première question : l'écran « de tête d'abord », sans les choix.
        page.wait_for_selector('.study')
        a = page.evaluate("window.__pachynapse.step.activity")
        assert a['type'] in ('qcm', 'cloze-choice') and a['gated'], a['type']
        assert page.locator('.gate [data-action=reveal]').count() == 1 and not page.locator('.options').count(), 'les choix attendent'
        want = gate_text if a['type'] == 'qcm' else None
        if want: assert want in flat(page.inner_text('.gate')), flat(page.inner_text('.gate'))
        page.screenshot(path=f'{out}/gt-{lang}-1-de-tete.png')
        page.click('.gate [data-action=reveal]'); page.wait_for_selector('.options')
        page.screenshot(path=f'{out}/gt-{lang}-2-choix.png')
        ans = page.evaluate("window.__pachynapse.step.activity.answer"); texts = page.evaluate("window.__pachynapse.step.activity.options")
        page.locator('.option').nth(texts.index(ans)).click(); page.wait_for_selector('.feedback')
        # 2. Pour un mot sans phrase à trous, cette réussite suffit ; sinon la phrase à trous du même mot décide : on la cherche.
        for _ in range(30):
            if page.evaluate(HERD) >= 1: break
            if page.locator('[data-action=showword]').count(): page.click('[data-action=showword]')
            if page.locator('[data-action=felt][data-v=easy]').count(): page.click('[data-action=felt][data-v=easy]')
            elif page.locator('[data-action=next]').count(): page.click('[data-action=next]')
            page.wait_for_timeout(120)
            if page.locator('.gate [data-action=reveal]').count():
                assert not page.locator('.options').count(); page.click('.gate [data-action=reveal]')
            if page.locator('.options').count() and not page.locator('.feedback').count():
                ans = page.evaluate("window.__pachynapse.step.activity.answer"); texts = page.evaluate("window.__pachynapse.step.activity.options")
                page.locator('.option').nth(texts.index(ans)).click(); page.wait_for_selector('.feedback')
            elif page.locator('input[name=answer]').count() and not page.locator('.feedback').count():
                page.fill('input[name=answer]', page.evaluate("window.__pachynapse.step.activity.answer")); page.keyboard.press('Enter'); page.wait_for_selector('.feedback')
        assert page.evaluate(HERD) >= 1, 'la première réussite fait naître un éléphanteau'
        assert not errs, errs
        b.close()

run('fr-FR', "Cherche d'abord le sens dans ta tête")
run('en-GB', 'First think of what it means')
print('ERREURS CONSOLE: aucune')
print('parcours « Chercher de tête dès le premier jour » réussi')
