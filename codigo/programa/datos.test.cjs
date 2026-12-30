const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const { abrirDatos, hoy } = require('./datos.cjs');
const dir = () => fs.mkdtempSync(path.join(os.tmpdir(), 'pac-'));
const P = (id, x = {}) => ({ id, nombre: 'N ' + id, edad: 3, cpf: '', cama: '', ingreso: '2026-12-01', diagnostico: '', medicamento: '', alta: '', listo: false, ...x });
const L = (pacientes, x = {}) => JSON.stringify({ app: 'pacientes-internados', v: 2, pacientes, umbral: 7, ultimaCopia: null, ...x });
test('guarda y devuelve lo mismo, también tras cerrar', () => {
  const d = dir(), a = abrirDatos(d); assert.equal(a.leerLista(), null);
  const l = L([P('b', { edad: '', medicamento: "uno\n28/12/2026: d'os \"x\"; DROP TABLE pacientes" }), P('a', { listo: true, otro: [1] })], { umbral: 9, ultimaCopia: '2026-12-01' });
  a.escribirLista(l); assert.equal(a.leerLista(), l); a.cerrar();
  const b = abrirDatos(d); assert.equal(b.leerLista(), l); assert.equal(b.aviso, ''); b.cerrar();
});
test('historial: borrados con sus últimos datos; todo o nada', () => {
  const a = abrirDatos(dir()); a.escribirLista(L([P('a'), P('b')])); a.escribirLista(L([P('a', { cama: '5' }), P('b')])); a.escribirLista(L([P('b')]));
  assert.deepEqual(a.borrados().map(x => x.paciente), [P('a', { cama: '5' })]);
  const antes = a.leerLista(); assert.throws(() => a.escribirLista(L([P('c'), P('c')]))); assert.throws(() => a.escribirLista('{}')); assert.equal(a.leerLista(), antes);
  a.escribirLista(L([P('b'), P('a')])); assert.equal(a.borrados().length, 0); a.cerrar();
});
test('base dañada: se aparta y vuelve la copia del día', () => {
  const d = dir(), a = abrirDatos(d); a.escribirLista(L([P('a')])); a.copiaDiaria(); a.copiaDiaria(); assert.deepEqual(a.dias(), [hoy()]); assert.equal(a.deDia(hoy()), L([P('a')])); assert.throws(() => a.deDia('../x')); a.cerrar();
  fs.writeFileSync(path.join(d, 'pacientes.db'), 'basura '.repeat(3000));
  const b = abrirDatos(d); assert.match(b.aviso, /dañada/); assert.equal(b.leerLista(), L([P('a')])); assert.ok(fs.readdirSync(d).some(n => n.startsWith('danada-'))); b.cerrar();
});
test('dañada y sin copias avisa y abre vacía; ajustes sueltos', () => {
  const d = dir(); fs.writeFileSync(path.join(d, 'pacientes.db'), 'basura '.repeat(3000));
  const b = abrirDatos(d); assert.match(b.aviso, /no había copias/); assert.equal(b.leerLista(), null); b.escribir('k', 'v'); assert.equal(b.leer('k'), 'v'); b.escribir('k', null); assert.equal(b.leer('k'), null); b.cerrar();
});
test('quinientos pacientes se guardan rápido', () => {
  const a = abrirDatos(dir()), l = Array.from({ length: 500 }, (_, i) => P('p' + i, { medicamento: 'x\n'.repeat(40) })); a.escribirLista(L(l)); l[3].cama = '9';
  const t = Date.now(); a.escribirLista(L(l)); a.leerLista(); assert.ok(Date.now() - t < 250, Date.now() - t + ' ms'); a.cerrar();
});
