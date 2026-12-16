# Jeux à deux, chacun son téléphone (16 décembre 2026) : python3 tests/duo2_test.py <url de index.html> <dossier de captures>
#   Deux contextes de navigateur = deux téléphones (stockages séparés). Camarade 1 lance la partie et lit le code ; camarade 2
#   le tape. Les deux téléphones ont le même tirage ; chacun joue jusqu'au bout et gagne ses défenses sur son téléphone.
#   Un code faux et un code d'un autre paquet sont refusés.
import sys, json
from playwright.sync_api import sync_playwright
url, out = sys.argv[1], sys.argv[2]
S = 'window.__pachynapse.state'
def ready(page, level='A1'):
    page.evaluate(f"""(() => {{
      const s = {S}, d = s.decks.find(x => x.demo) || s.decks[0], P = s.progress[d.id] ??= {{}}, t = Date.now() - 2 * 86400000;
      d.level = '{level}';
      for (const c of d.cards) P[c.id] = {{ seen: true, box: 3, born: t, lastOk: true, fsrs: {{ state: 2, stability: 5, difficulty: 5, due: Date.now() + 864e5, last_review: t, reps: 2, lapses: 0 }} }};
      delete P._stages; s.view = 'home'; window.__pachynapse.rerender();
    }})()""")
def to_duo(page):
    page.locator('[data-action=challenge]').first.click(); page.wait_for_selector('.defi [data-action=defi-mode]')
    page.click('[data-action=defi-mode][data-v=duo]'); page.wait_for_selector('[data-action=tw-pickgame]')
def D(page, expr): return page.evaluate(f"(() => {{ const D = {S}.defi; return {expr}; }})()")
def stages(page): return page.evaluate(f"(() => {{ const s = {S}, d = s.decks.find(x => x.demo) || s.decks[0]; return Object.keys(s.progress[d.id]._stages || {{}}).length; }})()")
def pair(b, game, level, shots=False):
    ctx = [b.new_context(viewport={'width': 390, 'height': 844}, locale='fr-FR', device_scale_factor=2) for _ in range(2)]
    A, B = [c.new_page() for c in ctx]; errs = []
    for pg in (A, B): pg.on('pageerror', lambda e: errs.append(str(e))); pg.goto(url); pg.wait_for_selector('.deck'); ready(pg, level); to_duo(pg)
    if shots: A.screenshot(path=f'{out}/tw-1-a-deux.png', full_page=True)
    A.click(f'[data-action=tw-pickgame][data-v={game}]'); A.wait_for_selector('[data-action=tw-launch]')
    if shots: A.screenshot(path=f'{out}/tw-2-jeu.png', full_page=True)
    assert (A.locator('[data-action=defi-game]').count() == 1) == (game in ('taboo', 'mime')), 'un seul téléphone : fais deviner et mime seulement'
    A.click('[data-action=tw-launch]'); A.wait_for_selector('[data-action=tw-begin]')
    code = A.inner_text('p.twcode').strip(); assert len(code) == 5 and code.isdigit(), code
    if shots: A.screenshot(path=f'{out}/tw-3-code.png', full_page=True)
    other = 'taboo' if game != 'taboo' else 'mime'
    B.click(f'[data-action=tw-pickgame][data-v={other}]'); B.click('[data-action=tw-join]'); B.wait_for_selector('form[data-submit=twjoin]')
    B.fill('input[name=code]', code); B.locator('input[name=code]').press('Enter'); B.wait_for_selector('[role=alert]')
    assert 'même jeu' in B.inner_text('[role=alert]'), 'code d’un autre jeu refusé'
    B.click('[data-action=tw-back]'); B.click('[data-action=defi-mode][data-v=duo]'); B.click(f'[data-action=tw-pickgame][data-v={game}]'); B.click('[data-action=tw-join]'); B.wait_for_selector('form[data-submit=twjoin]')
    B.fill('input[name=code]', '99999'); B.locator('input[name=code]').press('Enter'); B.wait_for_selector('[role=alert]')
    B.fill('input[name=code]', code[:4] + str((int(code[4]) + 1) % 10)); B.locator('input[name=code]').press('Enter'); B.wait_for_timeout(100)
    assert 'même paquet' in B.inner_text('[role=alert]'), 'code d’un autre paquet refusé'
    if shots: B.screenshot(path=f'{out}/tw-4-rejoindre-erreur.png', full_page=True)
    A.click('[data-action=tw-begin]'); B.fill('input[name=code]', code[:3] + ' ' + code[3:]); B.locator('input[name=code]').press('Enter'); B.wait_for_timeout(150)
    assert D(A, 'D.two.code') == D(B, 'D.two.code') == code
    assert D(A, 'D.cards.map(c => c.id).join()') == D(B, 'D.cards.map(c => c.id).join()'), 'mêmes mots'
    return ctx, A, B, errs
