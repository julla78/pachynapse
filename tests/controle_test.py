# Parcours « Contrôle du paquet » : les trois rangements, les doutes (« Vu », « Annuler », « Tout marquer comme vu »),
# « C'est voulu » et « Remettre ce conseil », la recherche, le retour au même endroit après l'enregistrement d'une fiche,
# le rechargement, l'export, le clavier, puis un paquet hostile de deux mille fiches.
#   python3 tests/controle_test.py <url de enseignant.html> <dossier de captures>
import sys, re, json, time
from playwright.sync_api import sync_playwright

url, out = sys.argv[1], sys.argv[2]
S = 'window.__pachynapse.state'
flat = lambda x: re.sub(r'\s+', ' ', re.sub(r'[  ]', ' ', (x or '').replace('’', "'"))).strip()

# Paquet d'essai inventé pour ce parcours (atelier de réparation de vélos) : deux doutes, une paire de même traduction, une
# paire de définitions presque identiques, un mot piège qui reprend une autre fiche, une fiche sans phrase d'exemple.
def card(word, definition, tr, ex, traps, **more):
    return {'word': word, 'pos': 'nom', 'definition': definition, 'translations': {'fr': tr}, 'examples': ex, 'situation': 'You are at a bike repair workshop.', 'distractors': traps, **more}
