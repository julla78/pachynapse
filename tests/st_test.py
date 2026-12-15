# Parcours du lot « Scène à trous » (lot du 16 décembre 2026) :
#   python3 tests/st_test.py <url de index.html> <dossier de captures>
#   1. Une scène lue la veille, dont tous les mots ont dépassé la boîte 1, revient en TÊTE de séance, avec des trous numérotés ;
#      les autres passages d'un mot à trouver sont masqués ; aucun bouton d'écoute avant la fin.
#   2. « Plus tard » : la séance continue sans elle, et elle n'est plus proposée de la journée.
#   3. « Commencer » : les trous un par un. Juste : « Oui ! ». Une lettre d'écart : second essai. Faux : la bonne forme,
#      « Continuer » retenu deux secondes, le mot revient plus loin. Le mot de la fiche (infinitif) est accepté.
#   4. Chaque trou compte au calendrier (date de révision du jour), le troupeau ne bouge pas, la question du jour du mot disparaît.
#   5. Fin : texte entier, compte du premier coup, écoute proposée ; la scène est notée faite et survit au rechargement.
import sys
from playwright.sync_api import sync_playwright

url, out = sys.argv[1], sys.argv[2]
S = 'window.__pachynapse.state'
STEP = 'window.__pachynapse.step'
DAY = 86400000

def setup(page):
    # Paquet « Au café » commencé : plan choisi, tous les mots de la première scène en boîte 2, scène lue il y a deux jours.
    page.goto(url); page.wait_for_selector('.deck')
    page.click('.deck [data-action=place]'); page.wait_for_selector('.placelist'); page.click('[data-action=place-skip]'); page.wait_for_selector('.paces')
    page.click('[data-action=pace][data-pace=mid]'); page.wait_for_selector('.intro')
    page.click('[data-action=quit]'); page.wait_for_timeout(200)
    return page.evaluate(f"""(() => {{ const s = {S}, d = s.decks.find(x => x.sceneList?.length), P = s.progress[d.id], sc = d.sceneList[0], now = Date.now();
      for (const id of sc.ids) P[id] = {{ seen: true, box: 2, born: now - 5 * {DAY}, hatched: true, fsrs: {{ due: now - 1000, stability: 2, difficulty: 5, elapsed_days: 2, scheduled_days: 2, reps: 2, lapses: 0, state: 2, last_review: now - 2 * {DAY} }} }};
      P._scenes = {{ read: [sc.id], at: {{ [sc.id]: now - 2 * {DAY} }} }};
      return {{ deck: d.id, scene: sc.id, ids: sc.ids }}; }})()""")

def start(page, deck):
    page.wait_for_selector(f'[data-action=start][data-id="{deck}"]'); page.click(f'[data-action=start][data-id="{deck}"]')
    page.wait_for_timeout(250)

