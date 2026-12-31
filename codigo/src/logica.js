import { T, LOC } from './idioma.js';
import { repararPaciente, repararLista, nombreTrat } from './clinica.ts';
/* Fechas: siempre AAAA-MM-DD, sin horas ni husos */
const dos = n => String(n).padStart(2, '0');
export function hoy() { const d = new Date(); return `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`; }
const aNumero = f => { const [a, m, d] = f.split('-').map(Number); return Date.UTC(a, m - 1, d) / 864e5; };
export const ahora = () => { const d = new Date(); return `${hoy()} ${dos(d.getHours())}:${dos(d.getMinutes())}`; };
export const diasEntre = (a, b) => aNumero(b) - aNumero(a);
export const restar = (f, n) => new Date((aNumero(f) - n) * 864e5).toISOString().slice(0, 10);
export const diasDe = (p, h = hoy()) => diasEntre(p.ingreso, p.alta || h);
export const fechaCorta = f => f.split('-').reverse().join('/');
export const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;
export const enDias = n => plural(n, T`día`, T`días`);
/* '' por debajo del límite, 'largo' desde el límite y 'muy' desde el doble. */
export const tono = (n, u) => n >= 2 * u ? 'muy' : n >= u ? 'largo' : '';
export const normal = t => String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

export const digitos = t => t.replace(/\D/g, '');
export function formatoCpf(t) {
  const d = digitos(t).slice(0, 11);
  return d.replace(/^(\d{3})(\d)/, '$1.$2').replace(/^(\d{3}\.\d{3})(\d)/, '$1.$2').replace(/^(\d{3}\.\d{3}\.\d{3})(\d)/, '$1-$2');
}
export function cpfValido(t) {
  const d = digitos(t);
  if (d.length !== 11 || /^(\d)\1+$/.test(d)) return false;
  return [9, 10].every(n => { let s = 0; for (let i = 0; i < n; i++) s += d[i] * (n + 1 - i); return (s * 10 % 11) % 10 === +d[n]; });
}

export function leer(texto) {
  let s; try { s = JSON.parse(texto); } catch { s = null; }
  if (!s || s.app !== 'pacientes-internados') throw new Error(T`El archivo no es una copia de este programa.`);
  const fecha = f => typeof f === 'string' && /^\d{4}-\d\d-\d\d$/.test(f);
  const bien = s.v === 2 && Array.isArray(s.pacientes) && s.pacientes.every(p => p && ['id', 'nombre', 'cpf', 'cama', 'diagnostico', 'medicamento'].every(c => typeof p[c] === 'string') && fecha(p.ingreso) && (p.alta === '' || fecha(p.alta)));
  if (!bien) throw new Error(T`La copia está dañada o es de otra versión del programa.`);
  return reparar(s);
}
/* Lo guardado se repara, nunca se rechaza por un detalle: rechazarlo la dejaría sin su lista. */
function reparar(s) {
  const vistos = new Map(), pacientes = [];
  for (const p of s.pacientes) {
    const texto = JSON.stringify(p);
    if (vistos.get(p.id) === texto) continue;
    let q = p;
    if (vistos.has(p.id)) { let k = 2; while (vistos.has(`${p.id}-${k}`)) k++; q = { ...p, id: `${p.id}-${k}` }; }
    vistos.set(q.id, texto);
    if ('falta' in q && typeof q.falta !== 'string') q = { ...q, falta: '' };
    q = repararPaciente(q);
    pacientes.push(typeof q.edad === 'number' || q.edad === '' ? q : { ...q, edad: /^\d{1,3}$/.test(q.edad ?? '') ? +q.edad : '' });
  }
  return { ...repararLista(s), pacientes, umbral: Number.isInteger(s.umbral) && s.umbral >= 1 && s.umbral <= 99 ? s.umbral : 7, ultimaCopia: typeof s.ultimaCopia === 'string' && existe(s.ultimaCopia) ? s.ultimaCopia : null };
}
export const existe = f => { if (!/^\d{4}-\d\d-\d\d$/.test(f)) return false; const d = new Date(f + 'T00:00:00Z'); return !isNaN(d) && d.toISOString().slice(0, 10) === f; };
/* Una copia que viene de fuera sí se mira a fondo antes de aceptarla. */
export function leerCopia(texto) {
  const { copiaHecha, ...datos } = leer(texto);
  const mal = datos.pacientes.find(p => !existe(p.ingreso) || (p.alta && !existe(p.alta)));
  if (mal) throw new Error(T`La copia tiene una fecha que no existe en la ficha de ${mal.nombre}.`);
  return { datos, hecha: typeof copiaHecha === 'string' && !isNaN(new Date(copiaHecha)) ? copiaHecha : '' };
}
export const listaNueva = () => ({ app: 'pacientes-internados', v: 2, pacientes: [], umbral: 7, ultimaCopia: null });

