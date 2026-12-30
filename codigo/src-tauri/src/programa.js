/* window.programa para Tauri: la misma forma que puente.cjs, así la página no sabe en cuál está. */
(() => {
  if (window.top !== window || location.origin !== 'http://tauri.localhost') return;
  const URL_ = 'http://programa.localhost/', abre = r => { const x = JSON.parse(r); if (x.error !== undefined) throw new Error(x.error); return x.valor; };
  const directo = (canal, ...a) => { const x = new XMLHttpRequest(); x.open('POST', URL_ + canal, false); x.send(JSON.stringify(a)); return abre(x.responseText); };
  const pedir = async (canal, ...a) => abre(await (await fetch(URL_ + canal, { method: 'POST', body: JSON.stringify(a) })).text());
  /* Rust no acepta medio emoji suelto, que puede quedar al recortar un texto. */
  const entero = v => typeof v === 'string' && /\\ud[89a-f]/i.test(v) ? JSON.stringify(JSON.parse(v), (_, x) => typeof x === 'string' ? x.toWellFormed() : x) : v;
  const aBase64 = b => { b = new Uint8Array(b.buffer ?? b); let s = ''; for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768)); return btoa(s); };
  const oyentes = { estado: [], inactiva: [] };
  Object.defineProperty(window, '__avisar', { value: (que, x) => oyentes[que].forEach(f => f(x)) });
  const P = { alCambiarEstado: f => { oyentes.estado.push(f); }, alQuedarInactiva: f => { oyentes.inactiva.push(f); },
    escribir: (c, v) => directo('escribir', c, v === null ? null : entero(String(v))),
    guardar: (n, c) => pedir('guardar', n, typeof c === 'string' ? c : { base64: aBase64(c) }),
    imprimir: async () => {
      /* Sin esto WebView2 pone arriba y abajo su fecha y su dirección. Es el mismo pie que lleva el PDF. */
      const pie = new CSSStyleSheet(), nada = ['top-left', 'top-center', 'top-right', 'bottom-left', 'bottom-right'].map(x => `@${x}{content:""}`).join('');
      pie.replaceSync(`@page{${nada}@bottom-center{content:"Pacientes de Yaydeling  |  Página " counter(page) " de " counter(pages);font:9px Segoe UI;color:#555}}`);
      document.adoptedStyleSheets = [...document.adoptedStyleSheets, pie];
      addEventListener('afterprint', () => { document.adoptedStyleSheets = document.adoptedStyleSheets.filter(x => x !== pie); }, { once: true });
      window.print(); return { nombre: '', error: '' };
    } };
  for (const c of ['leer', 'historial', 'borrados', 'dias', 'deDia', 'estado', 'tema', 'seguridad', 'bloquear']) P[c] = (...a) => directo(c, ...a);
  for (const c of ['pdf', 'abrir', 'cifrar', 'descifrar', 'cambiarFrase', 'recordar', 'protegerUSB', 'elegirCarpeta', 'respaldar', 'abrirCarpeta', 'cerrar']) P[c] = (...a) => pedir(c, ...a);
  Object.defineProperty(window, 'programa', { value: Object.freeze(P) });
})();
