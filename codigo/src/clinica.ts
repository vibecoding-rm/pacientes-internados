/* Camas, agenda, tratamientos, evolución y pase de guardia. Solo cuentas: aquí no se guarda ni se pinta nada.
   Fechas «AAAA-MM-DD», horas «HH:MM» y momentos «AAAA-MM-DD HH:MM»: comparar el texto es comparar el tiempo. */
import { diasDe, diasEntre, restar, camaBien, mismaCama, lineaMed, existe } from './logica.js';

export type Toma = { k: string; linea: string };
export type Tratamiento = { id: string; nombre: string; dosis: string; via: string; horas: string[]; inicio: string; fin: string; tomas: Toma[] };
export type Evolucion = { id: string; cuando: string; texto: string; ta?: string; fc?: string; temp?: string; sat?: string };
export type Estado = 'estable' | 'vigilar' | 'grave' | '';
export type Pase = { estado: Estado; nota: string };
export type Paciente = { id: string; nombre: string; edad: number | ''; cpf: string; cama: string; ingreso: string; alta: string; diagnostico: string; medicamento: string; listo: boolean; falta?: string; direccion?: string;
  alergias?: string; tratamientos?: Tratamiento[]; evoluciones?: Evolucion[]; pase?: Pase };
export type Unidad = { nombre: string; camas: string[] };
export type Cita = { id: string; fecha: string; hora: string; tipo: string; titulo: string; paciente: string; hecho: boolean };
export type Renglon = { id: string; nombre: string; cama: string; dias: number; diagnostico: string; alergias: string; falta: string; estado: Estado; nota: string; tomas: string[] };
export type Guardia = { id: string; cuando: string; entrega: string; recibe: string; nota: string; pacientes: Renglon[] };

export const nuevoId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
export const esHora = (h: unknown): h is string => typeof h === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(h);
export const esMomento = (m: unknown): m is string => typeof m === 'string' && existe(m.slice(0, 10)) && m[10] === ' ' && esHora(m.slice(11));
const minutos = (m: string) => Date.parse(m.replace(' ', 'T') + ':00Z') / 6e4;
export const sumar = (m: string, min: number) => new Date((minutos(m) + min) * 6e4).toISOString().slice(0, 16).replace('T', ' ');

/* ---------- Tratamientos ---------- */
/* Cada n horas desde una hora: 8 h desde las 06:00 son 06:00, 14:00 y 22:00. */
export function horasCada(n: number, desde = '08:00'): string[] {
  if (!(n >= 1 && n <= 24) || !esHora(desde)) return [];
  const [h, m] = desde.split(':').map(Number);
  return Array.from({ length: Math.floor(24 / n) }, (_, i) => `${String((h + i * n) % 24).padStart(2, '0')}:${String(m).padStart(2, '0')}`).sort();
}
export const nombreTrat = (t: Tratamiento) => [t.nombre, t.dosis, t.via].filter(Boolean).join(' ');
export const activo = (t: Tratamiento, ahora: string) => !t.fin || t.fin > ahora;
export type Pendiente = { p: Paciente; t: Tratamiento; k: string; dada: boolean; tarde: boolean };
/* Tomas de un paciente entre dos momentos, cruce o no la medianoche. */
export function tomasEntre(p: Paciente, desde: string, hasta: string, ahora: string): Pendiente[] {
  const lista: Pendiente[] = [];
  for (const t of p.tratamientos ?? []) {
    const dadas = new Set(t.tomas.map(x => x.k));
    for (let dia = desde.slice(0, 10); dia <= hasta.slice(0, 10); dia = restar(dia, -1)) for (const h of t.horas) {
      const k = `${dia} ${h}`;
      if (k < desde || k > hasta || k < t.inicio || (t.fin && k >= t.fin && !dadas.has(k))) continue;
      lista.push({ p, t, k, dada: dadas.has(k), tarde: !dadas.has(k) && k < ahora });
    }
  }
  return lista.sort((a, b) => a.k.localeCompare(b.k));
}
/* Lo que toca en la guardia: lo atrasado de las últimas 12 horas y lo de las próximas. */
export const porDar = (ps: Paciente[], ahora: string, horas = 12) => ps.filter(p => !p.alta).flatMap(p => tomasEntre(p, sumar(ahora, -720), sumar(ahora, horas * 60), ahora)).filter(x => !x.dada).sort((a, b) => a.k.localeCompare(b.k) || a.p.nombre.localeCompare(b.p.nombre, 'es'));
/* Marca o desmarca una toma. También la apunta en «medicamento», que es lo que leen las versiones anteriores, el papel y Excel. */
export function marcarToma(p: Paciente, id: string, k: string): Pick<Paciente, 'tratamientos' | 'medicamento'> {
  let medicamento = p.medicamento;
  const tratamientos = (p.tratamientos ?? []).map(t => {
    if (t.id !== id) return t;
    const ya = t.tomas.find(x => x.k === k);
    if (ya) {
      const l = medicamento.split('\n'), i = l.lastIndexOf(ya.linea); if (i >= 0) l.splice(i, 1);
      medicamento = l.join('\n'); return { ...t, tomas: t.tomas.filter(x => x !== ya) };
    }
    const linea = lineaMed(k.slice(0, 10), `${nombreTrat(t)} (${k.slice(11)})`);
    medicamento = [medicamento, linea].filter(Boolean).join('\n');
    return { ...t, tomas: [...t.tomas, { k, linea }] };
  });
  return { tratamientos, medicamento };
}