/* Error de un campo, o '' si está bien. */
export function revisar(campo, v, p, h = hoy()) {
  if (campo === 'nombre' && !v) return T`Falta el nombre.`;
  if (campo === 'edad' && v !== '' && !(/^\d{1,3}$/.test(v) && +v <= 130)) return T`La edad va de 0 a 130.`;
  if (campo === 'ingreso') {
    if (!v) return T`Falta la fecha completa.`;
    if (v < '2000-01-01') return T`Revisa el año.`;
    if (v > h) return T`La fecha no puede ser futura.`;
    if (p.alta && v > p.alta) return T`No puede ser después del alta.`;
  }
  if (campo === 'alta' && (!v || v < p.ingreso || v > h)) return T`Debe estar entre el ingreso y hoy.`;
  return '';
}

/* Medicamentos: una línea por cada uno. Con fecha empieza por «DD/MM/AAAA: »; sin ella no se sabe cuándo se dio.
   `linea` es el texto exacto guardado: con él se encuentra al corregir, aunque otra ventana haya cambiado el orden. */
export function partirMed(t) {
  const veces = {};
  return t.split('\n').map((linea, i) => {
    const m = linea.match(/^(\d\d)\/(\d\d)\/(\d{4}): (.*)$/), n = veces[linea] = (veces[linea] || 0) + 1;
    const x = m && existe(`${m[3]}-${m[2]}-${m[1]}`) ? { fecha: `${m[3]}-${m[2]}-${m[1]}`, texto: m[4] } : { fecha: '', texto: linea.trim() };
    return { i, linea, clave: linea + '#' + n, ...x };
  }).filter(x => x.texto).sort((a, b) => b.fecha.localeCompare(a.fecha) || b.i - a.i);
}
export const lineaMed = (fecha, texto) => (fecha ? fechaCorta(fecha) + ': ' : '') + texto.replace(/\s+/g, ' ').trim();
/* Cambia o quita (nueva === null) una línea, buscándola por su texto exacto. */
export function cambiarLinea(todo, linea, nueva) {
  const l = todo.split('\n'), i = l.indexOf(linea);
  if (i < 0) throw new Error(T`Ese medicamento cambió en otra ventana. Revísalo.`);
  if (nueva === null) l.splice(i, 1); else l[i] = nueva;
  return l.join('\n');
}
const DIAS = { hoy: 0, hoje: 0, ayer: 1, ontem: 1, anoche: 1, anteayer: 2, anteontem: 2 };
const UNIDAD = /^\s*(?:mg|mcg|µg|g|gr|ml|ui|unidades?|unidad|gotas?|h|hs|horas?|tabletas?|tab|comprimidos?|cp|cápsulas?|capsulas?|ampollas?|ampolas?|dosis|doses?|unidades?|%)(?!\p{L})/iu;
/* Separa la fecha escrita delante. Una dosis («1/2 tableta», «20/12,5 mg») nunca es una fecha. */
export function separarFecha(t, h = hoy()) {
  const s = t.trim(), nada = { fecha: '', texto: s, explicita: false, error: '' };
  let m = s.match(/^(hoy|hoje|ayer|ontem|anoche|anteayer|anteontem)(?=[\s:,]|$)[\s:,]*/i);
  if (m) {
    const w = m[1].toLowerCase(), texto = s.slice(m[0].length);
    return { fecha: restar(h, DIAS[w]), texto: w === 'anoche' && texto ? texto + T` (noche)` : texto, explicita: true, error: '' };
  }
  m = s.match(/^(\d{1,2})\/(\d{1,2})(?:\/(\d{4}|\d{2}))?(?![.,]\d)(?=[\s:,]|$)/) || s.match(/^(\d\d)-(\d\d)(?:-(\d{4}|\d{2}))?(?![.,]\d)(?=[\s:,]|$)/);
  if (!m) return nada;
  const resto = s.slice(m[0].length);
  if (!m[3] && (/^(1\/[234]|2\/3|3\/4)$/.test(m[0]) || UNIDAD.test(resto) || +m[1] > 31 || +m[2] > 12)) return nada;
  let a = m[3] ? (m[3].length === 2 ? 2000 + +m[3] : +m[3]) : +h.slice(0, 4);
  const f = () => `${a}-${dos(m[2])}-${dos(m[1])}`;
  if (!m[3] && f() > h) a--;
  return { fecha: f(), texto: resto.replace(/^[\s:,]+/, ''), explicita: true, error: existe(f()) ? '' : T`Esa fecha no existe.` };
}
/* Error de la fecha de un medicamento, o ''. */
export function revisarMed(fecha, p, h = hoy()) {
  if (fecha > h) return T`La fecha no puede ser futura.`;
  if (fecha < p.ingreso) return T`Es antes de la internación (${fechaCorta(p.ingreso)}).`;
  if (p.alta && fecha > p.alta) return T`Es después del alta (${fechaCorta(p.alta)}).`;
  return '';
}
/* «ayer dipirona 500 mg», «28/12 dipirona» o solo «dipirona» (hoy). */
export function leerMed(t, p, h = hoy()) {
  const x = separarFecha(t, h), fecha = x.explicita ? x.fecha : h;
  return { fecha, texto: x.texto, error: x.error || revisarMed(fecha, p, h) || (x.texto ? '' : T`Escribe el medicamento.`) };
}
export const cuando = (f, h = hoy()) => ({ 0: T`hoy, `, 1: T`ayer, ` }[diasEntre(f, h)] || '') + fechaCorta(f).slice(0, f.slice(0, 4) === h.slice(0, 4) ? 5 : 10);
/* «Entró el 3 de diciembre, hace 26 días.» */
export function fraseIngreso(f, h = hoy()) {
  const n = diasEntre(f, h), otro = f.slice(0, 4) !== h.slice(0, 4);
  const dicha = new Date(f + 'T00:00:00Z').toLocaleDateString(LOC(), { day: 'numeric', month: 'long', ...(otro && { year: 'numeric' }), timeZone: 'UTC' });
  return n === 0 ? T`Entró hoy, ${dicha}.` : n === 1 ? T`Entró ayer, ${dicha}.` : T`Entró el ${dicha}, hace ${n} días.`;
}

