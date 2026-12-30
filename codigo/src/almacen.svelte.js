import { proteger } from './proteccion.js';
import { T, LOC } from './idioma.js';
import { leer, listaNueva, hoy, ahora, diasEntre } from './logica.js';
import { marcarToma, nombreTrat } from './clinica.ts';
const LLAVE = 'pacientes-internados-v2';
/* En el programa instalado la lista vive en su base de datos; en la página suelta, en el navegador. */
export const programa = window.programa || null;
const disco = programa ? { getItem: c => programa.leer(c), setItem: (c, v) => programa.escribir(c, v), removeItem: c => programa.escribir(c, null) }
  : { getItem: c => localStorage.getItem(c), setItem: (c, v) => localStorage.setItem(c, v), removeItem: c => localStorage.removeItem(c) };
const NOESCRIBE = programa ? T`la laptop no dejó escribir en el disco.` : T`el navegador no dejó escribir en el disco.`;
export const e = $state({ datos: listaNueva(), hoy: hoy(), ahora: ahora(), cerrada: false, seguridad: { cifrada: false, abierta: true, sola: false, llavero: false }, roto: '', aviso: null, archivo: '', archivoError: '', archivoHora: '', cifrada: false, admiteCifrado: false, antes: null, borrados: [], hoja: '', recuperada: '', puedeArchivo: !!programa || !!window.showSaveFilePicker });
let archivo = null, cola = Promise.resolve(), reloj;

export function avisar(texto, deshacer) { e.aviso = { texto, deshacer }; contar(); }
export const pausar = () => clearTimeout(reloj);
export function contar() { clearTimeout(reloj); reloj = setTimeout(() => { e.aviso = null; }, e.aviso?.deshacer ? 12000 : 5000); }

/* Parte siempre de lo último guardado, así dos ventanas no se pisan. Lanza si no quedó escrito. */
export function guardar(cambio) {
  if (e.roto) throw new Error(e.roto);
  const escrito = disco.getItem(LLAVE);
  const d = escrito === null ? $state.snapshot(e.datos) : leer(escrito);
  cambio(d);
  const texto = JSON.stringify(d);
  try { disco.setItem(LLAVE, texto); } catch { throw new Error(T`No se pudo guardar: ` + NOESCRIBE); }
  e.datos = d; respaldar();
}
export function intentar(cambio, texto, deshacer) {
  try { guardar(cambio); if (texto) avisar(texto, deshacer && (() => intentar(deshacer, T`Deshecho.`))); return true; }
  catch (x) { avisar(x.message); return false; }
}
const buscar = (d, id) => { const p = d.pacientes.find(x => x.id === id); if (!p) throw new Error(T`Este paciente se borró en otra ventana.`); return p; };
const CAMBIO = T`No se deshizo: ese dato cambió después.`;
/* Deshacer solo actúa si lo escrito sigue igual: nunca borra un cambio posterior. */
export function cambiar(id, campos, texto, atras) {
  return intentar(d => Object.assign(buscar(d, id), campos), texto, atras && (d => {
    const p = buscar(d, id);
    if (Object.keys(campos).some(c => JSON.stringify(p[c] ?? false) !== JSON.stringify(campos[c]))) throw new Error(CAMBIO);
    Object.assign(p, atras);
  }));
}
/* Da o quita una toma del horario. Deshacer solo si nadie la cambió después. */
export function tomar(p, t, k) {
  const { id } = p, tid = t.id, dada = d => !!buscar(d, id).tratamientos?.find(x => x.id === tid)?.tomas.some(x => x.k === k), antes = t.tomas.some(x => x.k === k);
  const pasar = de => d => { if (dada(d) !== de) throw new Error(CAMBIO); const q = buscar(d, id); Object.assign(q, marcarToma(q, tid, k)); };
  return intentar(pasar(antes), antes ? T`Se quitó la toma de las ${k.slice(11)} de ${p.nombre}.` : T`${nombreTrat(t)} dado a ${p.nombre}, toma de las ${k.slice(11)}.`, pasar(!antes));
}
/* Camas, agenda y pases: listas que van junto a la de pacientes. */
export const cambiarLista = (clave, fn, texto) => {
  let antes, despues;
  return intentar(d => { antes = d[clave]; d[clave] = fn(structuredClone(antes ?? [])); despues = JSON.stringify(d[clave]); }, texto, d => {
    if (JSON.stringify(d[clave]) !== despues) throw new Error(CAMBIO); if (antes === undefined) delete d[clave]; else d[clave] = antes;
  });
};
/* Cierra la base con su contraseña. Antes se guarda lo que esté a medias, como al cerrar la ventana. */
export function bloquear() { dispatchEvent(new Event('pagehide')); if (programa?.bloquear()) location.reload(); }
/* `fn` recibe los medicamentos recién leídos del disco y devuelve cómo quedan. */
export function cambiarMeds(id, fn, texto) {
  let antes, despues;
  return intentar(d => { const p = buscar(d, id); antes = p.medicamento; p.medicamento = despues = fn(antes); }, texto, d => {
    const p = buscar(d, id); if (p.medicamento !== despues) throw new Error(CAMBIO); p.medicamento = antes;
  });
}
export function crear(p, texto, alDeshacer) {
  const igual = JSON.stringify(p);
  return intentar(d => { d.pacientes.push(p); }, texto, d => {
    const q = d.pacientes.find(x => x.id === p.id);
    if (q && JSON.stringify(q) !== igual) throw new Error(CAMBIO);
    d.pacientes = d.pacientes.filter(x => x.id !== p.id); alDeshacer();
  });
}