/* ---------- Camas ---------- */
/* «1-12, 14A, UTI 3» → lista de camas, sin repetir. */
export function leerCamas(texto: string): string[] {
  const l = texto.split(/[,;\n]/).map(x => x.trim()).filter(Boolean).flatMap(x => {
    const m = x.match(/^(.*?)(\d+)\s*(?:-|–|a)\s*(\d+)$/i);
    if (!m) return [x.slice(0, 40)];
    const a = +m[2], b = +m[3]; if (b < a || b - a > 199) return [x.slice(0, 40)];
    return Array.from({ length: b - a + 1 }, (_, i) => m[1] + String(a + i).padStart(m[2].startsWith('0') ? m[2].length : 0, '0'));
  });
  return l.filter((x, i) => l.findIndex(y => mismaCama(x, y)) === i).slice(0, 300);
}
/* Al revés: 1, 2, 3, 5 → «1-3, 5». */
export function decirCamas(camas: string[]): string {
  const r: string[] = [];
  for (let i = 0; i < camas.length; i++) {
    let j = i; while (/^[1-9]\d*$/.test(camas[j]) && camas[j + 1] === String(+camas[j] + 1)) j++;
    if (j - i >= 2) { r.push(`${camas[i]}-${camas[j]}`); i = j; } else r.push(camas[i]);
  }
  return r.join(', ');
}
export type Plaza = { cama: string; valor: string; quienes: Paciente[] };
/* El plano: cada unidad con sus camas y quién está en cada una. Quien no encaja en ninguna sale aparte. */
export function plano(pacientes: Paciente[], unidades: Unidad[]) {
  const dentro = pacientes.filter(p => !p.alta), puestos = new Set<string>();
  const todas = unidades.flatMap(u => u.camas), unica = (c: string) => todas.filter(x => mismaCama(x, c)).length === 1;
  const zonas = unidades.map(u => ({ nombre: u.nombre, plazas: u.camas.map((cama): Plaza => {
    const larga = `${u.nombre} ${cama}`, sola = unica(cama);
    const quienes = dentro.filter(p => p.cama && !puestos.has(p.id) && ((sola && mismaCama(p.cama, cama)) || mismaCama(p.cama, larga)));
    quienes.forEach(p => puestos.add(p.id));
    return { cama, valor: sola ? camaBien(cama) : larga, quienes };
  }) }));
  const total = todas.length, ocupadas = zonas.reduce((s, z) => s + z.plazas.filter(x => x.quienes.length).length, 0);
  return { zonas, fuera: dentro.filter(p => !puestos.has(p.id)), total, ocupadas };
}

/* ---------- Agenda ---------- */
/* Semanas completas, de lunes a domingo, que cubren un mes «AAAA-MM». */
export function semanas(mes: string): string[][] {
  const uno = mes + '-01', lunes = restar(uno, (new Date(uno + 'T00:00:00Z').getUTCDay() + 6) % 7), r: string[][] = [];
  for (let d = lunes; d.slice(0, 7) <= mes; d = restar(d, -7)) r.push(Array.from({ length: 7 }, (_, i) => restar(d, -i)));
  return r;
}
export const otroMes = (mes: string, n: number) => new Date(Date.UTC(+mes.slice(0, 4), +mes.slice(5) - 1 + n, 1)).toISOString().slice(0, 7);
export const citasDe = (agenda: Cita[], fecha: string) => agenda.filter(c => c.fecha === fecha).sort((a, b) => (a.hora || '99').localeCompare(b.hora || '99') || a.titulo.localeCompare(b.titulo, 'es'));

/* ---------- Pase de guardia ---------- */
const PESO = { grave: 0, vigilar: 1, '': 2, estable: 3 };
export const pendientesDe = (p: { falta?: string }) => (p.falta ?? '').split(';').map(x => x.trim()).filter(Boolean);
/* Primero lo que ella marcó como más delicado; después, por cama. */
export const ordenPase = (ps: Paciente[]) => ps.filter(p => !p.alta).sort((a, b) => PESO[a.pase?.estado ?? ''] - PESO[b.pase?.estado ?? ''] || a.cama.localeCompare(b.cama, 'es', { numeric: true }) || a.nombre.localeCompare(b.nombre, 'es'));
export const renglones = (ps: Paciente[], ahora: string): Renglon[] => ordenPase(ps).map(p => ({ id: p.id, nombre: p.nombre, cama: p.cama, dias: diasDe(p, ahora.slice(0, 10)), diagnostico: p.diagnostico, alergias: p.alergias ?? '', falta: p.falta ?? '',
  estado: p.pase?.estado ?? '', nota: p.pase?.nota ?? '', tomas: porDar([p], ahora).map(x => `${x.k.slice(11)} ${nombreTrat(x.t)}`) }));
