// Pachynapse — découpage d'une planche d'images en cases. Calcul pur, sans page ni canevas : il se teste dans le moteur.
//
// Une planche est une seule image, coupée en colonnes et en rangées. Découper en parts égales ne suffit pas (essai du
// 12 décembre 2026, trois planches de deux IA) : une IA laisse une marge autour de la page, une autre décale sa grille de
// quelques pixels, et chaque case gardait alors un liseré blanc ou un morceau de la case voisine. On cherche donc les
// marges réelles : les bandes de la couleur du fond de la page (blanc, ou transparent) qui traversent toute l'image.
// Quand on ne les trouve pas (cases collées, dessin qui déborde), on revient aux parts égales, rognées de 4 % par côté.

export const EDGE = 0.04;
const NEAR = 18;        // écart de couleur toléré, par canal : le blanc d'un JPEG n'est jamais tout à fait blanc
const FULL = 0.96;      // part d'une ligne ou d'une colonne qui doit être du fond pour compter comme une marge
const REACH = 0.18;     // une marge est cherchée à moins de 18 % d'une case de sa place théorique

// Couleur du fond : la valeur médiane des pixels du bord de l'image, canal par canal (transparence comprise).
function background(px, W, H) {
  const ch = [[], [], [], []], step = Math.max(1, Math.floor((W + H) / 400));
  const take = (x, y) => { const i = (y * W + x) * 4; for (let k = 0; k < 4; k++) ch[k].push(px[i + k]); };
  for (let x = 0; x < W; x += step) { take(x, 0); take(x, H - 1); }
  for (let y = 0; y < H; y += step) { take(0, y); take(W - 1, y); }
  return ch.map(v => v.sort((a, b) => a - b)[v.length >> 1]);
}

// Suites de lignes (ou de colonnes) faites presque entièrement de fond : [[début, fin], …], bornes comprises.
function bands(px, W, H, bg, across) {
  const len = across ? H : W, other = across ? W : H, step = Math.max(1, Math.floor(other / 300)), out = [];
  let start = -1;
  for (let a = 0; a < len; a++) {
    let near = 0, n = 0;
    for (let b = 0; b < other; b += step) {
      const i = (across ? a * W + b : b * W + a) * 4; n++;
      // Un pixel transparent est du fond quelle que soit sa couleur.
      if ((bg[3] < 16 && px[i + 3] < 16) || (Math.abs(px[i] - bg[0]) <= NEAR && Math.abs(px[i + 1] - bg[1]) <= NEAR && Math.abs(px[i + 2] - bg[2]) <= NEAR && Math.abs(px[i + 3] - bg[3]) <= NEAR)) near++;
    }
    const full = near >= FULL * n;
    if (full && start < 0) start = a;
    if (!full && start >= 0) { out.push([start, a - 1]); start = -1; }
  }
  if (start >= 0) out.push([start, len - 1]);
  return out;
}

// Les cases le long d'un axe : [[début, fin], …] en pixels, bornes comprises, et `found` quand une marge au moins a été trouvée.
function spans(runs, len, n) {
  const cell = len / n, lines = [];
  for (let i = 0; i <= n; i++) {
    const at = i * cell;
    // La marge qui touche la place théorique de cette ligne, ou la plus proche à portée.
    const hit = runs.filter(([a, b]) => b >= at - REACH * cell && a <= at + REACH * cell).sort((p, q) => Math.abs((p[0] + p[1]) / 2 - at) - Math.abs((q[0] + q[1]) / 2 - at))[0];
    lines.push(hit || null);
  }
  const found = lines.slice(1, n).some(Boolean) || (n === 1 && lines.some(Boolean));
  const out = [];
  for (let i = 0; i < n; i++) {
    const nominal = [Math.round(i * cell + EDGE * cell), Math.round((i + 1) * cell - EDGE * cell) - 1];
    let a = lines[i] ? lines[i][1] + 1 : Math.round(i * cell), b = lines[i + 1] ? lines[i + 1][0] - 1 : Math.round((i + 1) * cell) - 1;
    // Une rangée entière de cases vides se confond avec ses marges : la bande trouvée est alors bien plus large qu'une marge.
    // On garde les parts égales pour cette case (elle est vide, ou la grille n'a pas été comprise).
    const w = b - a + 1;
    if (!found || w < 0.6 * cell || w > 1.25 * cell) [a, b] = nominal;
    else if (!lines[i] || !lines[i + 1]) { if (!lines[i]) a = nominal[0]; if (!lines[i + 1]) b = nominal[1]; }
    out.push([Math.max(0, a), Math.min(len - 1, b)]);
  }
  return { cells: out, found };
}

// Où couper : pour une image de W × H pixels (px : RGBA, 4 octets par pixel) et une grille de cols × rows cases,
// renvoie { xs, ys, found } : les bornes de chaque colonne et de chaque rangée. Entrées bornées : jamais d'exception.
export function gridCells(px, W, H, cols, rows) {
  cols = Math.min(20, Math.max(1, cols | 0)); rows = Math.min(20, Math.max(1, rows | 0));
  const even = (len, n) => Array.from({ length: n }, (_, i) => [Math.round(i * len / n + EDGE * len / n), Math.max(Math.round(i * len / n + EDGE * len / n), Math.round((i + 1) * len / n - EDGE * len / n) - 1)]);
  if (!(W > 0 && H > 0) || !px || px.length < W * H * 4 || W < cols * 8 || H < rows * 8) return { xs: even(Math.max(1, W | 0), cols), ys: even(Math.max(1, H | 0), rows), found: false };
  const bg = background(px, W, H), X = spans(bands(px, W, H, bg, false), W, cols), Y = spans(bands(px, W, H, bg, true), H, rows);
  // Les deux axes ensemble : une grille trouvée dans un sens seulement est suspecte, on revient aux parts égales partout.
  if (!X.found || !Y.found) return { xs: even(W, cols), ys: even(H, rows), found: false };
  return { xs: X.cells, ys: Y.cells, found: true };
}