/* Rescates y borradores: aparte de la lista, nunca van en las copias. */
const ANTES = 'pacientes-antes', DANADA = 'pacientes-danada', BORRADO = 'pacientes-borrado', BORRADORES = 'pacientes-borradores';
const objeto = llave => { try { const x = JSON.parse(disco.getItem(llave)); return x && typeof x === 'object' ? x : null; } catch { return null; } };
export function mirarRescates() {
  const a = objeto(ANTES);
  if (programa) { try { e.borrados = programa.borrados(); } catch { e.borrados = []; } }
  else {
    const b = objeto(BORRADO), vale = b && diasEntre(b.cuando.slice(0, 10), hoy()) <= 30;
    if (b && !vale) disco.removeItem(BORRADO);
    e.borrados = vale && !e.datos.pacientes.some(p => p.id === b.paciente.id) ? [b] : [];
  }
  try { e.antes = a && { cuando: a.cuando, datos: leer(JSON.stringify(a.datos)) }; } catch { e.antes = null; }
}
export function borrarPaciente(p) {
  const copia = $state.snapshot(p);
  if (!programa) try { disco.setItem(BORRADO, JSON.stringify({ cuando: new Date().toISOString(), paciente: copia })); } catch { avisar(T`No se borró: ` + NOESCRIBE); return false; }
  apuntar(b => { delete b.med?.[copia.id]; delete b.evo?.[copia.id]; });
  return intentar(d => { d.pacientes = d.pacientes.filter(x => x.id !== copia.id); }, T`${copia.nombre} se borró. ${programa ? T`Se puede recuperar` : T`Queda 30 días`} en Copias.`, d => { if (!d.pacientes.some(x => x.id === copia.id)) d.pacientes.push(copia); });
}
export function recuperarBorrado(b) {
  const p = $state.snapshot(b.paciente);
  if (!intentar(d => { if (!d.pacientes.some(x => x.id === p.id)) d.pacientes.push(p); }, T`${p.nombre} está de vuelta.`)) return false;
  if (!programa) disco.removeItem(BORRADO);
  mirarRescates(); return true;
}
export const borradores = () => objeto(BORRADORES) || {};
export function apuntar(fn) { try { const b = borradores(); fn(b); disco.setItem(BORRADORES, JSON.stringify(b)); } catch { /* el borrador sigue en pantalla */ } }

