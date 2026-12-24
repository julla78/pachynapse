# Lot « Objectif, délai, mélange » (24 décembre 2026) : python3 tests/nv_test.py <url de index.html> <dossier de captures>
#   Étudiant : délai choisi pour un paquet sans jours, puis positionnement et plan ; sens dans sa langue en A1 et A2 ; révision mélangée,
#   chaque réponse dans son paquet. Enseignant : liste tirée d'un fichier Excel, objectif, définitions trop proches, scènes reliées.
import sys, json, io, zipfile
from playwright.sync_api import sync_playwright
url, out = sys.argv[1], sys.argv[2]; S = 'window.__pachynapse.state'; teacher = url.replace('index.html', 'enseignant.html')
def deck(name, level, words): return {'pachynapse': 1, 'name': name, 'lang': 'en', 'level': level, 'cards': [{'word': 'a ' + w, 'definition': f'thing number {i} for the {w[::-1]}', 'translations': {'fr': f'sens {w}'}, 'pos': 'nom', 'examples': [f'I can see a [{w}] near the old window today.', f'Where is my [{w}] this morning?']} for i, w in enumerate(words)]}
A = deck('Maison', 'A2', 'desk chair lamp shelf mirror carpet drawer pillow blanket'.split()); B = deck('Ville', 'B1', 'street bridge tower market station museum corner square garden'.split())
def xlsx(rows):
    b = io.BytesIO(); z = zipfile.ZipFile(b, 'w', zipfile.ZIP_DEFLATED); cell = lambda r, c, v: f'<c r="{chr(65 + c)}{r + 1}" t="inlineStr"><is><t>{v}</t></is></c>'
    z.writestr('xl/workbook.xml', '<workbook><sheets><sheet name="Mots" sheetId="1" r:id="rId1"/></sheets></workbook>'); z.writestr('xl/_rels/workbook.xml.rels', '<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/></Relationships>')
    z.writestr('xl/worksheets/sheet1.xml', '<worksheet><sheetData>' + ''.join(f'<row r="{r + 1}">' + ''.join(cell(r, c, v) for c, v in enumerate(row)) + '</row>' for r, row in enumerate(rows)) + '</sheetData></worksheet>'); z.close(); return b.getvalue()
