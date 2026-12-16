# Défi du crocodile (16 décembre 2026) : python3 tests/defi_test.py <url de index.html> <dossier de captures>
#   L'étudiant choisit seul ou à deux ; seul, un des trois jeux (mots croisés, mot de passe, phrase cachée) ; à deux, les jeux
#   du pluvier selon le niveau. Il gagne une paire de défenses. Le match amical a disparu.
#   On joue chaque jeu jusqu'au bout, on vérifie la règle de victoire, l'enregistrement des défenses, et qu'une erreur au
#   premier essai est bien comptée. Captures en largeur de téléphone.
import sys, json
from playwright.sync_api import sync_playwright
url, out = sys.argv[1], sys.argv[2]
S = 'window.__pachynapse.state'
def ready(page):
    # Paquet de démonstration : les 15 mots découverts deux jours plus tôt, défi de l'étape 1 ouvert.
    page.evaluate(f"""(() => {{
      const s = {S}, d = s.decks.find(x => x.demo) || s.decks[0], P = s.progress[d.id] ??= {{}}, t = Date.now() - 2 * 86400000;
      for (const c of d.cards) P[c.id] = {{ seen: true, box: 3, born: t, lastOk: true, fsrs: {{ state: 2, stability: 5, difficulty: 5, due: Date.now() + 864e5, last_review: t, reps: 2, lapses: 0 }} }};
      delete P._stages; s.view = 'home'; window.__pachynapse.rerender();
    }})()""")
    return page.evaluate(f"(() => {{ const s = {S}; return (s.decks.find(x => x.demo) || s.decks[0]).id; }})()")
def open_defi(page):
    page.locator('[data-action=challenge]').first.click(); page.wait_for_selector('.defi [data-action=defi-mode]')
def word_of(page, id):
    return page.evaluate(f"{S}.defi.deck.byId[{json.dumps(id)}].word")
def submit(page, sel, value):
    page.fill(sel, value); page.locator(sel).press('Enter'); page.wait_for_timeout(120)
def finish_left(page, wrong=False):
    while page.evaluate(f"{S}.defi.phase") == 'write':
        W = page.evaluate(f"(() => {{ const D = {S}.defi; return D.left[D.wstep.k]; }})()")
        if page.locator('[data-action=defi-next]').count(): page.click('[data-action=defi-next]'); continue
        submit(page, '.defi input[name=answer]', 'zzz' if wrong else word_of(page, W))
