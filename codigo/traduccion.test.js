/* Todo texto T`...` de la página tiene su portugués, con los mismos huecos, y pt.js no guarda textos que ya nadie usa. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import pt from './src/pt.js';

export function claves(texto) {
  const hay = new Set();
  const mirar = s => {
    for (let i = 0; i < s.length; i++) {
      if (!s.startsWith('T`', i) || /[\w$]/.test(s[i - 1] ?? '')) continue;
      let j = i + 2, k = '', h = 0;
      while (s[j] !== '`') {
        if (s.startsWith('${', j)) {
          const a = j + 2; let n = 1; j = a;
          while (n) { if (s[j] === '{') n++; else if (s[j] === '}') n--; j++; }
          mirar(s.slice(a, j - 1)); k += `{${h++}}`;
        } else k += s[j++];
      }
      hay.add(k); i = j;
    }
  };
  mirar(texto); return hay;
}
const usadas = new Set();
for (const f of readdirSync('src')) if (/\.(svelte|js|ts)$/.test(f) && !['pt.js', 'idioma.js'].includes(f)) for (const k of claves(readFileSync('src/' + f, 'utf8').replace(/<style>[\s\S]*/, ''))) usadas.add(k);

test('cada texto tiene su portugués', () => assert.deepEqual([...usadas].filter(k => !(k in pt)), []));
test('las traducciones conservan los huecos', () => assert.deepEqual(Object.keys(pt).filter(k => String(k.match(/\{\d+\}/g)?.sort()) !== String(pt[k].match(/\{\d+\}/g)?.sort())), []));
test('no quedan traducciones sin uso', () => assert.deepEqual(Object.keys(pt).filter(k => !usadas.has(k)), []));