CARDS = [
    card('a puncture', 'A small hole in a tyre that lets the air out.', 'une crevaison', ['I got a [puncture] on the way to work.', 'She fixed the [puncture] in ten minutes.'], ['a scratch', 'a crack', 'a dent'], doubt='I am not sure « a puncture » is used in the United States.'),
    card('a flat tyre', 'A wheel cover with no air left inside.', 'un pneu à plat', ['He walked home with a [flat tyre].', 'A [flat tyre] made me late.'], ['a full tank', 'a low seat', 'a dead battery']),
    card('a spanner', 'In Britain, a metal tool with a fixed opening, used on a nut.', 'une clé plate', ['Pass me the [spanner], please.', 'This [spanner] is too small.'], ['a hammer', 'a saw', 'a drill']),
    card('a wrench', 'The American name of a hand tool that grips a bolt.', 'une clé plate', ['He keeps a [wrench] in his bag.', 'The [wrench] slipped off.'], ['a hammer', 'a saw', 'a drill']),
    card('a brake pad', 'The small piece that presses on the wheel to slow the bike.', 'une plaquette de frein', ['The [brake pad] is worn out.', 'We changed the front [brake pad].'], ['a light', 'a lock', 'a basket']),
    card('a brake block', 'The small piece that presses on the wheel to slow the bike down.', 'un patin de frein', ['This [brake block] is too hard.', 'A new [brake block] costs very little.'], ['a light', 'a lock', 'a basket']),
    card('a saddle', 'The part of a bicycle where the rider sits.', 'une selle', ['My [saddle] is too low.', 'He raised the [saddle] a little.'], ['a pedal', 'a wheel', 'a frame']),
    card('a chain', 'The metal loop that carries the force from the pedals to the back wheel.', 'une chaîne', ['The [chain] came off again.', 'Oil the [chain] once a month.'], ['a loose saddle', 'a rope', 'a belt']),
    card('a pump', 'The hand machine that pushes air into a tyre.', 'une pompe', [], ['a bottle', 'a bag', 'a box']),
    card('a bell', 'The small metal thing you ring to warn people on the path.', 'une sonnette', ['Ring your [bell] before the bridge.', 'My [bell] is broken.'], ['a horn', 'a whistle', 'a drum'], doubt='I am not sure the second example sounds natural.'),
    card('a café stop', 'A short break for a drink in the middle of a long ride.', 'une pause café', ['We planned a [café stop] at noon.', 'The [café stop] was the best part.'], ['a red light', 'a short cut', 'a steep hill']),
]
PACK = json.dumps({'pachynapse': 1, 'name': 'Atelier vélo', 'lang': 'en', 'level': 'B2', 'grid': '3x3', 'cards': CARDS})
# Paquet hostile : deux mille fiches, deux cents paires de même traduction, du code dans les mots et les doutes, identifiants réservés.
BAD = '<img src=x onerror="window.__pwn=1">'
def bad(i):
    c = {'id': ['__proto__', 'constructor', 'prototype'][i] if i < 3 else 'k%d' % i, 'word': 'mot %d %s' % (i, BAD if i % 50 == 0 else ''), 'pos': 'nom', 'definition': 'Chose numéro %d du grand inventaire %s' % (i, BAD if i == 7 else ''),
         'translations': {'fr': 'traduction %d' % (i // 2 if i < 400 else i)}, 'examples': ['Voici le [mot %d].' % i], 'distractors': [BAD, 'x%d' % i, 'y%d' % i]}
    if i % 100 == 0: c['doubt'] = 'Doute ' + BAD
    return c
HOSTILE = json.dumps({'pachynapse': 1, 'name': 'Hostile ' + BAD, 'lang': 'en', 'level': 'B2', 'ok': ['__proto__', 'tr:__proto__:constructor', 42], 'doubtsSeen': 99999, 'cards': [bad(i) for i in range(2000)]})

with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    ctx = b.new_context(viewport={'width': 1200, 'height': 900}, locale='fr-FR', accept_downloads=True); ctx.add_init_script(__import__('_outils').AUTO_WORD); page = ctx.new_page()
    errs = []; page.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None); page.on('pageerror', lambda e: errs.append(str(e)))
    deck = lambda name: f"{S}.decks.find(d => d.name.startsWith({json.dumps(name)}))"
    def shot(name, full=True):      # deux largeurs, taille réelle ; rien ne dépasse sur un téléphone
        page.screenshot(path=f'{out}/{name}-1200.png', full_page=full)
        y = page.evaluate('window.scrollY'); page.set_viewport_size({'width': 390, 'height': 844}); page.wait_for_timeout(120)
        wide = page.evaluate('document.documentElement.scrollWidth'); assert wide <= 390, f'{name} : la page dépasse sur téléphone ({wide}) ' + str(page.evaluate("[...document.querySelectorAll('body *')].filter(e => e.scrollWidth > e.clientWidth + 1 && e.clientWidth > 0).slice(0, 6).map(e => e.tagName + '.' + e.className + ':' + (e.textContent || '').slice(0, 30))"))
        page.screenshot(path=f'{out}/{name}-390.png', full_page=full)
        page.set_viewport_size({'width': 1200, 'height': 900}); page.wait_for_timeout(120); page.evaluate(f'window.scrollTo(0, {y})')
    def bring(text):
        page.goto(url); page.wait_for_selector('form[data-submit=import]', state='attached')
        assert not page.is_visible('form[data-submit=import]'), 'l’import est replié sur l’accueil de l’espace enseignant'
        page.click('details.tfold.import > summary'); page.wait_for_selector('form[data-submit=import]')      # déplié comme le fait l'enseignant
        page.evaluate("document.querySelectorAll('form[data-submit=import] details').forEach(d => { d.open = true; })")
        page.fill('form[data-submit=import] textarea[name=text]', text); page.click('form[data-submit=import] button.primary')
        for _ in range(600):      # la politique de sécurité de la page interdit l'attente par évaluation répétée : on interroge depuis ici
            if page.evaluate(f"!!({S}.notice && !document.querySelector('form[data-submit=import]'))"): break
            page.wait_for_timeout(100)
        page.click('[data-action=teacher]'); page.wait_for_selector('.tdeck')
    def open_audit(name):
        row = page.locator('.tdeck', has_text=name); row.locator('[data-action=audit]').click(); page.wait_for_selector('.ctsec')
    chips = lambda: [flat(x) for x in page.locator('.ctsec > h2 .ctchip').all_inner_texts()]
    active = lambda: page.evaluate("(() => { const a = document.activeElement; return { tag: a.tagName, action: a.dataset.action || '', row: a.closest('[data-row]')?.dataset.row || '', id: a.id }; })()")
    block = lambda key: page.locator(f'.ctblock:has(h3[data-fh={key}])')

    # 1. Import par la page enseignant ; les trois pastilles et le bouton remplacent l'ancien bloc.
    bring(PACK)
    row = page.locator('.tdeck', has_text='Atelier vélo'); sums = [flat(x) for x in row.locator('.ctchip').all_inner_texts()]
    assert sums[:2] == ['1 à corriger', '2 à vérifier'] and re.fullmatch(r'\d+ conseils?', sums[2]), sums
    tips = int(sums[2].split()[0]); assert flat(row.locator('[data-action=audit]').inner_text()) == 'Contrôle du paquet'
    assert page.locator('details.audit').count() == 0
    row.scroll_into_view_if_needed(); row.screenshot(path=f'{out}/controle-0-pastilles-1200.png')
    # 2. La page : titre (qui reçoit le clavier), ligne du paquet, trois rangements dans l'ordre, avec leurs nombres.
    open_audit('Atelier vélo')
    assert flat(page.inner_text('h1')) == 'Contrôle du paquet' and active()['tag'] == 'H1'
    assert flat(page.inner_text('.lead')) == 'Atelier vélo · Anglais · B2 · 11 fiches', page.inner_text('.lead')
    assert flat(page.locator('button.link').first.inner_text()) == '← Mes paquets'
    assert chips() == ['À corriger · 1', 'À vérifier · 2', f'Conseils · {tips}'], chips()
    leads = [flat(x) for x in page.locator('.ctsec > h2 + .meta').all_inner_texts()]
    assert leads == ["À régler avant de donner ton paquet à tes étudiants. Rien à changer ? Clique sur « Je laisse tel quel ».", "Ton IA n'est pas sûre que ces fiches soient justes.", "Facultatifs. Un conseil ne s'applique pas ? Clique sur « Je laisse tel quel »."], leads
    fix = block('auNoExample'); assert flat(fix.locator('h3').inner_text()) == "Phrase d'exemple manquante · 1 fiche" and flat(fix.locator('.ctrow b').inner_text()) == 'a pump'
    assert "Ouvre la fiche et ajoute des phrases d'exemple" in flat(fix.inner_text()), 'jamais de constat sans action'
    for key, title in [('auTwinDef', 'Définitions trop proches · 1 paire'), ('auTwinTr', 'Même traduction · 1 paire'), ('auTrapEcho', 'Mot piège qui reprend une autre fiche · 1 paire')]:
        assert flat(block(key).locator('h3').inner_text()) == title, (key, block(key).locator('h3').inner_text())
    assert [flat(x) for x in block('auTwinDef').locator('.cttwo b').all_inner_texts()] == ['a brake pad', 'a brake block']
    assert [flat(x) for x in block('auTwinTr').locator('.cttwo b').all_inner_texts()] == ['a spanner', 'a wrench'] and 'une clé plate' in block('auTwinTr').inner_text()
    assert 'Mot piège : « a loose saddle »' in flat(block('auTrapEcho').inner_text())
    assert flat(block('auTwinDef').locator('.ctex').inner_text()).startswith('Exemple. Pour « recruter »') and flat(block('auTwinTr').locator('.ctex').inner_text()) == 'Exemple. « une franchise (au Royaume-Uni) » et « une franchise (aux États-Unis) ».'
    assert 'undefined' not in page.inner_text('#app') and not re.search(r'\b(ct|au)[A-Z]\w+', page.inner_text('#app')), 'ni « undefined » ni clé de texte brute'
    shot('controle-1-page')
    # 3. Les doutes : tableau complet, « Vu » sans ouvrir la fiche, la ligne reste avec « Annuler ».
    D = block('auDoubt'); assert flat(D.locator('h3').inner_text()) == 'Doutes de ton IA' and [flat(x) for x in D.locator('thead th').all_inner_texts()] == ['Fiche', 'Ce que dit ton IA', 'Ta vérification']
    assert D.locator('tbody tr').count() == 2 and flat(D.locator('.ctcount').inner_text()) == '0 sur 2 vérifiés' and D.locator('.ctcount').get_attribute('role') == 'status'
    r1 = D.locator('tbody tr', has_text='a puncture'); r1.locator('[data-action=ct-seen]').click(); page.wait_for_timeout(100)
    r1 = D.locator('tbody tr', has_text='a puncture'); assert 'seen' in r1.get_attribute('class') and [flat(x) for x in r1.locator('.ctacts > *').all_inner_texts()] == ['Vu', 'Annuler'] and 'United States' in r1.inner_text()
    assert flat(D.locator('.ctcount').inner_text()) == '1 sur 2 vérifiés' and page.evaluate(f"{deck('Atelier')}.cards[0].doubt") is None and chips()[1] == 'À vérifier · 1'
    assert active()['action'] == 'ct-unseen' and active()['row'].startswith('auDoubt|'), active()
    r1.locator('[data-action=ct-unseen]').click(); page.wait_for_timeout(100)
    assert flat(D.locator('.ctcount').inner_text()) == '0 sur 2 vérifiés' and 'United States' in page.evaluate(f"{deck('Atelier')}.cards[0].doubt") and chips()[1] == 'À vérifier · 2'
    D.locator('tbody tr', has_text='a puncture').locator('[data-action=ct-seen]').click(); page.wait_for_timeout(100)
    D.scroll_into_view_if_needed(); shot('controle-2-doutes', full=False)
    # 4. Ouvrir une fiche qui porte un doute, enregistrer sans y toucher : le doute reste. « Annuler » dans la fiche ramène aussi au contrôle.
    r2 = D.locator('tbody tr', has_text='a bell'); r2.locator('[data-action=ct-open]').click(); page.wait_for_selector('form[data-submit=card]')
    assert active()['tag'] == 'H1' and flat(page.locator('button.link').first.inner_text()) == '← Contrôle du paquet'
    page.click('form[data-submit=card] button.primary'); page.wait_for_selector('.ctsec')
    assert 'sounds natural' in page.evaluate(f"{deck('Atelier')}.cards[9].doubt") and flat(block('auDoubt').locator('.ctcount').inner_text()) == '1 sur 2 vérifiés'
    assert 'solved' not in (block('auDoubt').locator('tbody tr', has_text='a bell').get_attribute('class') or '')
    block('auDoubt').locator('tbody tr', has_text='a bell').locator('[data-action=ct-open]').click(); page.wait_for_selector('form[data-submit=card]')
    page.locator('form[data-submit=card] [data-action=ct-back]').click(); page.wait_for_selector('.ctsec'); assert page.locator('.ctmsg').count() == 0 and active()['row'].startswith('auDoubt|')
    # 5. « C'est voulu » : la paire sort du conseil, le choix est rangé dans le paquet ; « Remettre ce conseil » la fait revenir.
    block('auTwinTr').locator('[data-action=ct-ok]').click(); page.wait_for_timeout(100)
    assert block('auTwinTr').count() == 0 and chips()[2] == f'Conseils · {tips - 1}' and len(page.evaluate(f"{deck('Atelier')}.ok")) == 1
    ig = page.locator('details.ctignored'); assert flat(ig.locator('summary').inner_text()) == 'Laissés tels quels (1)' and not ig.evaluate('e => e.open')
    ig.locator('summary').click(); assert flat(ig.locator('[data-action=ct-unok]').inner_text()) == 'Remettre dans la liste' and 'a spanner' in ig.inner_text()
    ig.locator('[data-action=ct-unok]').click(); page.wait_for_timeout(100)
    assert block('auTwinTr').count() == 1 and page.locator('details.ctignored').count() == 0 and page.evaluate(f"{deck('Atelier')}.ok") is None and chips()[2] == f'Conseils · {tips}'
    assert active()['row'].startswith('p|tr:'), active()
    # « Je laisse tel quel » sur la fiche d'un constat ordinaire (19 décembre 2026) : elle sort du constat, va dans « Laissés tels
    # quels », et revient avec « Remettre dans la liste ».
    k = page.locator('[data-action=ct-keep]').first; assert flat(k.inner_text()) == 'Je laisse tel quel'
    before = page.locator('[data-action=ct-keep]').count(); k.click(); page.wait_for_timeout(150)
    assert page.locator('[data-action=ct-keep]').count() == before - 1 and len(page.evaluate(f"{deck('Atelier')}.ok")) == 1
    page.locator('details.ctignored summary').first.click(); page.locator('details.ctignored [data-action=ct-unok]').first.click(); page.wait_for_timeout(150)
    assert page.locator('[data-action=ct-keep]').count() == before and page.evaluate(f"{deck('Atelier')}.ok") is None
    # Au clavier : « C'est voulu » avec la touche Entrée ; le clavier repart du titre du conseil, pas du haut de la page.
    block('auTwinTr').locator('[data-action=ct-ok]').focus(); page.keyboard.press('Enter'); page.wait_for_timeout(100)
    assert len(page.evaluate(f"{deck('Atelier')}.ok")) == 1 and active()['tag'] == 'SUMMARY', active()
    # 6. Chercher une fiche : sans accent, avec accent, en majuscules ; le champ garde le clavier, la page n'est pas redessinée.
    page.evaluate("document.querySelector('h1').dataset.mark = '1'")
    page.click('#ct-q'); page.keyboard.type('cafe'); page.wait_for_timeout(100)
    res = page.locator('#ct-res .ctrow'); assert res.count() == 1 and flat(res.locator('b').inner_text()) == 'a café stop' and active()['id'] == 'ct-q'
    assert page.evaluate("document.querySelector('h1').dataset.mark") == '1', 'la page entière n’est pas redessinée pendant la saisie'
    page.fill('#ct-q', 'CAFÉ'); assert page.locator('#ct-res .ctrow').count() == 1
    page.fill('#ct-q', 'zzz'); assert flat(page.inner_text('#ct-res')) == 'Aucune fiche trouvée.'
    page.fill('#ct-q', 'pump'); assert flat(page.locator('#ct-res .ctrow .meta').inner_text()).startswith('1 à corriger'), page.inner_text('#ct-res')
    page.fill('#ct-q', 'a '); assert page.locator('#ct-res .ctrow').count() == 8, 'huit résultats au plus'
    page.fill('#ct-q', 'brake pad'); left_before = flat(page.locator('#ct-res .ctrow .meta').inner_text())
    # 7. Ouvrir la fiche depuis un conseil, la corriger, enregistrer : retour au même endroit, « Fiche enregistrée », « Réglé à l'instant ».
    pr = block('auTwinDef').locator('.ctpair'); btn = pr.locator('[data-action=ct-open]').first; btn.scroll_into_view_if_needed(); page.mouse.wheel(0, 120); page.wait_for_timeout(100)
    assert flat(btn.inner_text()) == 'Ouvrir la 1re fiche'
    top0 = pr.evaluate("e => { const t = e.getBoundingClientRect().top; e.querySelector('[data-action=ct-open]').click(); return t; }"); page.wait_for_selector('form[data-submit=card]')      # mesure et clic dans le même geste : rien ne défile entre les deux
    assert page.input_value('form[data-submit=card] input[name=word]') == 'a brake pad'
    page.fill('form[data-submit=card] textarea[name=definition]', 'On a disc brake, the thin part that wears out and is replaced.'); page.click('form[data-submit=card] button.primary'); page.wait_for_selector('.ctsec')
    msg = page.locator('.ctmsg'); assert flat(msg.inner_text()) == 'Fiche enregistrée. Te revoilà au même endroit du contrôle.' and msg.get_attribute('role') == 'status' and msg.is_visible()
    pr = page.locator('.ctpair.solved'); assert pr.count() == 1 and [flat(x) for x in pr.locator('.row > *').all_inner_texts()] == ["Réglé à l'instant", 'Revoir la fiche'] and 'a brake pad' in pr.inner_text()
    top1 = pr.evaluate('e => e.getBoundingClientRect().top'); assert abs(top1 - top0) <= 2, (top0, top1)
    assert active()['row'].startswith('p|def:') and page.input_value('#ct-q') == 'brake pad', active()
    assert flat(block('auTwinDef').locator('h3').inner_text()) == 'Définitions trop proches', block('auTwinDef').locator('h3').inner_text()
    assert chips()[2] == f'Conseils · {tips - 2}', chips()
    left_after = flat(page.locator('#ct-res .ctrow .meta').inner_text()); assert left_after != left_before or 'conseil' in left_after, (left_before, left_after)
    shot('controle-3-retour', full=False)
    # 8. Rechargement : les doutes vus, le compteur et le conseil écarté sont gardés ; « Réglé à l'instant » ne vaut que pour la visite.
    page.goto('about:blank'); page.goto(url); page.wait_for_selector('.tdeck'); open_audit('Atelier vélo')
    assert flat(block('auDoubt').locator('.ctcount').inner_text()) == '1 sur 2 vérifiés' and block('auDoubt').locator('tbody tr').count() == 1
    assert flat(page.locator('details.ctignored summary').inner_text()) == 'Laissés tels quels (1)' and page.locator('.solved').count() == 0 and block('auTwinDef').count() == 0
    # « Tout marquer comme vu » : en deux temps, dans la page ; un double-clic ne suffit pas.
    D = block('auDoubt'); assert 'Tu as déjà tout vérifié avec ton IA ?' in flat(D.locator('.ctall').inner_text())
    D.locator('[data-action=ct-all]').click(); assert flat(D.locator('.ctall b').inner_text()) == 'Effacer les doutes restants (1) ?'
    D.locator('[data-action=ct-all-yes]').click(); page.wait_for_timeout(50); assert flat(block('auDoubt').locator('.ctcount').inner_text()) == '1 sur 2 vérifiés', 'trop tôt : rien'
    page.wait_for_timeout(900); block('auDoubt').locator('[data-action=ct-all-yes]').click(); page.wait_for_timeout(100)
    assert flat(block('auDoubt').locator('.ctcount').inner_text()) == '2 sur 2 vérifiés' and chips()[1] == 'À vérifier · 0' and block('auDoubt').locator('.ctall').count() == 0
    assert page.evaluate(f"{deck('Atelier')}.cards.filter(c => c.doubt).length") == 0 and block('auDoubt').locator('tr.seen [data-action=ct-unseen]').count() == 1
    # 9. Export : le fichier des étudiants porte « ok », jamais les doutes ni le compteur.
    page.click('button.link >> nth=0'); page.wait_for_selector('.tdeck')
    with page.expect_download() as dl: page.locator('.tdeck', has_text='Atelier vélo').locator('[data-action=export]').click()
    text = open(dl.value.path(), encoding='utf-8').read(); data = json.loads(text)
    assert isinstance(data.get('ok'), list) and len(data['ok']) == 1 and data['ok'][0].startswith('tr:'), data.get('ok')
    assert 'doubt' not in text and 'doubtsSeen' not in text and len(data['cards']) == 11
    # 10. Paquet hostile : rien ne s'exécute, les identifiants réservés ne cassent rien, la page s'affiche en moins de deux secondes.
    bring(HOSTILE); row = page.locator('.tdeck', has_text='Hostile')
    t0 = time.time(); row.locator('[data-action=audit]').click(); page.wait_for_selector('.ctsec'); page.evaluate('document.body.offsetHeight'); spent = time.time() - t0
    assert spent < 2, f'page affichée en {spent:.2f} s'
    assert flat(page.inner_text('h1 + .lead')).endswith('· Anglais · B2 · 2000 fiches'), page.inner_text('h1 + .lead')
    assert page.evaluate('window.__pwn') is None and page.locator('#app img').count() == 0 and '<img src=x' in page.inner_text('h1 + .lead')
    assert page.evaluate(f"{deck('Hostile')}.doubtsSeen") is None and page.evaluate(f"{deck('Hostile')}.ok") is None, 'un fichier ne pose ni compteur ni conseil écarté forgé'
    n = page.locator('.ctpair').count(); assert n >= 8 and page.locator('[data-action=ct-ok]').count() >= 190, (n, page.locator('[data-action=ct-ok]').count())
    assert block('auDoubt').locator('tbody tr').count() == 20, 'tableau des doutes : toutes les lignes'
    page.locator('[data-action=ct-ok]').first.click(); page.wait_for_timeout(300); block('auDoubt').locator('[data-action=ct-seen]').first.click(); page.wait_for_timeout(300)
    page.fill('#ct-q', 'mot 0 <img'); assert page.locator('#ct-res .ctrow').count() == 1
    assert page.evaluate('window.__pwn') is None and page.locator('#app img').count() == 0
    shot('controle-4-hostile', full=False)
    assert not errs, errs
    b.close()
print(f'controle_test : ok (conseils du paquet d’essai : {tips} ; page hostile en {spent:.2f} s)')