with sync_playwright() as p:
    b = p.chromium.launch(); errs = []
    def new(u, w=390): c = b.new_context(viewport={'width': w, 'height': 844}, locale='fr-FR'); pg = c.new_page(); pg.on('pageerror', lambda e: errs.append(str(e))); pg.goto(u); return pg
    page = new(url); page.wait_for_selector('.deck')
    def give(d): page.set_input_files('input[data-file=packet]', {'name': 'x.json', 'mimeType': 'application/json', 'buffer': json.dumps(d).encode()}); page.wait_for_timeout(500)
    card = lambda n: page.locator('.deck', has_text=n)
    give(A); give(B)
    # ---- délai
    card('Maison').locator('[data-action=start]').click(); page.wait_for_selector('[data-action=delay-go]'); page.screenshot(path=f'{out}/nv-delai.png', full_page=True)
    assert page.evaluate(f"{S}.delay.n") == 4 and page.is_disabled('[data-action=delay-step][data-v="-1"]'); page.click('[data-action=delay-step][data-v="1"]'); page.click('[data-action=delay-step][data-v="1"]'); page.click('[data-action=delay-go]')
    page.wait_for_selector('.placelist'); assert page.evaluate(f"{S}.decks.find(d => d.name === 'Maison').days") == 6; page.click('[data-action=place-skip]'); page.wait_for_selector('[data-action=pace]')
    page.reload(); page.wait_for_selector('.deck'); give(A); assert page.evaluate(f"{S}.decks.find(d => d.name === 'Maison').days") == 6, 'même fichier rouvert : le délai reste'
    card('Ville').locator('[data-action=start]').click(); page.click('[data-action=delay-free]'); page.wait_for_selector('.intro, .study'); page.click('[data-action=quit]'); page.wait_for_selector('.deck'); assert page.locator('[data-action=mix]').count() == 0
    # ---- mélange, et sens dans la langue de l'étudiant
    page.evaluate(f"(() => {{ const s = {S}, t = Date.now() - 9 * 864e5; for (const n of ['Maison', 'Ville']) {{ const d = s.decks.find(x => x.name === n), P = s.progress[d.id]; for (const c of d.cards.slice(0, 4)) P[c.id] = {{ seen: true, box: 3, born: t, lastOk: true, fsrs: {{ state: 2, stability: 5, difficulty: 5, due: Date.now() - 864e5, last_review: t, reps: 2, lapses: 0 }} }}; }} s.view = 'home'; window.__pachynapse.rerender(); }})()")
    page.click('[data-action=mix]'); page.wait_for_selector('.mixlist'); assert page.locator('.mixlist [aria-pressed=true]').count() == 2; page.screenshot(path=f'{out}/nv-melange.png', full_page=True); page.click('[data-action=mix-go]'); page.wait_for_selector('.study')
    ids = page.evaluate(f"{S}.session.queue.map(i => i.id[0]).concat({S}.step.card.id[0])"); assert set(ids) == {'0', '1'} and len(ids) == 8, ids
    assert page.evaluate(f"{S}.session.deck.level") == 'A2'
    for _ in range(40):
        if page.locator('.done').count(): break
        page.evaluate(f"(() => {{ const f = {S}.feedback; if (f && f.holdUntil) f.holdUntil = 0; document.querySelector('.hold[aria-disabled]')?.removeAttribute('aria-disabled'); }})()")
        if page.locator('.feedback [data-action=felt]').count(): page.locator('[data-action=felt]').first.click()
        elif page.locator('[data-action=next]').count(): page.locator('[data-action=next]').first.click()
        elif page.locator('[data-action=reveal]').count(): page.click('[data-action=reveal]')
        elif page.locator('.option').count(): page.locator('.option', has_text=page.evaluate(f"{S}.step.activity.answer")).first.click()
        elif page.locator('form[data-submit=typed]').count(): page.fill('input[name=answer]', page.evaluate(f"{S}.step.activity.accepted[0]")); page.locator('input[name=answer]').press('Enter')
        else: page.locator('[data-action=skip], [data-action=reveal-self], [data-action=self], [data-action=cant-listen]').first.click()
        page.wait_for_timeout(60)
    page.wait_for_selector('.done'); page.screenshot(path=f'{out}/nv-melange-fin.png', full_page=True); page.click('.done [data-action=home]')
    n = page.evaluate(f"['Maison', 'Ville'].map(n => {{ const s = {S}, d = s.decks.find(x => x.name === n); return d.cards.slice(0, 4).filter(c => s.progress[d.id][c.id].fsrs.due > Date.now()).length; }})"); assert n == [4, 4], n
    page.wait_for_timeout(300); page.reload(); page.wait_for_selector('.deck'); n2 = page.evaluate(f"['Maison', 'Ville'].map(n => {{ const s = {S}, d = s.decks.find(x => x.name === n); return d.cards.slice(0, 4).filter(c => s.progress[d.id][c.id].fsrs.due > Date.now()).length; }})"); assert n2 == [4, 4], 'enregistré dans chaque paquet'
    page.evaluate(f"(() => {{ {S}.progress[{S}.decks.find(d => d.name === 'Maison').id] = {{ _free: {{ on: 1 }} }}; {S}.decks.find(d => d.name === 'Maison').days = undefined; window.__pachynapse.rerender(); }})()"); card('Maison').locator('[data-action=start]').click(); page.wait_for_selector('.intro')
    assert page.locator('.intro .def').first.inner_text().startswith('sens '), 'A2 : la traduction d’abord'; page.click('[data-action=quit]')
    page.click('details.settings summary'); page.click('[data-key=sense][data-value=target]'); page.evaluate(f"(() => {{ {S}.progress[{S}.decks.find(d => d.name === 'Maison').id] = {{ _free: {{ on: 1 }} }}; window.__pachynapse.rerender(); }})()"); card('Maison').locator('[data-action=start]').click(); page.wait_for_selector('.intro .def'); assert 'Thing number' in page.locator('.intro .def').first.inner_text(), 'réglage : la définition d’abord'
    # ---- enseignant
    page = new(teacher, 900); page.click('[data-action=tuto-start]'); rows = [['Item', 'Définition (EN)', 'Exemple', 'Niveau CECRL']] + [[f'pull sb no{i}', f'a very precise manual wording number{i} about pulling people', 'SECRET', 'B2' if i % 2 else 'C1'] for i in range(12)]
    page.set_input_files('[data-file=tulist]', {'name': 'liste.xlsx', 'mimeType': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'buffer': xlsx(rows)}); page.wait_for_selector('.xlbox'); page.select_option('[data-xl=flevel]', 'B2'); page.click('[data-action=tu-xluse]')
    W = page.input_value('[data-tu=words]').split('\n'); assert len(W) == 6 and W[0] == 'pull someone no1', W
    page.select_option('[data-tu=lang]', 'en'); page.fill('[data-tu=topic]', 'Pull'); page.click('[data-action=tu-done]'); page.fill('[data-tu=goal]', 'tirer quelqu’un de l’embarras'); page.select_option('[data-tu=kind]', 'acts'); page.click('[data-action=tu-done]')
    pr = page.locator('pre[data-prompt=cards]').text_content(); assert 'tirer quelqu’un de l’embarras' in pr and 'ACTES DE PAROLE' in pr and 'manual wording' not in pr and 'SECRET' not in pr and '"scenes"' not in pr, 'les définitions du fichier ne partent jamais'
    page.click('[data-action=tu-goto][data-v="3"]')
    ans = {'pachynapse': 1, 'name': 'x', 'lang': 'en', 'level': 'B2', 'cards': [{'word': 'to ' + w, 'definition': (f'a very precise manual wording number{2 * i + 1} about pulling' if i == 0 else f'my own idea {i} of what it is'), 'pos': 'verbe', 'examples': [f'We [{w.replace("someone", "them")}] today.', 'x']} for i, w in enumerate(W)]}
    page.evaluate("t => { const x = document.querySelector('[data-tupaste]'), d = new DataTransfer(); d.setData('text/plain', t); x.dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true })); }", json.dumps(ans)); page.wait_for_selector('.tugot'); page.click('.tuacts [data-action=tu-done]')
    page.wait_for_selector('.tudefs'); assert page.locator('.tudefs .chip').count() == 1; page.fill('[data-tudefs]', json.dumps({'definitions': [{'word': 'to ' + W[0], 'definition': 'to help a friend out of trouble'}]})); page.click('[data-action=tu-defs]'); page.wait_for_selector('.tudefs', state='detached')
    page.click('[data-action=tu-done]'); page.click('[data-action=tu-done]'); page.fill('[data-scpaste]', '```json\n' + json.dumps({'scenes': ['Tom is late again and his boss is very angry with him today, so we [pull someone no1] before lunch and then we go home by [zorglub] <img id=pwn src=x> together.']}) + '\n```'); page.click('[data-action=tu-scread]'); page.wait_for_selector('[data-sclost]')
    assert page.locator('#pwn').count() == 0 and page.locator('[data-sclost]').count() == 1; page.screenshot(path=f'{out}/nv-scenes.png', full_page=True); page.select_option('[data-sclost="0"]', '-'); page.wait_for_selector('[data-sclost]', state='detached'); assert 'zorglub' in page.evaluate(f"{S}.decks.at(-1).scenes[0]") and '[zorglub]' not in page.evaluate(f"{S}.decks.at(-1).scenes[0]")
    # ---- niveau des mots : rien n'est vérifié en B2 ; en A2, les mots difficiles sont soulignés, sur les deux écrans
    page.wait_for_selector('[data-lv] p'); assert 'B2' in page.locator('[data-lv]').inner_text() and page.locator('.lvw').count() == 0
    page.evaluate(f"(() => {{ const d = {S}.decks.at(-1); d.level = 'A2'; window.__pachynapse.rerender(); }})()")
    page.evaluate(f"document.querySelector('[data-action=edit-scenes]').click()"); page.locator('textarea[name=scene]').first.evaluate("x => { x.value = x.value.replace('Tom is late again', 'Tom is late again and he hindered the traffic'); }"); page.locator('[data-submit=scenes] .primary').click()
    page.wait_for_selector('[data-lv] .sethint'); assert 'hindered (?)' in page.locator('[data-lv]').first.inner_text(), page.locator('[data-lv]').first.inner_text(); page.locator('.scenes-edit').screenshot(path=f'{out}/nv-niveau-editeur.png')
    page.evaluate(f"(() => {{ {S}.view = 'tuto'; window.__pachynapse.rerender(); }})()"); page.wait_for_selector('.lvw'); assert 'hindered' in page.locator('.lvw').all_inner_texts() and page.evaluate("!document.querySelector('.lvbox').innerHTML.includes('<img')"); page.locator('.lvbox').screenshot(path=f'{out}/nv-niveau.png')
    page.click('[data-action=tu-goto][data-v="1"]'); assert page.input_value('[data-tu=topic]') == 'Pull'
    assert not errs, errs; b.close()
print('objectif, délai, mélange : ok')