/* Respaldo automático en un archivo que elige ella */
function base(modo, accion) {
  return new Promise((bien, mal) => {
    const r = indexedDB.open('pacientes-internados', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('ajustes');
    r.onerror = () => mal(r.error);
    r.onsuccess = () => {
      const t = r.result.transaction('ajustes', modo), p = accion(t.objectStore('ajustes'));
      t.oncomplete = () => { bien(p.result); r.result.close(); };
      t.onerror = () => mal(t.error);
    };
  });
}
function respaldar() {
  if (!archivo) return;
  cola = cola.then(async () => {
    try {
      if (await archivo.queryPermission({ mode: 'readwrite' }) !== 'granted') throw 0;
      const w = await archivo.createWritable();
      await w.write(JSON.stringify(e.datos)); await w.close(); e.archivoError = ''; e.archivoHora = new Date().toLocaleTimeString(LOC(), { hour: '2-digit', minute: '2-digit' });
    } catch { e.archivoError = T`El respaldo automático no se está actualizando. La lista sí está guardada en el navegador.`; }
  });
}
/* Devuelve el error, o '' si fue bien o ella canceló. */
export async function elegirArchivo() {
  if (programa) { ponerEstado(await programa.elegirCarpeta()); return ''; }
  if (!e.datos.pacientes.length) return T`Primero anota un paciente o restaura tu copia.`;
  try {
    const h = await showSaveFilePicker({ suggestedName: `respaldo-pacientes-${hoy()}.json`, types: [{ description: T`Respaldo de pacientes`, accept: { 'application/json': ['.json'] } }] });
    archivo = h; e.archivo = h.name; respaldar();
    await base('readwrite', s => s.put(h, 'archivo'));
    return '';
  } catch (x) { return x.name === 'AbortError' ? '' : T`No se pudo activar el respaldo automático.`; }
}
export const ponerEstado = x => { e.cifrada = x.cifrada; e.admiteCifrado = x.admiteCifrado; e.archivo = x.carpeta; e.archivoError = x.error; e.archivoHora = x.hora; };
export async function reconectar() {
  if (programa) { ponerEstado(await programa.respaldar()); return; }
  try { await archivo?.requestPermission({ mode: 'readwrite' }); } catch { /* lo informa respaldar */ }
  respaldar();
}
/* Guarda un archivo donde ella elija. Devuelve { nombre, error, bajada }. Sin nombre ni error: ella canceló. */
export async function guardarArchivo(nombre, contenido, tipo, dicho) {
  if (programa) return programa.guardar(nombre, contenido);
  let destino = null;
  if (window.showSaveFilePicker) {
    try { destino = await showSaveFilePicker({ suggestedName: nombre, types: [{ description: dicho, accept: { [tipo]: [nombre.slice(nombre.lastIndexOf('.'))] } }] }); }
    catch (x) { if (x.name === 'AbortError') return { nombre: '', error: '' }; }
  }
  if (destino) {
    try { const w = await destino.createWritable(); await w.write(contenido); await w.close(); return { nombre: destino.name, error: '' }; }
    catch { return { nombre: '', error: T`No se pudo guardar ahí. Si el archivo está abierto, ciérralo, o prueba en otra carpeta.` }; }
  }
  const a = document.createElement('a'), url = URL.createObjectURL(new Blob([contenido], { type: tipo }));
  a.href = url; a.download = nombre; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000);
  return { nombre, error: '', bajada: true };
}
/* La fecha de la copia se apunta solo cuando el archivo quedó cerrado. */
export async function guardarCopia(password) {
  const contenido = JSON.stringify({ ...$state.snapshot(e.datos), ultimaCopia: hoy(), copiaHecha: new Date().toISOString() });
  const r = await guardarArchivo(`copia-pacientes-${hoy()}${password?'-aes':''}.json`, password ? await proteger(contenido,password) : contenido, 'application/json', T`Copia de pacientes`);
  if (r.error || !r.nombre) return r;
  try { guardar(d => { d.ultimaCopia = hoy(); }); } catch { r.error = T`La copia se guardó, pero ${programa ? T`la laptop` : T`el navegador`} no deja escribir en la lista. No cierres sin comprobar la copia.`; }
  return r;
}
/* Devuelve el error, o '' si quedó escrita. Antes de tocar nada, lo que había queda guardado aparte. */
export function restaurar(d) {
  /* Una copia anterior a la 3.0 no trae camas, agenda ni pases: se conservan los de ahora. */
  if (!e.roto) for (const c of ['unidades', 'agenda', 'guardias']) if (!(c in d) && e.datos[c]) d = { ...d, [c]: $state.snapshot(e.datos[c]) };
  let previa = null, escrito = '';
  const poner = x => { disco.setItem(LLAVE, JSON.stringify(x)); escrito = disco.getItem(LLAVE); e.roto = ''; e.datos = x; respaldar(); };
  try {
    if (e.roto) { const crudo = disco.getItem(LLAVE); if (crudo !== null) disco.setItem(DANADA, crudo); }
    else if (e.datos.pacientes.length) { previa = $state.snapshot(e.datos); disco.setItem(ANTES, JSON.stringify({ cuando: new Date().toISOString(), datos: previa })); }
    poner(d);
  } catch { return T`No se restauró: ${NOESCRIBE} Tu lista sigue igual.`; }
  avisar(previa ? T`Copia restaurada. La lista anterior queda en Copias.` : T`Copia restaurada.`, previa && (() => {
    if (disco.getItem(LLAVE) !== escrito) { avisar(T`No se deshizo: la lista cambió después. La anterior está en Copias.`); return; }
    try { poner(previa); avisar(T`Deshecho.`); } catch { avisar(T`No se pudo deshacer.`); }
  }));
  mirarRescates(); return '';
}