with sync_playwright() as p:
    b = p.chromium.launch(); c = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, locale='fr-FR'); page = c.new_page()
    errs = []; page.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None); page.on('pageerror', lambda e: errs.append(str(e)))
    info = setup(page); deck = info['deck']
    start(page, deck)
    page.wait_for_selector('.gaps')
    # 1. En tête de séance, cinq trous numérotés, rien à écouter avant la fin.
    assert page.locator('.gaps .gap.num').count() == 5 and page.locator('.gaps img.sceneimg').count() == 0, page.inner_text('.gaps')      # pas d'image avant les trous : elle soufflerait les mots
    assert page.locator('[data-action=scene-listen]').count() == 0
    assert 'Retrouve ses 5 mots' in page.inner_text('.gaps').replace('\u00a0', ' ')
    page.screenshot(path=f'{out}/st-1-proposition.png')
    # 2. « Plus tard » : la séance continue ; plus proposée aujourd'hui.
    page.click('[data-action=gap-later]'); page.wait_for_timeout(200)
    assert not page.locator('.gaps').count()
    page.click('[data-action=quit]'); page.wait_for_timeout(200)
    start(page, deck)
    assert not page.locator('.gaps').count(), 'remise à plus tard : pas deux fois le même jour'
    page.click('[data-action=quit]'); page.wait_for_timeout(200)
    # Le lendemain (on efface « Plus tard »).
    page.evaluate(f"(() => {{ const P = {S}.progress['{deck}']; delete P._scenes.later; }})()")
    start(page, deck); page.wait_for_selector('.gaps')
    page.click('[data-action=gap-start]'); page.wait_for_selector('form[data-submit=gap]')
    assert page.locator('.gaps .scenetext .gap.cur').count() == 1 and page.locator('.gaps img.sceneimg').count() == 0 and page.locator('.gaps .gapline .gap.cur').count() == 1
    line = page.inner_text('.gaps .gapline')
    assert 'enlève sa veste' in line and not line.startswith('C’est samedi') and line.rstrip().endswith('.'), line      # la phrase du trou, seule
    box_line, box_field = page.locator('.gapline').bounding_box(), page.locator('input[name=answer]').bounding_box()
    assert box_field['y'] - (box_line['y'] + box_line['height']) < 80, 'la phrase est juste au-dessus du champ'
    gaps = page.evaluate(f"{STEP}.gaps.map(g => ({{ id: g.id, answer: g.act.answer, word: window.__pachynapse.state.session.deck.byId[g.id].word }}))")
    page.screenshot(path=f'{out}/st-2-trou.png')
    # 3a. Trou 1 juste.
    page.fill('input[name=answer]', gaps[0]['answer']); page.keyboard.press('Enter'); page.wait_for_selector('.gapfb.ok')
    assert 'Oui' in page.inner_text('.gapfb')
    page.click('[data-action=gap-next]'); page.wait_for_selector('form[data-submit=gap]')
    # 3b. Trou 2 : une lettre d'écart, puis la forme de la fiche (« avoir soif »).
    g2 = gaps[1]['answer']; page.fill('input[name=answer]', g2[:-1] + ('x' if g2[-1] != 'x' else 'y')); page.keyboard.press('Enter'); page.wait_for_selector('#againline')
    page.screenshot(path=f'{out}/st-3-second-essai.png')
    page.fill('input[name=answer]', gaps[1]['word'].lower()); page.keyboard.press('Enter'); page.wait_for_selector('.gapfb.ok')
    assert 'second essai' in page.inner_text('.gapfb')
    page.click('[data-action=gap-next]'); page.wait_for_selector('form[data-submit=gap]')
    # 3c. Trou 3 : « Je ne sais pas encore » : la bonne forme, la fiche, « Continuer » retenu.
    page.click('[data-action=gap-skip]'); page.wait_for_selector('.gapfb.ko')
    fb = page.inner_text('.gapfb')
    assert gaps[2]['answer'] in fb and 'revient plus loin' in fb, fb
    assert page.locator('[data-action=gap-next][aria-disabled=true]').count() == 1, 'retenu deux secondes'
    page.screenshot(path=f'{out}/st-4-erreur.png')
    page.locator('[data-action=gap-next]').dispatch_event('click'); page.wait_for_timeout(100)      # toucher immédiat (Playwright attendrait la fin de l'animation)
    assert page.locator('.gapfb.ko').count() == 1, 'le toucher réflexe ne passe pas'
    page.wait_for_timeout(2100); page.click('[data-action=gap-next]'); page.wait_for_selector('form[data-submit=gap]')
    # 3d. Trous 4 et 5 justes. « commande » apparaît deux fois dans la scène 1 ? Non : un seul passage. Le masquage est testé au moteur.
    for k in (3, 4):
        page.fill('input[name=answer]', gaps[k]['answer']); page.keyboard.press('Enter'); page.wait_for_selector('.gapfb.ok')
        page.click('[data-action=gap-next]'); page.wait_for_timeout(100)
    # 5. Fin : texte entier, compte, écoute.
    page.wait_for_selector('[data-action=gap-end]')
    t = page.inner_text('.gaps')
    assert 'du premier coup : 3 sur 5' in t.replace(' ', ' '), t
    assert page.locator('.gaps mark.gapok').count() == 4 and page.locator('.gaps mark.gapko').count() == 1
    assert page.locator('[data-action=scene-listen]').count() == 1 and page.locator('.gaps img.sceneimg').count() == 1, 'l’image revient à la fin, avec le texte entier'
    page.screenshot(path=f'{out}/st-5-fin.png')
    # 4. Calendrier : les cinq mots révisés aujourd'hui ; mot raté en boîte 1, revenu dans la file ; personne dans le troupeau.
    st = page.evaluate(f"""(() => {{ const s = {S}.session, P = s.progress, t0 = new Date().setHours(0,0,0,0);
      return {{ today: {info['ids']}.map(id => P[id].fsrs.last_review >= t0), boxes: {info['ids']}.map(id => P[id].box), queued: s.queue.filter(i => i.kind === 'quiz').map(i => [i.id, !!i.retry]), gaps: P._scenes.gaps || [] }}; }})()""")
    assert all(st['today']), st
    miss = gaps[2]['id']
    assert st['boxes'][info['ids'].index(miss)] == 1 and max(st['boxes']) <= 3, st
    assert [miss, True] in st['queued'], 'le mot raté revient'
    assert not any(q[0] == gaps[0]['id'] and not q[1] for q in st['queued']), 'plus de question du jour pour un mot fait en trou'
    assert info['scene'] in st['gaps']
    page.click('[data-action=gap-end]'); page.wait_for_timeout(200)
    assert not page.locator('.gaps').count()
    page.wait_for_timeout(400); page.reload(); page.wait_for_selector('.deck')
    done = page.evaluate(f"({S}.progress['{deck}']._scenes || {{}}).gaps || []")
    assert info['scene'] in done, 'faite, même après rechargement'
    assert not errs, errs
    b.close()
print('ERREURS CONSOLE: aucune')
print('parcours « Scène à trous » réussi')
