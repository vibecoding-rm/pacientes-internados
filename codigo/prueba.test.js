import test from 'node:test'; import assert from 'node:assert/strict';
import { diasEntre, cpfValido, revisar, restar, leer } from './src/logica.js';
const H = '2026-12-29';
test('base', () => { assert.equal(diasEntre('2028-02-28', '2028-03-01'), 2); assert.equal(restar('2027-01-01', 1), '2026-12-31'); assert.ok(cpfValido('52998224725')); assert.ok(revisar('ingreso', '0026-12-01', {}, H)); assert.throws(() => leer('{"app":"pacientes-internados","v":2,"pacientes":[null]}')); });
import { partirMed, lineaMed, leerMed } from './src/logica.js';
test('medicamentos con fecha', () => {
  const p = { ingreso: '2026-12-17', alta: '' }, l = t => leerMed(t, p, H);
  assert.deepEqual(l('dipirona 500 mg'), { fecha: H, texto: 'dipirona 500 mg', error: '' });
  assert.equal(l('ayer dipirona').fecha, '2026-12-28'); assert.equal(l('20/12 dipirona 1 g').texto, 'dipirona 1 g');
  assert.equal(l('500 mg dipirona').texto, '500 mg dipirona'); assert.deepEqual(l('1/2 tableta de X'), { fecha: H, texto: '1/2 tableta de X', error: '' }); assert.equal(leerMed('01/02 X', { ingreso: '2026-01-01', alta: '' }, H).fecha, '2026-02-01');
  for (const t of ['31/02 x', '10/12 x', '30/12/2026 x', '20/12', '']) assert.ok(l(t).error, t);
  assert.ok(leerMed('x', { ingreso: '2026-12-01', alta: '2026-12-10' }, H).error);
});
test('historial conserva lo antiguo', () => {
  const t = ['Medicamento A', lineaMed('2026-12-20', 'B  1 g'), lineaMed('2026-12-28', 'C'), 'Suelto'].join('\n');
  assert.deepEqual(partirMed(t).map(x => [x.fecha, x.texto]), [['2026-12-28', 'C'], ['2026-12-20', 'B 1 g'], ['', 'Suelto'], ['', 'Medicamento A']]);
});
import { porMes } from './src/logica.js';
test('altas por mes', () => {
  const m = porMes([['2026-12-28', '2027-01-02'], ['2026-12-01', '2026-12-11'], ['2026-12-05', '2026-12-10']].map(([ingreso, alta]) => ({ ingreso, alta })));
  assert.deepEqual(m.map(x => [x.titulo, x.lista.length, x.media]), [['Enero de 2027', 1, 5], ['Diciembre de 2026', 2, 8]]);
  assert.deepEqual(porMes([]), []);
});
import { comparar, nombrar } from './src/logica.js';
test('comparar una copia', () => {
  const p = (id, x = {}) => ({ id, nombre: id, edad: 1, cpf: '', cama: '', ingreso: H, diagnostico: '', medicamento: '', alta: '', ...x });
  const r = comparar([p('A'), p('B'), p('C', { listo: false })], [p('B', { cama: '2' }), p('C'), p('D')]);
  assert.deepEqual([r.salen, r.vuelven, r.cambian].map(l => l.map(x => x.id)), [['A'], ['D'], ['B']]);
  const n = k => [...'ABCDEFG'].slice(0, k).map(nombre => ({ nombre }));
  assert.deepEqual([1, 2, 5, 7].map(k => nombrar(n(k))), ['A', 'A y B', 'A, B, C, D y E', 'A, B, C, D, E y 2 más']);
});
import { medDeEntrada } from './src/logica.js';
test('medicamento al ingresar no inventa la fecha', () => {
  const m = (t, i) => medDeEntrada(t, i, H);
  assert.equal(m('dipirona', H).linea, '29/12/2026: dipirona'); assert.equal(m('dipirona', '2026-12-20').linea, 'dipirona');
  assert.equal(m('28/12 dipirona', '2026-12-20').linea, '28/12/2026: dipirona'); assert.equal(m('hoy dipirona', '2026-12-20').linea, '29/12/2026: dipirona');
  assert.ok(m('10/12 dipirona', '2026-12-20').error); assert.equal(m(' ', H).linea, ''); assert.equal(m('1/2 tableta', H).linea, '29/12/2026: 1/2 tableta');
});
import { separarFecha, leerCopia, buscador, camaBien, quienOcupa, cambiarLinea, fraseIngreso, cuando } from './src/logica.js';
test('dosis no son fechas', () => {
  for (const t of ['1/2 tableta X', '2/3 tableta', '1/3 X', '20/12,5 mg enalapril', '20/12.5 mg X', '10/12 mg X', '12.5 mg X', '5/10 ml X', '40/25 X', '875/125 mg amox', '0,5 mg X', '6/6 h X', '10/20 UI'])
    assert.deepEqual([separarFecha(t, H).explicita, separarFecha(t, H).texto], [false, t], t);
});
test('fechas de medicamento', () => {
  const casos = { 'ontem dipirona': ['2026-12-28', 'dipirona'], 'hoje X': [H, 'X'], 'anteontem X': ['2026-12-27', 'X'], 'anoche X': ['2026-12-28', 'X (noche)'], '28-12 X': ['2026-12-28', 'X'], '28/12: X': ['2026-12-28', 'X'], '28/12/26 X': ['2026-12-28', 'X'], '30/12 X': ['2025-12-30', 'X'], '28/12/2026 1/2 tableta': ['2026-12-28', '1/2 tableta'], '1/2/2026 X': ['2026-02-01', 'X'], '01/02 X': ['2026-02-01', 'X'], '28/12 gentamicina': ['2026-12-28', 'gentamicina'], '28/12 hidrocortisona': ['2026-12-28', 'hidrocortisona'] };
  for (const [t, [f, x]] of Object.entries(casos)) assert.deepEqual([separarFecha(t, H).fecha, separarFecha(t, H).texto], [f, x], t);
  assert.ok(separarFecha('31/02 X', H).error);
});
test('línea exacta y repetidas', () => {
  assert.equal(cambiarLinea('A\nB\nC', 'B', 'B2'), 'A\nB2\nC'); assert.equal(cambiarLinea('A\nB', 'A', null), 'B'); assert.throws(() => cambiarLinea('A', 'B', 'X'));
  assert.equal(new Set(partirMed('X\nX\nX').map(m => m.clave)).size, 3);
  assert.equal(partirMed('31/02/2062: X')[0].fecha, '');
});
const P = (id, x = {}) => ({ id, nombre: 'N' + id, edad: 3, cpf: '', cama: '', ingreso: '2026-12-01', diagnostico: '', medicamento: '', alta: '', ...x });
const J = (pacientes, x = {}) => JSON.stringify({ app: 'pacientes-internados', v: 2, umbral: 9, ultimaCopia: null, pacientes, ...x });
test('leer repara y no cambia lo sano', () => {
  assert.deepEqual(leer(J([P('a'), P('b', { listo: true })])), JSON.parse(J([P('a'), P('b', { listo: true })])));
  assert.deepEqual(leer(J([P('a'), P('a'), P('a', { nombre: 'Otro' }), P('a', { nombre: 'Tres' })])).pacientes.map(p => p.id), ['a', 'a-2', 'a-3']);
  const m = leer(J([P('a', { edad: undefined })], { umbral: 'x', ultimaCopia: 5 })); assert.deepEqual([m.umbral, m.ultimaCopia, m.pacientes[0].edad], [7, null, '']);
  assert.throws(() => leerCopia(J([P('a', { ingreso: '2026-99-99' })])), /Na/);
  const c = leerCopia(J([P('a')], { copiaHecha: '2026-12-29T10:00:00.000Z' })); assert.equal(c.hecha, '2026-12-29T10:00:00.000Z'); assert.ok(!('copiaHecha' in c.datos));
});
test('buscar y camas', () => {
  const ps = [P('1', { nombre: 'Bruno Reis', cama: 'Cama 12' }), P('2', { nombre: 'José Lima', cama: 'Leito 1' }), P('3', { nombre: 'Ana', cama: '112', cpf: '529.982.247-25' })], b = q => ps.filter(buscador(q)).map(p => p.id).join('');
  assert.deepEqual(['leito 12', 'cama12', 'reis bruno', 'cama 1', 'jose', '529982', '529.982', '', 'bruno 12', 'zzz'].map(b), ['1', '1', '1', '2', '2', '3', '3', '123', '1', '']);
  assert.equal(camaBien(' 12 '), 'Cama 12'); assert.equal(camaBien('UTI 2'), 'UTI 2');
  assert.equal(quienOcupa(ps, 'leito 12').id, '1'); assert.equal(quienOcupa(ps, 'Cama 12', '1'), undefined); assert.equal(quienOcupa(ps, 'UTI'), undefined);
  assert.equal(fraseIngreso('2026-12-03', H), 'Entró el 3 de diciembre, hace 26 días.'); assert.equal(cuando('2026-12-28', H), 'ayer, 28/12'); assert.equal(cuando('2025-12-28', H), '28/12/2025');
});
import { hojasExcel, paraLista } from './src/logica.js';
import { libro } from './src/excel.js';
import { writeFileSync } from 'node:fs';
test('excel', () => {
  const l = [P('a', { nombre: '=1+1 <b>&"', edad: '', cpf: '052.998.224-72', medicamento: '28/12/2026: dipi\nsuelto\u0001', listo: true }), P('b', { ingreso: '2026-11-01', direccion: 'Rua Inventada 123' }), P('c', { alta: '2026-12-10' })], h = hojasExcel(l, H);
  assert.deepEqual(h.map(x => x.filas.length), [2, 1, 2]); assert.deepEqual(paraLista(l, H).dentro.map(p => p.id), ['b', 'a']); assert.equal(h[1].filas[0][7], 9);
  assert.equal(h[0].columnas[3][0], 'Dirección'); assert.deepEqual(h[0].filas.map(f => f[3]), ['Rua Inventada 123', '']); for (const x of h) assert.ok(x.filas.every(f => f.length === x.columnas.length), x.nombre);
  writeFileSync('../prueba.xlsx', libro(h));
});
import pt from './src/pt.js'; import { T, ponerIdioma } from './src/idioma.js'; import { verCama, sugerirFalta } from './src/logica.js';
test('portugués: cada texto conserva sus datos', () => {
  const h = t => [...t.matchAll(/\{\d\}/g)].map(String).sort().join();
  for (const [es, br] of Object.entries(pt)) { assert.equal(h(es), h(br), es); assert.ok(br, es); assert.ok(!/[ñ¿]/.test(br), br); assert.equal(/^\s/.test(es) + '' + /\s$/.test(es), /^\s/.test(br) + '' + /\s$/.test(br), es); }
  ponerIdioma('pt');
  try {
    assert.equal(T`Alta de ${'{1}'}, con fecha de hoy.${''}`, 'Alta de {1}, com data de hoje.'); assert.equal(camaBien('12'), 'Leito 12'); assert.equal(verCama('Cama 12'), 'Leito 12'); assert.equal(verCama('UTI 3'), 'UTI 3');
    assert.ok(quienOcupa([P('a', { cama: 'Cama 12' })], '12')); assert.ok(buscador('cama 12')(P('a', { cama: 'Leito 12' })));
    assert.equal(fraseIngreso('2026-12-13', H), 'Entrou em 13 de dezembro, há 16 dias.'); assert.equal(hojasExcel([], H)[0].columnas[0][0], 'Nome');
  } finally { ponerIdioma('es'); }
});
test('qué falta', () => {
  assert.equal(leer(J([{ ...P('a'), falta: 7 }])).pacientes[0].falta, ''); assert.ok(!('falta' in leer(J([P('a')])).pacientes[0]));
  assert.equal(comparar([P('a')], [{ ...P('a'), falta: '' }]).cambian.length, 0); assert.equal(comparar([P('a')], [{ ...P('a'), falta: 'x' }]).cambian.length, 1);
  assert.deepEqual(sugerirFalta([{ ...P('a'), falta: 'transporte' }, { ...P('b'), falta: 'Alta social' }]).slice(0, 2), ['Alta social', 'transporte']); assert.equal(sugerirFalta([{ ...P('a'), falta: 'transporte' }]).filter(t => /transporte/i.test(t)).length, 1);
  const h = hojasExcel([{ ...P('a'), falta: 'Transporte' }], H)[0]; assert.equal(h.filas[0][h.columnas.findIndex(c => c[0] === 'Qué falta para salir')], 'Transporte'); assert.equal(h.filas[0].length, h.columnas.length);
});