export async function iniciar() {
  let escrito = null;
  if (programa) { e.seguridad = programa.seguridad(); if (!e.seguridad.abierta) { e.cerrada = true; return; } }
  try {
    escrito = disco.getItem(LLAVE);
    if (escrito === null) disco.setItem(LLAVE, JSON.stringify(e.datos));
  } catch { e.roto = programa ? T`No se pudo abrir la base de datos. Cierra el programa y ábrelo otra vez.` : T`Este navegador no deja guardar datos. Abre el archivo con Edge o Chrome.`; return; }
  if (escrito !== null) try { e.datos = leer(escrito); } catch { e.roto = T`No se pudo leer la lista guardada. Abre «Copias» y restaura una.`; }
  addEventListener('storage', x => { if (x.key === LLAVE && x.newValue) try { e.datos = leer(x.newValue); respaldar(); } catch { /* se conserva lo que hay */ } });
  mirarRescates();
  setInterval(() => { e.hoy = hoy(); e.ahora = ahora(); }, 20000);
  document.addEventListener('visibilitychange', () => { e.hoy = hoy(); e.ahora = ahora(); });
  if (programa) { const x = programa.estado(); ponerEstado(x); programa.alCambiarEstado(ponerEstado); programa.alQuedarInactiva(() => { if (e.seguridad.cifrada) bloquear(); }); if (x.aviso) e.recuperada = x.aviso; return; }
  if (!e.puedeArchivo) return;
  archivo = await base('readonly', s => s.get('archivo')).catch(() => null) || null;
  if (!archivo) return;
  /* Lista nueva: nunca escribir encima del respaldo de una lista anterior. */
  if (escrito === null) { archivo = null; base('readwrite', s => s.delete('archivo')).catch(() => {}); return; }
  e.archivo = archivo.name;
  if (e.roto) return;
  if (await archivo.queryPermission({ mode: 'readwrite' }) === 'granted') respaldar();
  else addEventListener('click', reconectar, { once: true }); /* el navegador exige un clic para dar permiso */
}