/* Camas: «12» se guarda «Cama 12»; para comparar, «leito 12», «cama12» y «Cama 12» son la misma. */
export const camaBien = c => /^\d+[a-z]?$/i.test(c.trim()) ? T`Cama ` + c.trim() : c.trim();
/* Se lee en el idioma elegido, aunque se anotara en el otro; lo guardado no cambia. */
export const verCama = c => c.replace(/^(?:cama|leito) (?=\d)/i, T`Cama `);
const unir = t => normal(t).replace(/(?<![a-z])(?:cama|leito)\s*(?=\d)/g, 'cama');
const camaIgual = c => unir(camaBien(c)).replace(/\s+/g, ' ');
export const mismaCama = (a, b) => camaIgual(a) === camaIgual(b);
export const quienOcupa = (pacientes, cama, id) => /\d/.test(cama) ? pacientes.find(p => !p.alta && p.id !== id && camaIgual(p.cama) === camaIgual(cama)) : undefined;
/* Busca todas las palabras, en cualquier orden. «cama 1» no trae la 12. */
export function buscador(q) {
  const t = unir(q), numeros = /^[\d.\-\s]+$/.test(t) ? digitos(t) : '', palabras = t.split(/\s+/).filter(Boolean);
  return p => {
    if (!palabras.length || (numeros.length > 2 && digitos(p.cpf).includes(numeros))) return true;
    const cama = camaIgual(p.cama), todo = [normal(p.nombre), normal(p.diagnostico), normal(p.medicamento), normal(p.falta), normal(p.alergias), normal(p.direccion), ...(p.evoluciones ?? []).map(x => normal(x.texto)), ...(p.tratamientos ?? []).map(t => normal(nombreTrat(t))), cama].join('\n');
    return palabras.every(w => /^cama\d/.test(w) ? cama.split(' ').includes(w) : todo.includes(w));
  };
}

