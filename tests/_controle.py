# Outils communs aux parcours qui lisent le contrôle du paquet.
#
# Le contrôle n'est plus un bloc replié sous chaque paquet de « Mes paquets » : c'est une page entière, ouverte par le bouton
# « Contrôle du paquet » du paquet (S.view === 'audit'). Ces outils ouvrent la page du BON paquet et y lisent les constats,
# rangement par rangement. Au passage, ils vérifient que les pastilles de « Mes paquets » et les titres de la page disent les
# mêmes nombres : un parcours qui lit un constat vérifie donc aussi cette jonction.
import re

ST = 'window.__pachynapse.state'
GROUPS = ('fix', 'check', 'tip')
flat = lambda x: re.sub(r'\s+', ' ', re.sub(r'[  ]', ' ', (x or '').replace('’', "'"))).strip()

def ligne(page, name):
    """La ligne du paquet nommé dans « Mes paquets » (accueil de l'espace enseignant)."""
    page.wait_for_selector('.tdeck')
    i = page.evaluate(f"n => {ST}.decks.findIndex(d => d.name === n)", name); assert i >= 0, f'paquet « {name} » absent'
    row = page.locator('.tdeck').nth(i); assert flat(row.locator('b').first.inner_text()) == flat(name), (name, row.inner_text())
    return row

def pastilles(page, name):
    """Les trois nombres écrits sous le paquet dans « Mes paquets » ; une pastille à zéro n'est pas affichée."""
    row = ligne(page, name); out = {}
    for k in GROUPS:
        chip = row.locator(f'.ctsum .ctchip.{k}'); out[k] = int(re.match(r'\d+', flat(chip.inner_text())).group()) if chip.count() else 0
    assert (row.locator('.ctsum .meta').count() == 1) == (sum(out.values()) == 0), 'sans aucun constat, et seulement alors : « Rien à signaler. »'
    return out

def titres(page):
    """Les trois nombres écrits dans les titres des rangements de la page du contrôle."""
    return {k: int(re.search(r'(\d+)$', flat(page.locator(f'.ctsec h2 .ctchip.{k}').inner_text())).group(1)) for k in GROUPS}

def controle(page, name):
    """Depuis l'accueil enseignant : ouvre la page du contrôle du paquet nommé, tous volets dépliés. Renvoie ses trois nombres."""
    n = pastilles(page, name); ligne(page, name).locator('[data-action=audit]').click(); page.wait_for_selector('.ctsec')
    assert page.evaluate(f"[{ST}.view, {ST}.decks.find(d => d.id === {ST}.auditId)?.name]") == ['audit', name]
    assert page.locator('.ctsec').count() == 3 and name in flat(page.inner_text('#app .lead'))
    page.evaluate("document.querySelectorAll('#app details').forEach(d => { d.open = true; })"); page.wait_for_timeout(150)
    assert titres(page) == n, f'« Mes paquets » dit {n}, la page du contrôle dit {titres(page)}'
    return n

def blocs(page, group=None):
    """Les constats de la page ouverte (un bloc par constat), ou ceux d'un seul rangement : 'fix', 'check' ou 'tip'."""
    sec = page.locator('.ctsec', has=page.locator(f'h2 .ctchip.{group}')) if group else page.locator('.ctsec')
    return sec.locator('.ctblock')

def constats(page, group=None):
    """Le texte de chaque constat : son titre, ce qu'il faut faire, ses lignes, ses fiches."""
    return [flat(x) for x in blocs(page, group).all_inner_texts()]

def retour(page):
    """De la page du contrôle à « Mes paquets »."""
    page.click('#app > button.link[data-action=teacher]'); page.wait_for_selector('.tdeck')
    assert page.evaluate(f"{ST}.view") == 'teacher'

def editeur(page, name):
    """Depuis l'accueil enseignant : ouvre la liste des fiches du paquet nommé."""
    ligne(page, name).locator('[data-action=edit]').click(); page.wait_for_selector('.cardlist')