export const GUARDIAS = 60; /* pases que se conservan */

/* ---------- Panel ---------- */
export function tramos(ps: Paciente[], hoy: string, u: number) {
  const inicios = [...new Set([0, u >= 6 ? 2 : 0, Math.ceil(u / 2), u, 2 * u, 4 * u])].sort((a, b) => a - b), dias = ps.filter(p => !p.alta).map(p => diasDe(p, hoy));
  return inicios.map((a, i) => { const b = i + 1 < inicios.length ? inicios[i + 1] - 1 : Infinity; return { a, b, n: dias.filter(d => (d >= a || i === 0) && d <= b).length }; });
}
export function contar(textos: string[], normal: (t: string) => string, max = 6) {
  const m = new Map<string, { texto: string; n: number }>();
  for (const t of textos) { const k = normal(t); if (!k) continue; const x = m.get(k); if (x) x.n++; else m.set(k, { texto: t.trim(), n: 1 }); }
  return [...m.values()].sort((a, b) => b.n - a.n || a.texto.localeCompare(b.texto, 'es')).slice(0, max);
}
/* Altas de los últimos `meses` y su estancia media. */
export function estancias(ps: Paciente[], hoy: string, meses: number) {
  const desde = otroMes(hoy.slice(0, 7), 1 - meses), l = ps.filter(p => p.alta && p.alta.slice(0, 7) >= desde && p.alta <= hoy);
  return { n: l.length, media: l.length ? l.reduce((s, p) => s + diasEntre(p.ingreso, p.alta), 0) / l.length : null };
}

/* ---------- Reparar lo leído ---------- */
/* Como el resto de la lista: lo que no se entiende se deja fuera de la vista, nunca impide abrir. */
const obj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
const txt = (x: unknown) => typeof x === 'string' ? x : '';
const lista = (x: unknown) => Array.isArray(x) ? x.filter(obj) : [];
const estado = (x: unknown): Estado => x === 'estable' || x === 'vigilar' || x === 'grave' ? x : '';
export function repararPaciente<P extends Record<string, unknown>>(p: P): P {
  const q: Record<string, unknown> = { ...p };
  if ('alergias' in q) q.alergias = txt(q.alergias);
  if ('direccion' in q) q.direccion = txt(q.direccion);
  if ('pase' in q) q.pase = obj(q.pase) ? { ...q.pase, estado: estado(q.pase.estado), nota: txt(q.pase.nota) } : { estado: '', nota: '' };
  if ('tratamientos' in q) q.tratamientos = lista(q.tratamientos).filter(t => txt(t.id) && txt(t.nombre)).map(t => ({ ...t, dosis: txt(t.dosis), via: txt(t.via), horas: Array.isArray(t.horas) ? [...new Set(t.horas.filter(esHora))].sort() : [],
    inicio: esMomento(t.inicio) ? t.inicio : '2000-01-01 00:00', fin: esMomento(t.fin) ? t.fin : '', tomas: lista(t.tomas).filter(x => esMomento(x.k)).map(x => ({ ...x, linea: txt(x.linea) })) }));
  if ('evoluciones' in q) q.evoluciones = lista(q.evoluciones).filter(x => txt(x.id) && esMomento(x.cuando)).map(x => ({ ...x, texto: txt(x.texto) }));
  return q as P;
}
export function repararLista<S extends Record<string, unknown>>(s: S): S {
  const q: Record<string, unknown> = { ...s };
  if ('unidades' in q) q.unidades = lista(q.unidades).map(u => ({ ...u, nombre: txt(u.nombre), camas: Array.isArray(u.camas) ? u.camas.filter(c => typeof c === 'string' && c) : [] }));
  if ('agenda' in q) q.agenda = lista(q.agenda).filter(c => txt(c.id) && existe(txt(c.fecha))).map(c => ({ ...c, hora: esHora(c.hora) ? c.hora : '', tipo: txt(c.tipo), titulo: txt(c.titulo), paciente: txt(c.paciente), hecho: !!c.hecho }));
  if ('guardias' in q) q.guardias = lista(q.guardias).filter(g => txt(g.id) && esMomento(g.cuando)).map(g => ({ ...g, entrega: txt(g.entrega), recibe: txt(g.recibe), nota: txt(g.nota),
    pacientes: lista(g.pacientes).map(r => ({ ...r, nombre: txt(r.nombre), cama: txt(r.cama), dias: Number(r.dias) || 0, diagnostico: txt(r.diagnostico), alergias: txt(r.alergias), falta: txt(r.falta), nota: txt(r.nota), estado: estado(r.estado), tomas: Array.isArray(r.tomas) ? r.tomas.filter(x => typeof x === 'string') : [] })) }));
  return q as S;
}
