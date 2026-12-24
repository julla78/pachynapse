// Pachynapse — lecture d'une liste de mots dans un fichier Excel (.xlsx) ou un tableau en texte, sans bibliothèque (24 décembre 2026).
// Seules les valeurs des cellules sont lues : ni formule, ni macro, ni lien. Ce fichier ne contient que des calculs.
import { unzip } from './zip.js';
export const XL = { rows: 6000, cols: 30, cell: 500, sheets: 12, file: 12e6 };
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const unxml = s => s.replace(/&(?:#x([0-9a-f]{1,6})|#(\d{1,7})|(\w+));/gi, (m, h, d, n) => { if (n) return Object.hasOwn(ENT, n) ? ENT[n] : m; const c = h ? parseInt(h, 16) : +d; return c > 31 && c < 0x110000 ? String.fromCodePoint(c) : ' '; });
const tidy = s => unxml(s).replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, XL.cell);
const texts = xml => { let out = ''; for (const m of xml.replace(/<rPh\b[\s\S]*?<\/rPh>/g, '').matchAll(/<t(?:\s[^>]*)?>([^<]*)<\/t>/g)) out += m[1]; return tidy(out); };
const colOf = ref => { let n = 0; for (const ch of (/^[A-Z]{1,3}/.exec(ref) || [''])[0]) n = n * 26 + ch.charCodeAt(0) - 64; return n - 1; };
export function sheetRows(xml, shared) {
  const rows = [];
  for (const r of xml.matchAll(/<row\b[^>]*?(?:\/>|>([\s\S]*?)<\/row>)/g)) {
    if (rows.length >= XL.rows) break;
    const row = []; let next = 0;
    for (const c of (r[1] || '').matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const ref = /\br="([A-Z]+)\d+"/.exec(c[1]), i = ref ? colOf(ref[1]) : next, type = (/\bt="(\w+)"/.exec(c[1]) || [])[1]; next = i + 1;
      if (i < 0 || i >= XL.cols) continue;
      const v = (/<v>([^<]*)<\/v>/.exec(c[2] || '') || [])[1];
      row[i] = type === 's' ? shared[+v] || '' : type === 'inlineStr' ? texts(c[2] || '') : v === undefined || type === 'e' ? '' : tidy(v);
    }
    if (row.some(Boolean)) rows.push(Array.from(row, x => x || ''));
  }
  return rows;
}
export async function readXlsx(buffer) {
  const files = new Map((await unzip(buffer, { left: 120e6 })).map(f => [f.name, f.blob])), text = async n => (files.has(n) ? files.get(n).text() : '');
  const shared = []; for (const m of (await text('xl/sharedStrings.xml')).matchAll(/<si\b[^>]*?(?:\/>|>([\s\S]*?)<\/si>)/g)) shared.push(texts(m[1] || ''));
  const rel = new Map([...(await text('xl/_rels/workbook.xml.rels')).matchAll(/<Relationship\b([^>]*)>/g)].map(m => [(/\bId="([^"]+)"/.exec(m[1]) || [])[1], (/\bTarget="([^"]+)"/.exec(m[1]) || [])[1]]));
  const out = [];
  for (const m of [...(await text('xl/workbook.xml')).matchAll(/<sheet\b([^>]*)>/g)].slice(0, XL.sheets)) {
    const target = rel.get((/\br:id="([^"]+)"/.exec(m[1]) || [])[1]) || ''; if (!target) continue;
    const rows = sheetRows(await text(target.startsWith('/') ? target.slice(1) : 'xl/' + target.replace(/^\.\//, '')), shared);
    if (rows.length > 1) out.push({ name: tidy((/\bname="([^"]*)"/.exec(m[1]) || [])[1] || ''), rows });
  }
  if (!out.length) throw new Error('empty'); return out;
}
// Tableau en texte (.csv) : le séparateur est celui qui coupe le plus la première ligne.
export function readCsv(text) {
  const src = String(text).replace(/^\ufeff/, ''), line = src.split(/\r?\n/)[0], sep = [';', '\t', ','].sort((a, b) => line.split(b).length - line.split(a).length)[0];
  const rows = [[]]; let cur = '', q = false;
  for (let i = 0; i < src.length && rows.length <= XL.rows; i++) {
    const ch = src[i];
    if (q) { if (ch === '"') { if (src[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; }
    else if (ch === '"' && !cur) q = true;
    else if (ch === sep || ch === '\n') { rows.at(-1).push(tidy(cur)); cur = ''; if (ch === '\n') rows.push([]); }
    else if (ch !== '\r') cur += ch;
  }
  rows.at(-1).push(tidy(cur)); return [{ name: '', rows: rows.filter(r => r.some(Boolean)).map(r => r.slice(0, XL.cols)) }];
}
// Ce que chaque colonne contient, d'après son titre ; l'enseignant corrige à l'écran.
const HEAD = { word: /^(?:item|mots?\b|words?\b|term|expression|vocabulaire|palabra)/i, level: /cecrl?|cefr|^niveau|^level|^nivel|mcer/i, list: /^(?:liste|list|unit[ée]?|chapitre|chapter|lista|unidad)$/i, def: /d[ée]finition|definici|^sens$|meaning/i };
export function guessCols(rows) {
  const head = rows[0] || [], out = {}; for (const k of Object.keys(HEAD)) out[k] = head.findIndex(h => HEAD[k].test(String(h).trim()));
  out.header = Object.values(out).some(i => i >= 0); if (out.word < 0) out.word = 0; return out;
}
export const bestSheet = sheets => sheets.map((s, i) => ({ i, v: (HEAD.word.test(s.rows[0].find(h => HEAD.word.test(h)) || '') ? 1e6 : 0) + s.rows.length })).sort((a, b) => b.v - a.v)[0].i;
// « sb » et « sth » s'écrivent en toutes lettres : c'est ce que l'appli comprend dans une fiche.
export const fullWord = w => String(w || '').replace(/\bsb\b\.?/gi, 'someone').replace(/\bsth\b\.?/gi, 'something').replace(/\s+/g, ' ').trim();
export function pickRows(rows, cols, { level = '', list = '', max = 500 } = {}) {
  const seen = new Set(), out = [];
  for (const r of rows.slice(cols.header ? 1 : 0)) {
    const word = fullWord(r[cols.word]).slice(0, 120), key = word.toLowerCase(); if (!word || seen.has(key)) continue;
    if (level && cols.level >= 0 && String(r[cols.level] || '').trim().toUpperCase() !== level) continue;
    if (list && cols.list >= 0 && String(r[cols.list] || '').trim() !== list) continue;
    seen.add(key); out.push({ word, def: cols.def >= 0 ? String(r[cols.def] || '').slice(0, 400) : '' }); if (out.length >= max) break;
  }
  return out;
}
export const valuesOf = (rows, cols, k, level = '') => [...new Set(rows.slice(cols.header ? 1 : 0).filter(r => !level || cols.level < 0 || String(r[cols.level] || '').trim().toUpperCase() === level).map(r => String(r[cols[k]] || '').trim()).filter(Boolean))].slice(0, 400);

// ---------- Définitions trop proches d'un ouvrage ----------
// Les définitions du fichier ne sont JAMAIS envoyées à l'IA. Elles restent sur l'appareil, pour comparer : une fiche dont la définition
// reprend la même suite de mots, ou presque tous les mêmes mots, est signalée. Repère pratique, pas un avis juridique.
const SMALL = new Set('a an the to of or and in on at for with by from is are be that which who it as not very un une des le la les de du et ou qui que en pour avec par est el los las una y o con es al del se'.split(' '));
const toks = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\([^)]*\)/g, ' ').match(/[\p{L}\p{N}]+/gu) || [];
export function tooClose(mine, source) {
  const a = toks(mine), b = toks(source); if (a.length < 3 || b.length < 3) return false;
  if (a.join(' ') === b.join(' ')) return true;
  let run = 0, full = 0, prev = new Array(b.length + 1).fill(0);
  for (const x of a) { const cur = new Array(b.length + 1).fill(0); b.forEach((y, j) => { if (x === y) { cur[j + 1] = prev[j] + 1; if (cur[j + 1] > run) { run = cur[j + 1]; full = b.slice(j + 1 - run, j + 1).filter(z => !SMALL.has(z)).length; } } }); prev = cur; }
  if (run >= 6 || (run >= 5 && full >= 2) || (run >= 4 && run >= 0.7 * Math.min(a.length, b.length))) return true;
  const A = new Set(a.filter(x => !SMALL.has(x))), B = new Set(b.filter(x => !SMALL.has(x))); if (A.size < 3 || B.size < 3) return false;
  const both = [...A].filter(x => B.has(x)).length; return both / (A.size + B.size - both) >= 0.6;
}
export const copied = (cards, src) => { const defs = (src || []).map(x => x.def).filter(Boolean); return cards.filter(c => c.definition && defs.some(d => tooClose(c.definition, d))); };
