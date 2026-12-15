# Parcours du lot « Scènes » (décision du 15 décembre 2026) :
#   python3 tests/sc_test.py <url de index.html> <dossier de captures>
#   1. La scène arrive en fin de séance, une fois tous ses mots découverts, jamais avant.
#   2. Toucher un mot souligné ouvre son sens (image, mot, définition) sous le texte ; le retoucher le referme.
#   3. « Continuer » la note comme lue : elle ne revient pas, et la note survit au rechargement.
#   4. Lecteur d'écran : les mots sont des boutons avec aria-expanded ; le sens ouvert est une région annoncée.
import sys, re
from playwright.sync_api import sync_playwright

url, out = sys.argv[1], sys.argv[2]
S = 'window.__pachynapse.state'
STEP = 'window.__pachynapse.step'

with sync_playwright() as p:
    b = p.chromium.launch(); c = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, locale='fr-FR'); page = c.new_page()
    errs = []; page.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None); page.on('pageerror', lambda e: errs.append(str(e)))
    page.goto(url); page.wait_for_selector('.deck')
    page.click('.deck [data-action=place]'); page.wait_for_selector('.placelist'); page.click('[data-action=place-skip]'); page.wait_for_selector('.paces')
    page.click('[data-action=pace][data-pace=mid]'); page.wait_for_selector('.intro')
    # Les mots de la première scène sont déjà découverts (comme après une séance précédente), sauf qu'aucune scène n'a été lue.
    ids = page.evaluate(f"(() => {{ const s = {S}.session, sc = s.deck.sceneList[0]; for (const id of sc.ids) if (!s.progress[id]) s.progress[id] = {{ seen: true, box: 1, born: Date.now() - 864e5 }}; return sc.ids; }})()")
    assert len(ids) == 5
    seen_scene = False
    for _ in range(200):
        if page.locator('.scene').count(): seen_scene = True; break
        assert not page.locator('.done').count(), 'séance finie sans scène'
        if page.locator('[data-action=showword]').count(): page.click('[data-action=showword]')
        if page.locator('.intro').count(): page.click('[data-action=next]'); page.wait_for_timeout(60); continue
        if page.locator('.gate [data-action=reveal]').count(): page.click('.gate [data-action=reveal]')
        if page.locator('[data-action=felt][data-v=easy]').count(): page.click('[data-action=felt][data-v=easy]'); page.wait_for_timeout(60); continue
        if page.locator('.feedback [data-action=next], .feedback ~ * [data-action=next]').count() or (page.locator('.feedback').count() and page.locator('[data-action=next]').count()):
            page.click('[data-action=next]'); page.wait_for_timeout(60); continue
        a = page.evaluate(f"{STEP} && {STEP}.activity ? {{ type: {STEP}.activity.type, answer: {STEP}.activity.answer, options: {STEP}.activity.options, multi: !!{STEP}.activity.multi }} : null")
        if a and a['multi']:
            for pid in page.evaluate(f"{STEP}.activity.left.map(p => p.id)"):
                page.click(f'.tile[data-side=l][data-id="{pid}"]'); page.click(f'.tile[data-side=r][data-id="{pid}"]')
            page.wait_for_timeout(120); continue
        if page.locator('.option').count() and a and a['options']:
            page.locator('.option').nth(a['options'].index(a['answer'])).click(); page.wait_for_timeout(60); continue
        if page.locator('input[name=answer]').count() and a:
            page.fill('input[name=answer]', a['answer']); page.keyboard.press('Enter'); page.wait_for_timeout(60); continue
        page.wait_for_timeout(100)
    assert seen_scene, 'la scène n’est pas venue'
    # 1. C'est bien la première scène, ses cinq mots sont des boutons.
    assert page.locator('.scene .sw').count() == 5 and 'Léa et Tom' in page.inner_text('.scene .scenetext') and page.locator('.scene img.sceneimg').count() == 1
    assert page.locator('.scene .sw[aria-expanded=true]').count() == 0 and not page.locator('.scenegloss').count()
    page.screenshot(path=f'{out}/sc-1-scene.png')
    # 2. Un mot ouvre son sens ; le retoucher le referme.
    w = page.locator('.scene .sw').nth(1); txt = w.inner_text(); w.click(); page.wait_for_selector('.scenegloss')
    g = page.inner_text('.scenegloss')
    assert 'Une terrasse' in g and page.locator('.scenegloss .def').count() == 1 and page.locator('.scene .sw[aria-expanded=true]').count() == 1, g
    assert page.get_attribute('.scenegloss', 'role') == 'region'
    page.screenshot(path=f'{out}/sc-2-glose.png')
    page.locator('.scene .sw').nth(1).click(); page.wait_for_timeout(60); assert not page.locator('.scenegloss').count()
    # 3. Continuer : scène lue, gardée après rechargement.
    sid = page.evaluate(f"{STEP}.scene.id")
    page.click('[data-action=scene-next]'); page.wait_for_timeout(150)
    read = page.evaluate(f"(() => {{ const s = {S}; const d = s.decks.find(x => x.sceneList?.length); return (s.progress[d.id]._scenes || {{}}).read || []; }})()")
    assert sid in read, read
    page.wait_for_timeout(400); page.reload(); page.wait_for_selector('.deck')
    read = page.evaluate(f"(() => {{ const s = {S}; const d = s.decks.find(x => x.sceneList?.length); return (s.progress[d.id]._scenes || {{}}).read || []; }})()")
    assert sid in read, 'lue, même après rechargement'
    assert not errs, errs
    b.close()
print('ERREURS CONSOLE: aucune')
print('parcours « Scènes » réussi')
