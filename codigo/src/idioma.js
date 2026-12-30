import pt from './pt.js';
/* Español o portugués. T`Alta de ${nombre}` busca «Alta de {0}» en pt.js; si faltara, sale en español. */
const w = globalThis.window;
const guardado = () => { try { return w.programa ? w.programa.leer('idioma') : w.localStorage.getItem('pacientes-idioma'); } catch { return null; } };
export let idioma = guardado() || (/^pt/i.test(w?.navigator?.language ?? '') ? 'pt' : 'es');
export const ponerIdioma = i => { idioma = i; };
export const LOC = () => idioma === 'pt' ? 'pt-BR' : 'es';
if (w?.document) w.document.documentElement.lang = LOC();
export function T(partes, ...datos) {
  const clave = partes.reduce((s, x, i) => s + `{${i - 1}}` + x);
  return (idioma === 'pt' && pt[clave] || clave).replace(/\{(\d+)\}/g, (_, i) => datos[i]);
}
/* Guarda el idioma y vuelve a cargar la página ya en él. */
export function elegirIdioma(i) {
  if (i === idioma) return;
  try { w.programa ? w.programa.escribir('idioma', i) : w.localStorage.setItem('pacientes-idioma', i); } catch { return; }
  w.location.reload();
}
