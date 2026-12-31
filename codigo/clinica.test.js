import test from 'node:test';
import assert from 'node:assert/strict';
import * as c from './src/clinica.ts';
import { leer, comparar, buscador, hojasExcel, partirMed, normal } from './src/logica.js';
const P = (id, x = {}) => ({ id, nombre: 'N ' + id, edad: 3, cpf: '', cama: '', ingreso: '2026-12-01', diagnostico: '', medicamento: '', alta: '', listo: false, ...x });
const TR = (x = {}) => ({ id: 't', nombre: 'Dipirona', dosis: '500 mg', via: 'oral', horas: ['08:00', '14:00', '22:00'], inicio: '2026-12-29 12:00', fin: '', tomas: [], ...x });
test('horarios cada tantas horas', () => {
  assert.deepEqual(c.horasCada(8, '06:00'), ['06:00', '14:00', '22:00']); assert.deepEqual(c.horasCada(6, '20:30'), ['02:30', '08:30', '14:30', '20:30']);
  assert.deepEqual(c.horasCada(24), ['08:00']); assert.deepEqual(c.horasCada(0), []); assert.deepEqual(c.horasCada(8, '25:00'), []);
});
test('la guardia de noche cruza la medianoche y el año', () => {
  const p = P('a', { tratamientos: [TR({ horas: ['02:00', '20:00'], inicio: '2026-12-31 19:00' })] });
  assert.deepEqual(c.porDar([p], '2026-12-31 21:00').map(x => [x.k, x.tarde]), [['2026-12-31 20:00', true], ['2027-01-01 02:00', false]]);
  assert.equal(c.porDar([{ ...p, alta: '2026-12-31' }], '2026-12-31 21:00').length, 0);
});
test('una toma anterior al inicio o posterior al final no se pide', () => {
  const p = P('a', { tratamientos: [TR()] });
  assert.deepEqual(c.porDar([p], '2026-12-29 13:00').map(x => x.k), ['2026-12-29 14:00', '2026-12-29 22:00']);
  assert.equal(c.porDar([P('a', { tratamientos: [TR({ fin: '2026-12-29 13:00' })] })], '2026-12-29 13:00').length, 0);
});
test('marcar una toma la apunta como medicamento dado, y desmarcar la quita sin tocar lo demás', () => {
  const p = P('a', { medicamento: '29/12/2026: Suero', tratamientos: [TR(), TR({ id: 'u' })] }), q = { ...p, ...c.marcarToma(p, 't', '2026-12-29 14:00') };
  assert.equal(q.medicamento, '29/12/2026: Suero\n29/12/2026: Dipirona 500 mg oral (14:00)'); assert.equal(partirMed(q.medicamento)[0].fecha, '2026-12-29');
  assert.equal(q.tratamientos[1].tomas.length, 0); assert.ok(!c.porDar([q], '2026-12-29 13:00').some(x => x.t.id === 't' && x.k.endsWith('14:00')));
  assert.deepEqual({ ...q, ...c.marcarToma(q, 't', '2026-12-29 14:00') }, p);
  const sin = { ...q, medicamento: 'corregido' }; assert.equal(c.marcarToma(sin, 't', '2026-12-29 14:00').medicamento, 'corregido');
});
test('camas: rangos, ida y vuelta', () => {
  assert.deepEqual(c.leerCamas('1-3, 5; UTI 1-2\n7A, 3'), ['1', '2', '3', '5', 'UTI 1', 'UTI 2', '7A']); assert.deepEqual(c.leerCamas('01-03'), ['01', '02', '03']); assert.deepEqual(c.leerCamas('9-1, 1-9999'), ['9-1', '1-9999']);
  assert.equal(c.decirCamas(['1', '2', '3', '5', '7A']), '1-3, 5, 7A'); assert.deepEqual(c.leerCamas(c.decirCamas(['1', '2', '3', '9'])), ['1', '2', '3', '9']);
});
test('plano: cada paciente en un solo sitio, con números repetidos entre unidades', () => {
  const u = [{ nombre: 'UTI', camas: ['1', '2'] }, { nombre: 'Sala', camas: ['1', '3'] }];
  const r = c.plano([P('a', { cama: 'UTI 1' }), P('b', { cama: 'leito 3' }), P('c', { cama: 'Cama 1' }), P('d'), P('e', { cama: 'Cama 2', alta: '2026-12-02' }), P('f', { cama: '3' })], u);
  assert.deepEqual(r.zonas.map(z => z.plazas.map(x => x.quienes.map(p => p.id).join())), [['a', ''], ['', 'b,f']]);
  assert.deepEqual(r.fuera.map(p => p.id), ['c', 'd']); assert.deepEqual([r.total, r.ocupadas], [4, 2]); assert.deepEqual(r.zonas[0].plazas.map(x => x.valor), ['UTI 1', 'Cama 2']);
});
test('calendario de lunes a domingo', () => {
  const s = c.semanas('2027-02'); assert.equal(s[0][0], '2027-02-01'); assert.equal(s.length, 4); assert.equal(c.semanas('2026-12')[0][0], '2026-11-30'); assert.equal(c.semanas('2026-12').at(-1)[6], '2027-01-03');
  assert.equal(c.otroMes('2026-12', 1), '2027-01'); assert.equal(c.otroMes('2026-01', -1), '2025-12');
  assert.deepEqual(c.citasDe([{ fecha: 'x', hora: '', titulo: 'c' }, { fecha: 'x', hora: '09:00', titulo: 'b' }, { fecha: 'x', hora: '08:00', titulo: 'a' }], 'x').map(x => x.titulo), ['a', 'b', 'c']);
});
test('pase: lo delicado primero, después por cama; el renglón no depende del paciente', () => {
  const l = [P('a', { cama: 'Cama 10' }), P('b', { cama: 'Cama 2' }), P('c', { cama: 'Cama 30', pase: { estado: 'grave', nota: 'ojo' }, falta: 'Eco; Alta', tratamientos: [TR()] }), P('d', { alta: '2026-12-03' })];
  const r = c.renglones(l, '2026-12-30 07:00'); assert.deepEqual(r.map(x => x.id), ['c', 'b', 'a']); assert.equal(r[0].dias, 29);
  assert.deepEqual(r[0].tomas, ['22:00 Dipirona 500 mg oral', '08:00 Dipirona 500 mg oral', '14:00 Dipirona 500 mg oral']); assert.deepEqual(c.pendientesDe(l[2]), ['Eco', 'Alta']);
});
test('tramos de estancia: sin huecos ni repetidos con cualquier límite', () => {
  for (let u = 1; u <= 99; u++) { const l = Array.from({ length: 450 }, (_, i) => P('p' + i, { ingreso: new Date(Date.UTC(2026, 11, 30) - i * 864e5).toISOString().slice(0, 10) })), t = c.tramos(l, '2026-12-30', u);
    assert.equal(t.reduce((s, x) => s + x.n, 0), 450, 'límite ' + u); t.forEach((x, i) => i && assert.equal(x.a, t[i - 1].b + 1, 'límite ' + u)); }
});
test('lo nuevo mal escrito se repara y nunca impide abrir la lista', () => {
  const mal = { app: 'pacientes-internados', v: 2, umbral: 7, ultimaCopia: null, agenda: [{ id: 'x', fecha: '2026-02-31' }, { id: 'y', fecha: '2026-12-30', hora: 7 }, null], unidades: 'no', guardias: [{ id: 'g', cuando: 'ayer' }],
    pacientes: [P('a', { tratamientos: [null, { id: 't', nombre: 'X', horas: ['8', '08:00'] }], evoluciones: {}, pase: 3, alergias: 5, direccion: 7 })] };
  const r = leer(JSON.stringify(mal)); assert.deepEqual(r.agenda, [{ id: 'y', fecha: '2026-12-30', hora: '', tipo: '', titulo: '', paciente: '', hecho: false }]); assert.deepEqual([r.unidades, r.guardias], [[], []]);
  assert.deepEqual(r.pacientes[0].tratamientos[0].horas, ['08:00']); assert.equal(r.pacientes[0].direccion, ''); assert.deepEqual([r.pacientes[0].evoluciones, r.pacientes[0].alergias, r.pacientes[0].pase], [[], '', { estado: '', nota: '' }]);
  const vieja = leer(JSON.stringify({ app: 'pacientes-internados', v: 2, umbral: 7, ultimaCopia: null, pacientes: [P('a')] })); assert.deepEqual(vieja.pacientes, [P('a')]); assert.ok(!('agenda' in vieja));
});
test('comparar, buscar y Excel ven lo nuevo', () => {
  const a = P('a'), b = P('a', { evoluciones: [{ id: 'e', cuando: '2026-12-02 08:00', texto: 'Afebril' }], alergias: 'Penicilina', tratamientos: [TR()] });
  assert.equal(comparar([a], [b]).cambian.length, 1); assert.equal(comparar([a], [{ ...a, falta: '', evoluciones: [], listo: false }]).cambian.length, 0);
  assert.ok(buscador('penicilina')(b) && buscador('afebril')(b) && buscador('dipirona')(b) && !buscador('penicilina')(a)); assert.ok(buscador('jardin')(P('a', { direccion: 'Rua Jardín 123' })));
  assert.equal(hojasExcel([a], '2026-12-30').length, 3); assert.deepEqual(hojasExcel([b], '2026-12-30', { agenda: [{ fecha: '2026-12-30', hora: '08:00', titulo: 'Eco', paciente: 'a', hecho: true }] }).slice(3).map(h => [h.nombre, h.filas.length]), [['Tratamientos', 1], ['Evolución', 1], ['Agenda', 1]]);
  assert.deepEqual(c.contar(['Neumonía', 'neumonia ', '', 'Otra'], normal), [{ texto: 'Neumonía', n: 2 }, { texto: 'Otra', n: 1 }]);
});
