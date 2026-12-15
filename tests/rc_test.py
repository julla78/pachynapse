# Course avec la souris (correctif du 16 décembre 2026) : python3 tests/rc_test.py <url de index.html> <dossier de captures>
#   1. Une erreur, puis autant de bonnes réponses que l'objectif annoncé : Pachy gagne (avant, une erreur retirait un demi-pas invisible).
#   2. Temps écoulé : « La souris est arrivée la première », avec ce qu'il manquait.
import sys
from playwright.sync_api import sync_playwright
url, out = sys.argv[1], sys.argv[2]
S = 'window.__pachynapse.state'
def ready(page):
    page.goto(url); page.wait_for_selector('.deck')
    page.evaluate(f"(() => {{ const s = {S}, d = s.decks[0], P = s.progress[d.id], now = Date.now(); for (const c of d.cards) P[c.id] = {{ seen: true, box: 2, born: now - 864e5 }}; window.__pachynapse.rerender(); }})()")
    page.wait_for_selector('[data-action=race]'); page.click('[data-action=race]'); page.wait_for_selector('.racecard')
def answer(page, right):
    a = page.evaluate(f"(() => {{ const r = {S}.race; return {{ answer: r.activity.answer, options: r.activity.options }}; }})()")
    i = a['options'].index(a['answer']) if right else next(k for k, o in enumerate(a['options']) if o != a['answer'])
    page.locator('.option').nth(i).click(); page.wait_for_timeout(1000 if not right else 60)
with sync_playwright() as p:
    b = p.chromium.launch(); c = b.new_context(viewport={'width': 390, 'height': 844}, locale='fr-FR'); page = c.new_page(); errs = []
    page.on('pageerror', lambda e: errs.append(str(e)))
    ready(page)
    goal = page.evaluate(f"{S}.race.goal")
    answer(page, False)
    for k in range(goal): answer(page, True)
    page.wait_for_selector('.card.done')
    t = page.inner_text('.card.done').replace(' ', ' ')
    assert 'Tu es arrivé avant la souris' in t, t
    page.screenshot(path=f'{out}/rc-1-victoire.png')
    # défaite : le temps s'écoule
    ready(page)
    goal = page.evaluate(f"{S}.race.goal")      # le record vient de monter : l'objectif aussi
    answer(page, True); answer(page, True)
    page.evaluate(f"{S}.race.startAt -= 61000"); page.wait_for_selector('.card.done', timeout=3000)
    t = page.inner_text('.card.done').replace(' ', ' ')
    assert 'La souris est arrivée la première' in t and f'Il te manquait {goal - 2} bonnes réponses' in t, t
    assert not errs, errs; b.close()
print('course avec la souris : ok')
