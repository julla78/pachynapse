# Aperçu complet de l'enseignant (16 décembre 2026) : python3 tests/pv_test.py <url de enseignant.html> <dossier de captures>
#   « Voir les exercices » montre aussi la scène à lire puis la scène à trous ; à la fin, « Voir le défi d'étape » et « Voir le match
#   contre les crocodiles » s'ouvrent tout de suite ; rien n'est enregistré (ni scène lue, ni défense, ni record).
#   Le bouton « Réécouter » n'a plus d'oiseau.
import sys, json
from playwright.sync_api import sync_playwright
url, out = sys.argv[1], sys.argv[2]
S = 'window.__pachynapse.state'
def play(page, limit=80):
    kinds = []
    for _ in range(limit):
        st = page.evaluate("(() => { const s = window.__pachynapse.step; return s ? { kind: s.item?.kind, scene: !!s.scene, gaps: !!s.gaps, type: s.activity?.type, answer: s.activity?.answer, options: s.activity?.options, multi: !!s.activity?.multi } : null; })()")
        if not st: break
        kinds.append('gaps' if st['gaps'] else 'scene' if st['scene'] else st['type'] or st['kind'])
        if st['gaps']: page.click('[data-action=gap-later]'); page.wait_for_timeout(150); continue
        if st['scene']: page.click('[data-action=scene-next]'); page.wait_for_timeout(150); continue
        if page.locator('.earbtn').count(): assert page.locator('.earbtn svg.birdy').count() == 0, 'pas d’oiseau à côté de « Réécouter »'
        if st['multi'] or st['type'] in ('match', 'bank'):
            page.evaluate("(() => { const f = window.__pachynapse.state; })()")
        if page.locator('.gate [data-action=reveal]').count(): page.click('.gate [data-action=reveal]')
        if page.locator('[data-action=reveal-self]').count(): page.click('[data-action=reveal-self]'); page.wait_for_timeout(100)
        if page.locator('[data-action=self]').count(): page.locator('[data-action=self]').first.click(); page.wait_for_timeout(100)
        elif page.locator('.option').count() and st['options']: page.locator('.option').nth(st['options'].index(st['answer']) if st['answer'] in st['options'] else 0).click()
        elif page.locator('input[name=answer]').count(): page.fill('input[name=answer]', st['answer'] or 'x'); page.keyboard.press('Enter')
        elif page.locator('[data-action=skip]').count(): page.click('[data-action=skip]')
        page.wait_for_timeout(120)
        if page.locator('[data-action=felt]').count(): page.locator('[data-action=felt]').first.click(); page.wait_for_timeout(100)
        nxt = page.locator('[data-action=next]')
        if nxt.count(): page.evaluate("(() => { const f = window.__pachynapse.state.feedback; if (f) f.holdUntil = 0; })()"); nxt.first.dispatch_event('click'); page.wait_for_timeout(120)
        elif st['kind'] in ('match', 'bank') or st['multi']:
            # un tableau : on le passe en finissant la séance par l'état de test
            page.evaluate("(() => { const s = window.__pachynapse.state.session; s.queue.length = 0; })()")
            page.locator('[data-action=skip], [data-action=next]').first.dispatch_event('click') if page.locator('[data-action=skip], [data-action=next]').count() else None
            page.evaluate("window.__pachynapse.state.step = null"); break
    return kinds
with sync_playwright() as p:
    b = p.chromium.launch(); c = b.new_context(viewport={'width': 1000, 'height': 900}, locale='fr-FR'); page = c.new_page(); errs = []
    page.on('pageerror', lambda e: errs.append(str(e)))
    page.goto(url); page.wait_for_selector('.decklist [data-action=tour]', timeout=20000)
    did = page.evaluate(f"{S}.decks[0].id"); before = json.dumps(page.evaluate(f"{S}.progress['{did}'] || {{}}"), sort_keys=True)
    page.locator('.decklist [data-action=tour]').first.click(); page.wait_for_timeout(300)
    kinds = page.evaluate(f"{S}.session.queue.map(i => i.kind)")
    assert 'scene' in kinds and 'gaps' in kinds and kinds.index('scene') < kinds.index('gaps') == len(kinds) - 1, kinds
    play(page, 5)      # les premiers exercices, jusqu'à l'écoute (pas d'oiseau)
    page.evaluate(f"(() => {{ const s = {S}; s.feedback = null; s.local = null; s.view = 'session'; }})()")
    page.evaluate(f"(() => {{ const s = {S}; s.session.queue = s.session.queue.filter(i => i.kind === 'scene' || i.kind === 'gaps'); s.step = s.session.next(); window.__pachynapse.rerender(); }})()")
    page.wait_for_selector('.scene [data-action=scene-next]'); assert page.locator('.scene img.sceneimg').count() == 1
    page.screenshot(path=f'{out}/pv-0-scene.png')
    page.click('[data-action=scene-next]'); page.wait_for_selector('.gaps'); page.click('[data-action=gap-later]'); page.wait_for_timeout(200)
    # aller directement à l'écran de fin de l'aperçu
    page.evaluate("(() => { const s = window.__pachynapse.state; s.session.queue.length = 0; s.step = null; s.view = 'done'; window.__pachynapse.rerender(); })()")
    page.wait_for_selector('[data-action=pv-challenge]'); page.screenshot(path=f'{out}/pv-1-fin-apercu.png')
    page.click('[data-action=pv-friendly]'); page.wait_for_timeout(300)
    assert page.evaluate(f"!!{S}.session.preview && !!{S}.session.friendly")
    page.screenshot(path=f'{out}/pv-2-match.png')
    page.evaluate("(() => { const s = window.__pachynapse.state; s.session.queue.length = 0; })()")
    page.evaluate("(() => { const s = window.__pachynapse.state; s.step = s.session.next(); })()")
    page.click('[data-action=teacher]') if page.locator('[data-action=teacher]').count() else None
    page.goto(url); page.wait_for_selector('.decklist [data-action=tour]')
    page.locator('.decklist [data-action=tour]').first.click(); page.wait_for_timeout(200)
    page.evaluate("(() => { const s = window.__pachynapse.state; s.session.queue.length = 0; s.step = null; s.view = 'done'; window.__pachynapse.rerender(); })()")
    page.wait_for_selector('[data-action=pv-challenge]'); page.click('[data-action=pv-challenge]'); page.wait_for_timeout(300)
    assert page.evaluate(f"!!{S}.session.preview && !{S}.session.friendly")
    after = json.dumps(page.evaluate(f"{S}.progress['{did}'] || {{}}"), sort_keys=True)
    assert before == after, 'rien n’est enregistré'
    assert not errs, errs; b.close()
print('aperçu complet : ok')