with sync_playwright() as p:
    b = p.chromium.launch(); c = b.new_context(viewport={'width': 390, 'height': 844}, locale='fr-FR', device_scale_factor=2); page = c.new_page(); errs = []
    page.on('pageerror', lambda e: errs.append(str(e)))
    page.goto(url); page.wait_for_selector('.deck')
    did = ready(page)
    assert page.locator('[data-action=friendly]').count() == 0, 'plus de match amical'
    open_defi(page); page.screenshot(path=f'{out}/defi-1-choix.png', full_page=True)
    assert page.locator('.defi svg.plover').count() == 1, 'le pluvier pour le jeu à deux'
    # ---- Seul : mots croisés, une erreur au premier essai (permise), tout le reste juste ----
    page.click('[data-action=defi-mode][data-v=solo]'); page.wait_for_selector('[data-action=defi-game]')
    page.screenshot(path=f'{out}/defi-2-seul.png', full_page=True)
    assert page.locator('[data-action=defi-game]:not([disabled])').count() == 3, 'les trois jeux sont possibles avec le paquet de démonstration'
    page.click('[data-action=defi-game][data-v=cross]'); page.wait_for_selector('.cwg')
    page.screenshot(path=f'{out}/defi-3-grille.png', full_page=True)
    first = True
    for _ in range(40):
        if page.evaluate(f"{S}.defi.phase") != 'play': break
        cur = page.evaluate(f"{S}.defi.cur")
        if page.locator('[data-action=cw-next]').count(): page.click('[data-action=cw-next]'); continue
        if first:
            w = word_of(page, cur); submit(page, '.defi input[name=answer]', w[:-2] + 'qz'); first = False
            assert page.locator('.tiles .t').count() > 0, 'lettres colorées après une erreur'
            page.screenshot(path=f'{out}/defi-4-lettres.png', full_page=True)
            submit(page, '.defi input[name=answer]', w)
            continue
        submit(page, '.defi input[name=answer]', word_of(page, cur))
    finish_left(page)
    page.wait_for_selector('.done'); page.screenshot(path=f'{out}/defi-5-gagne.png', full_page=True)
    assert page.evaluate(f"{S}.defi.errors.size") == 1, page.evaluate(f"[...{S}.defi.errors]")
    assert 'relevé' in page.inner_text('.done') and page.locator('.done .tusks:not(.off)').count() >= 1
    assert page.evaluate(f"!!{S}.progress['{did}']._stages?.[1]"), 'défenses enregistrées'
    page.click('.done [data-action=home]')
    # ---- Seul : mot de passe, tout faux → défi perdu, rien d'enregistré ----
    ready(page); open_defi(page); page.click('[data-action=defi-mode][data-v=solo]'); page.click('[data-action=defi-game][data-v=pass]'); page.wait_for_selector('.grid3')
    page.screenshot(path=f'{out}/defi-6-motdepasse.png', full_page=True)
    while page.evaluate(f"{S}.defi.phase") == 'play':
        R = page.evaluate(f"(() => {{ const D = {S}.defi; const R = D.rounds[D.ri]; return {{ grid: R.grid, answer: R.answer }}; }})()")
        wrong = [x for x in R['grid'] if x not in R['answer']][:len(R['answer'])]
        for x in wrong: page.click(f'.grid3 [data-v="{x}"]')
        page.click('[data-action=ps-go]'); page.wait_for_selector('[data-action=ps-next]')
        page.screenshot(path=f'{out}/defi-7-motdepasse-resultat.png', full_page=True)
        page.click('[data-action=ps-next]'); page.wait_for_timeout(100)
    finish_left(page, wrong=True)
    page.wait_for_selector('.done'); assert 'presque' in page.inner_text('.done').lower()
    assert not page.evaluate(f"!!{S}.progress['{did}']._stages?.[1]"), 'pas de défenses quand le défi est perdu'
    assert page.locator('.done [data-action=challenge]').count() == 1, 'le défi reste ouvert'
    page.screenshot(path=f'{out}/defi-8-perdu.png', full_page=True)
    page.click('.done [data-action=home]')
    # ---- Seul : phrase cachée, deux mots faux puis corrigés ----
    ready(page); open_defi(page); page.click('[data-action=defi-mode][data-v=solo]'); page.click('[data-action=defi-game][data-v=phrase]'); page.wait_for_selector('textarea[name=mine]')
    page.screenshot(path=f'{out}/defi-9-phrase.png', full_page=True)
    k = 0
    while page.evaluate(f"{S}.defi.phase") == 'play':
        if page.locator('[data-action=ph-next]').count():
            if k == 1: page.screenshot(path=f'{out}/defi-11-phrase-bilan.png', full_page=True)
            page.click('[data-action=ph-next]'); continue
        text = page.evaluate(f"(() => {{ const D = {S}.defi; return D.items[D.pi].text; }})()")
        if k == 0:
            ws = text.split(' '); ws[0] = ws[0] + 'x'; ws[-1] = ws[-1][:-2]
            submit(page, 'textarea[name=mine]', ' '.join(ws)); page.click('.defi form[data-submit=ph] button.primary') if page.locator('textarea[name=mine]').count() else None
            page.wait_for_selector('.wt .w2'); page.screenshot(path=f'{out}/defi-10-phrase-couleurs.png', full_page=True)
            page.fill('textarea[name=mine]', text); page.click('.defi form[data-submit=ph] button.primary'); page.wait_for_timeout(150)
            assert page.locator('.recap .rc').count() >= 1, 'bilan de chaque mot raté'
            k = 1; continue
        page.fill('textarea[name=mine]', text); page.click('.defi form[data-submit=ph] button.primary'); page.wait_for_timeout(120)
    finish_left(page)
    page.wait_for_selector('.done'); page.click('.done [data-action=home]')
    # ---- À deux : fais deviner, 8 trouvés sur 10 (paquet passé en A2) ----
    ready(page); page.evaluate(f"{S}.decks.find(x => x.demo).level = 'A2'"); open_defi(page); page.click('[data-action=defi-mode][data-v=duo]'); page.wait_for_selector('[data-action=defi-game]')
    page.screenshot(path=f'{out}/defi-12-deux.png', full_page=True)
    games = page.evaluate("[...document.querySelectorAll('[data-action=defi-game]')].map(b => b.dataset.v)"); assert games[0] == 'taboo' and 'slip' in games, games
    page.uncheck('[data-action=defi-timer]'); page.click('[data-action=defi-game][data-v=taboo]'); page.wait_for_selector('.taboo')
    page.screenshot(path=f'{out}/defi-13-tabou.png', full_page=True)
    n = page.evaluate(f"{S}.defi.list.length")
    for i in range(n): page.click('[data-action=du-pass]' if i < n - page.evaluate(f"Math.ceil({S}.defi.total * 0.8)") else '[data-action=du-found]'); page.wait_for_timeout(60)
    page.wait_for_selector('.done'); assert 'relevé' in page.inner_text('.done'); page.click('.done [data-action=home]')
    # ---- À deux : les mots glissés (A2), puis qui est-ce (A1) ----
    ready(page); open_defi(page); page.click('[data-action=defi-mode][data-v=duo]'); page.click('[data-action=defi-game][data-v=slip]')
    for _ in range(2): page.click('[data-action=who-peek]'); page.click('[data-action=sl-seen]')
    page.wait_for_selector('[data-action=sl-stop]'); page.screenshot(path=f'{out}/defi-14-glisses.png', full_page=True); page.click('[data-action=sl-stop]')
    for x in page.evaluate(f"{S}.defi.sets.flat()"): page.click(f'[data-action=sl-tick][data-v="{x}"]')
    page.click('[data-action=sl-done]'); page.wait_for_selector('.done'); assert 'relevé' in page.inner_text('.done'); page.click('.done [data-action=home]')
    ready(page); page.evaluate(f"{S}.decks.find(x => x.demo).level = 'A1'"); open_defi(page); page.click('[data-action=defi-mode][data-v=duo]')
    assert page.locator('[data-action=defi-game][data-v=who]').count() == 1 and page.locator('[data-action=defi-game][data-v=slip]').count() == 0
    page.click('[data-action=defi-game][data-v=who]'); page.wait_for_selector('.steps'); page.screenshot(path=f'{out}/defi-15a-quiestce-regle.png', full_page=True); page.click('[data-action=who-start]')
    for r in range(4):
        page.click('[data-action=who-peek]')
        if r == 0: page.screenshot(path=f'{out}/defi-15b-quiestce-secret.png', full_page=True)
        page.click('[data-action=who-hidden]'); page.wait_for_selector('[data-action=who-flip]')
        sec = page.evaluate(f"(() => {{ const D = {S}.defi; return D.secrets[D.wi]; }})()")
        for x in page.evaluate(f"{S}.defi.grid"):
            if x != sec: page.click(f'[data-action=who-flip][data-v="{x}"]')
        if r == 0: page.click('details.ideas > summary'); page.screenshot(path=f'{out}/defi-15-quiestce.png', full_page=True)
        page.click('[data-action=who-guess]'); page.click('[data-action=who-next]')
    page.wait_for_selector('.done'); assert 'relevé' in page.inner_text('.done')
    page.screenshot(path=f'{out}/defi-16-gagne-deux.png', full_page=True)
    # Un nom de paquet ou un mot piégé ne s'exécute jamais (textes du défi échappés).
    page.click('.done [data-action=home]'); ready(page)
    page.evaluate(f"(() => {{ const d = {S}.decks.find(x => x.demo); d.level = 'A2'; d.name = '<b id=pwn1>x</b>'; d.cards[0].word = '<img id=pwn2 src=x>'; d.cards[0].bare = d.cards[0].word; }})()")
    open_defi(page); page.click('[data-action=defi-mode][data-v=duo]'); page.click('[data-action=defi-game][data-v=slip]')
    for _ in range(2): page.click('[data-action=who-peek]'); page.click('[data-action=sl-seen]')
    page.wait_for_selector('[data-action=sl-stop]'); assert page.locator('#pwn1, #pwn2').count() == 0, 'nom de paquet échappé'
    page.click('[data-action=sl-stop]'); assert page.locator('#pwn1, #pwn2').count() == 0, 'mots échappés'
    assert not errs, errs; b.close()
print('défi du crocodile : ok')