/* Altas ya ordenadas (la más reciente primero), agrupadas por mes, con la media de días de cada uno. */
export function porMes(altas) {
  const meses = [];
  for (const p of altas) {
    const mes = p.alta.slice(0, 7);
    if (meses.at(-1)?.mes !== mes) {
      const t = new Date(mes + '-01T00:00:00Z').toLocaleDateString(LOC(), { month: 'long', timeZone: 'UTC' });
      meses.push({ mes, titulo: `${t[0].toUpperCase() + t.slice(1)} de ${mes.slice(0, 4)}`, lista: [] });
    }
    meses.at(-1).lista.push(p);
  }
  for (const m of meses) m.media = Math.round(m.lista.reduce((s, p) => s + diasDe(p), 0) / m.lista.length);
  return meses;
}

/* Lo que suele faltar para una alta: primero lo que ella ya ha escrito, después unas ideas para empezar. */
const FALTA = () => [T`Resultado de análisis`, T`Radiografía o tomografía`, T`Valoración del médico`, T`Terminar el antibiótico`, T`Que venga la familia`, T`Transporte`, T`Papeles del alta`];
export function sugerirFalta(pacientes) {
  const l = new Map(); for (const t of [...pacientes.map(p => (p.falta ?? '').trim()).filter(Boolean).sort((a, b) => a.localeCompare(b, 'es')), ...FALTA()]) if (!l.has(normal(t))) l.set(normal(t), t);
  return [...l.values()].slice(0, 100);
}

/* Qué pasaría con la lista de ahora si se restaura una copia. */
export function comparar(ahora, copia) {
  const a = new Map(ahora.map(p => [p.id, p])), c = new Map(copia.map(p => [p.id, p]));
  /* Todos los campos, también los de versiones nuevas. Vacío, ausente y «no» son lo mismo. */
  const plano = v => !v || (Array.isArray(v) && !v.length) || (v.estado === '' && !v.nota) ? '' : JSON.stringify(v);
  const distinto = (x, y) => [...new Set([...Object.keys(x), ...Object.keys(y)])].some(k => k === 'edad' ? x[k] !== y[k] : plano(x[k]) !== plano(y[k]));
  return { salen: ahora.filter(p => !c.has(p.id)), vuelven: copia.filter(p => !a.has(p.id)), cambian: copia.filter(p => a.has(p.id) && distinto(a.get(p.id), p)) };
}
/* «Ana, Bruno y 3 más» */
export function nombrar(lista, max = 5) {
  const n = lista.map(p => p.nombre), resto = n.length - max;
  if (resto > 0) return n.slice(0, max).join(', ') + T` y ${resto} más`;
  return n.length > 1 ? n.slice(0, -1).join(', ') + T` y ` + n.at(-1) : n.join('');
}
export const haceDias = n => n <= 0 ? T`Hoy` : n === 1 ? T`Ayer` : T`Hace ${n} días`;

/* Medicamento anotado al ingresar. Si ya llevaba días internado y no dice cuándo, queda sin fecha: no se inventa. */
export function medDeEntrada(t, ingreso, h = hoy()) {
  if (!t.trim()) return { linea: '', error: '', conFecha: false, fecha: '' };
  const m = leerMed(t, { ingreso, alta: '' }, h), conFecha = separarFecha(t, h).explicita;
  const fecha = conFecha || ingreso === h ? m.fecha : '';
  return { linea: lineaMed(fecha, m.texto), error: m.error, conFecha, fecha };
}