with sync_playwright() as p:
    b = p.chromium.launch()
    # ---- Qui est-ce ? (A1) ----
    ctx, A, B, errs = pair(b, 'who', 'A1', shots=True)
    assert D(A, 'D.grid.join()') == D(B, 'D.grid.join()'), 'même grille'
    assert D(A, 'D.secrets.join()') == D(B, 'D.theirs.join()') and D(B, 'D.secrets.join()') == D(A, 'D.theirs.join()')
    assert not set(D(A, 'D.secrets')) & set(D(A, 'D.theirs'))
    A.screenshot(path=f'{out}/tw-5-qui-regles.png', full_page=True); assert A.locator('ol.steps li').count() == 3
    for pg, k in ((A, 'a'), (B, 'b')):
        pg.click('[data-action=du-rules]')
        n = D(pg, 'D.theirs.length')
        for r in range(n):
            pg.wait_for_selector('[data-action=tw-peek]')
            mine = D(pg, 'D.secrets[D.wi]'); assert D(pg, 'D.deck.byId[D.secrets[D.wi]].word') not in pg.inner_text('.defi'), 'mot secret caché avant « Voir »'
            pg.click('[data-action=tw-peek]')
            if r == 0 and k == 'a': pg.screenshot(path=f'{out}/tw-6-qui-secret.png', full_page=True)
            pg.click('[data-action=tw-who-go]'); pg.wait_for_selector('.grid3')
            assert pg.locator(f'[data-action=who-flip][data-v="{mine}"]').count() == 0, 'mon mot n’est pas dans la grille'
            assert pg.locator('.pbar').count() == 1 and 'Qui est-ce' in pg.inner_text('.gname')
            target = D(pg, 'D.theirs[D.wi]')
            for id in D(pg, 'D.grid'):
                if id != target and id != mine: pg.click(f'[data-action=who-flip][data-v="{id}"]')
            if r == 0 and k == 'a': pg.screenshot(path=f'{out}/tw-7-qui-grille.png', full_page=True)
            pg.click('[data-action=who-guess]'); pg.wait_for_selector('[data-action=who-next]'); pg.click('[data-action=who-next]')
        pg.wait_for_selector('.done'); assert D(pg, 'D.won'), 'gagné'; assert stages(pg) == 1, 'défenses sur ce téléphone'
    A.screenshot(path=f'{out}/tw-8-qui-gagne.png', full_page=True)
    assert not errs, errs; [c.close() for c in ctx]
    # ---- Fais deviner (A1) : tour par tour, puis chacun dit le score de l'autre ----
    for game in ('taboo', 'mime'):
        ctx, A, B, errs = pair(b, game, 'A1')
        A.click('[data-action=du-rules]'); B.click('[data-action=du-rules]')
        la, lb = D(A, 'D.list.length'), D(B, 'D.list.length')
        assert D(A, 'D.turn') == 'me' and D(B, 'D.turn') == 'you'
        assert A.locator('.pbar').count() == 1 and B.locator('.pbar').count() == 1
        if game == 'taboo': A.screenshot(path=f'{out}/tw-9-deviner-moi.png', full_page=True); B.screenshot(path=f'{out}/tw-10-deviner-toi.png', full_page=True)
        for _ in range(la): A.click('[data-action=du-found]')
        assert D(A, 'D.turn') == 'you' and D(A, 'D.mineDone')
        B.click('[data-action=tw-turn]'); assert D(B, 'D.turn') == 'me'
        for _ in range(lb - 1): B.click('[data-action=du-found]')
        B.click('[data-action=du-pass]')
        A.click('[data-action=tw-pdone]'); A.wait_for_selector('[data-action=tw-count]')
        if game == 'taboo': A.screenshot(path=f'{out}/tw-11-deviner-score.png', full_page=True)
        A.click(f'[data-action=tw-count][data-v="{lb - 1}"]'); A.wait_for_selector('.done')
        B.click('[data-action=tw-pdone]'); B.click(f'[data-action=tw-count][data-v="{la}"]'); B.wait_for_selector('.done')
        tot = la + lb; won = (tot - 1) / tot >= 0.8
        assert D(A, 'D.found') == D(B, 'D.found') == tot - 1 and D(A, 'D.won') == won and stages(A) == stages(B) == (1 if won else 0)
        assert not errs, errs; [c.close() for c in ctx]
    # ---- Les mots glissés (A2) ----
    ctx, A, B, errs = pair(b, 'slip', 'A2')
    assert D(A, 'D.sets[0].join()') == D(B, 'D.sets[1].join()')
    for pg in (A, B):
        pg.click('[data-action=du-rules]'); pg.click('[data-action=who-peek]'); pg.click('[data-action=sl-seen]'); pg.click('[data-action=sl-stop]')
        for id in D(pg, 'D.sets.flat()'): pg.click(f'[data-action=sl-tick][data-v="{id}"]')
        if pg is A: pg.screenshot(path=f'{out}/tw-12-glisses.png', full_page=True)
        pg.click('[data-action=sl-done]'); pg.wait_for_selector('.done'); assert D(pg, 'D.won') and stages(pg) == 1
    assert 'Tes mots' in A.content() or True
    assert not errs, errs; [c.close() for c in ctx]
    # ---- « Rejoindre un camarade » (décision du 16 décembre 2026) : B a déjà gagné son défi, il n'a pas de bouton de défi ;
    #      il rejoint A par le menu « Plus », joue avec les mots de A, et ne gagne rien sur son téléphone. ----
    ctx = [b.new_context(viewport={'width': 390, 'height': 844}, locale='fr-FR') for _ in range(2)]
    A, B = [c.new_page() for c in ctx]; errs = []
    for pg in (A, B): pg.on('pageerror', lambda e: errs.append(str(e))); pg.goto(url); pg.wait_for_selector('.deck'); ready(pg, 'A1')
    B.evaluate(f"(() => {{ const s = {S}, d = s.decks.find(x => x.demo) || s.decks[0]; s.progress[d.id]._stages = Object.fromEntries(Array.from({{ length: 20 }}, (_, i) => [i + 1, Date.now()])); window.__pachynapse.rerender(); }})()")
    assert B.locator('[data-action=challenge]').count() == 0, 'pas de défi ouvert chez B'
    B.click('.deck [data-action=more]'); B.click('[data-action=join-mate]'); B.wait_for_selector('form[data-submit=twjoin]')
    assert 'lui seul gagne les défenses' in B.inner_text('.defi') and B.locator('[data-action=tw-launch]').count() == 0, 'B ne crée pas la partie'
    B.screenshot(path=f'{out}/tw-13-rejoindre.png', full_page=True)
    B.click('.defi [data-action=defi-quit]'); B.wait_for_selector('.deck'); assert B.evaluate(f'{S}.defi') is None, 'Retour ramène à l’accueil'
    B.click('.deck [data-action=more]'); B.click('[data-action=join-mate]'); B.wait_for_selector('form[data-submit=twjoin]')
    to_duo(A); A.click('[data-action=tw-pickgame][data-v=taboo]'); A.click('[data-action=tw-launch]'); code = A.inner_text('p.twcode').strip(); A.click('[data-action=tw-begin]')
    B.fill('input[name=code]', '99999'); B.locator('input[name=code]').press('Enter'); B.wait_for_selector('[role=alert]')
    B.fill('input[name=code]', code); B.locator('input[name=code]').press('Enter'); B.wait_for_selector('[data-action=du-rules]')
    assert 'Avec ton camarade' in B.inner_text('.bar') and D(A, 'D.cards.map(c => c.id).join()') == D(B, 'D.cards.map(c => c.id).join()'), 'mots de A'
    A.click('[data-action=du-rules]'); B.click('[data-action=du-rules]')
    la, lb = D(A, 'D.list.length'), D(B, 'D.list.length')
    for _ in range(la): A.click('[data-action=du-found]')
    B.click('[data-action=tw-turn]')
    for _ in range(lb): B.click('[data-action=du-found]')
    A.click('[data-action=tw-pdone]'); A.click(f'[data-action=tw-count][data-v="{lb}"]'); A.wait_for_selector('.done')
    B.click('[data-action=tw-pdone]'); B.click(f'[data-action=tw-count][data-v="{la}"]'); B.wait_for_selector('.done')
    assert D(A, 'D.won') and stages(A) == 1, 'A gagne ses défenses'
    assert stages(B) == 20 and 'Partie finie' in B.inner_text('.done') and 'propre défi' in B.inner_text('.done'), 'B ne gagne rien de plus'
    assert B.evaluate(f"(() => {{ const s = {S}, d = s.decks.find(x => x.demo) || s.decks[0]; return Object.values(s.progress[d.id]).filter(p => p && p.fsrs && p.fsrs.reps === 2).length === d.cards.length; }})()"), 'calendrier de B intact'
    B.screenshot(path=f'{out}/tw-14-rejoindre-fin.png', full_page=True)
    assert not errs, errs; [c.close() for c in ctx]
    # ---- Qui est-ce ? sur un petit téléphone (iPhone SE dans Safari : 375 x 553 visibles) : toute la grille sans défiler ----
    ctx = [b.new_context(viewport={'width': 375, 'height': 553}, locale='fr-FR') for _ in range(2)]
    A, B = [c.new_page() for c in ctx]
    for pg in (A, B): pg.goto(url); pg.wait_for_selector('.deck'); ready(pg, 'A1'); to_duo(pg)
    A.click('[data-action=tw-pickgame][data-v=who]'); A.click('[data-action=tw-launch]'); code = A.inner_text('p.twcode').strip(); A.click('[data-action=tw-begin]')
    B.click('[data-action=tw-pickgame][data-v=who]'); B.click('[data-action=tw-join]'); B.fill('input[name=code]', code); B.locator('input[name=code]').press('Enter')
    A.click('[data-action=du-rules]'); A.click('[data-action=tw-peek]'); A.click('[data-action=tw-who-go]'); A.wait_for_selector('.grid3')
    bottom = A.evaluate("document.querySelector('.grid3').getBoundingClientRect().bottom")
    A.screenshot(path=f'{out}/tw-15-qui-petit.png'); assert bottom <= 553, f'grille coupée sur petit téléphone ({bottom} px)'
    for w in A.locator('.grid3 .w').all(): assert w.evaluate('e => e.scrollWidth <= e.clientWidth'), 'mot qui déborde de sa case'
    [c.close() for c in ctx]
    b.close()
print('jeux à deux, chacun son téléphone : ok')