/* Para papel y Excel: internados de más a menos días; altas de la más reciente a la más antigua. */
export const paraLista = (l, h = hoy()) => ({ dentro: l.filter(p => !p.alta).sort((a, b) => diasDe(b, h) - diasDe(a, h) || a.nombre.localeCompare(b.nombre, 'es')), altas: l.filter(p => p.alta).sort((a, b) => b.alta.localeCompare(a.alta) || a.nombre.localeCompare(b.nombre, 'es')) });
export function hojasExcel(l, h = hoy(), mas = {}) {
  const { dentro, altas } = paraLista(l, h), dias = p => Math.max(0, diasDe(p, h));
  const quien = [[T`Nombre`, 30], [T`Edad`, 8], ['CPF', 17], [T`Dirección`, 34], [T`Cama`, 16], [T`Fecha de internación`, 14, 'fecha']], datos = p => [p.nombre, p.edad, p.cpf, p.direccion ?? '', p.cama, p.ingreso];
  const todos = [...dentro, ...altas], hojas = [
    { nombre: T`Internados`, columnas: [...quien, [T`Días al ${fechaCorta(h)}`, 13], [T`Puede salir`, 10], [T`Qué falta para salir`, 28], [T`Diagnóstico`, 34], [T`Medicamentos`, 48]], filas: dentro.map(p => [...datos(p), dias(p), p.listo ? T`Sí` : '', p.falta ?? '', p.diagnostico, p.medicamento]) },
    { nombre: T`Altas`, columnas: [...quien, [T`Fecha de alta`, 14, 'fecha'], [T`Días internado`, 11], [T`Diagnóstico`, 34], [T`Medicamentos`, 48]], filas: altas.map(p => [...datos(p), p.alta, dias(p), p.diagnostico, p.medicamento]) },
    { nombre: T`Medicamentos`, columnas: [[T`Paciente`, 30], [T`Cama`, 16], [T`Fecha`, 14, 'fecha'], [T`Medicamento`, 60]], filas: [...dentro, ...altas].flatMap(p => partirMed(p.medicamento).map(m => [p.nombre, p.cama, m.fecha, m.texto])) },
  ];
  /* Solo si hay algo que contar. */
  const trat = todos.flatMap(p => (p.tratamientos ?? []).map(t => [p.nombre, p.cama, nombreTrat(t), t.horas.join(', ') || T`Si hace falta`, t.inicio.slice(0, 10), t.fin.slice(0, 10), t.tomas.length]));
  const evo = todos.flatMap(p => (p.evoluciones ?? []).map(x => [p.nombre, x.cuando.slice(0, 10), x.cuando.slice(11), x.texto, x.ta ?? '', x.fc ?? '', x.temp ?? '', x.sat ?? '']));
  const nombres = new Map(l.map(p => [p.id, p.nombre])), citas = [...(mas.agenda ?? [])].sort((a, b) => (a.fecha + a.hora).localeCompare(b.fecha + b.hora)).map(c => [c.fecha, c.hora, c.titulo, nombres.get(c.paciente) ?? '', c.hecho ? T`Sí` : '']);
  if (trat.length) hojas.push({ nombre: T`Tratamientos`, columnas: [[T`Paciente`, 30], [T`Cama`, 16], [T`Tratamiento`, 40], [T`Horario`, 24], [T`Desde`, 14, 'fecha'], [T`Hasta`, 14, 'fecha'], [T`Tomas dadas`, 12]], filas: trat });
  if (evo.length) hojas.push({ nombre: T`Evolución`, columnas: [[T`Paciente`, 30], [T`Fecha`, 14, 'fecha'], [T`Hora`, 8], [T`Nota`, 60], [T`Presión`, 10], [T`Pulso`, 8], [T`Temp.`, 8], [T`Saturación`, 11]], filas: evo });
  if (citas.length) hojas.push({ nombre: T`Agenda`, columnas: [[T`Fecha`, 14, 'fecha'], [T`Hora`, 8], [T`Qué`, 40], [T`Paciente`, 30], [T`Hecho`, 8]], filas: citas });
  return hojas;
}
