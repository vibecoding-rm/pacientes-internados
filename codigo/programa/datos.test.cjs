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
/* El mejor de tres, con un límite de unas tres veces lo normal (cifrados: 270 ms), para que no dependa de lo ocupada que esté la computadora. */
const mejorDeTres = fn => Math.min(...[1, 2, 3].map(i => { const t = Date.now(); fn(i); return Date.now() - t; }));
test('quinientos pacientes se guardan rápido', () => {
  const a = abrirDatos(dir()), l = Array.from({ length: 500 }, (_, i) => P('p' + i, { medicamento: 'x\n'.repeat(40) })); a.escribirLista(L(l));
  const ms = mejorDeTres(i => { l[3].cama = String(i); a.escribirLista(L(l)); a.leerLista(); }); assert.ok(ms < 250, ms + ' ms'); a.cerrar();
});
test('un cambio de pendiente registra la versión previa',()=>{
  const a=abrirDatos(dir());
  a.escribirLista(L([P('a',{falta:'control'})]));
  a.escribirLista(L([P('a',{falta:''})]));
  assert.equal(a.historial('a')[0].previa.falta,'control');
  assert.deepEqual(a.historial('b'),[]);
  a.cerrar();
});

const F = 'una frase de prueba', L3 = x => L([P('a', { nombre: 'Zulmira Inventada', cpf: '529.982.247-25', falta: 'Radiografía', edad: 0 })], x);
const bytes = d => fs.readdirSync(d, { recursive: true }).map(n => path.join(d, n)).filter(n => fs.statSync(n).isFile()).map(n => fs.readFileSync(n).toString('latin1')).join('');
test('camas, agenda y pases se guardan con la lista y van en la copia diaria', () => {
  const d = dir(), a = abrirDatos(d), l = L([P('a')], { camas: [{ nombre: 'UTI', camas: ['1'] }], agenda: [{ id: 'x', titulo: 'Eco' }] });
  a.escribirLista(l); assert.equal(a.leerLista(), l); a.copiaDiaria(); assert.equal(a.deDia(hoy()), l);
  a.escribirLista(L([P('a')])); assert.equal(a.leerLista(), L([P('a')])); a.cerrar();
});
test('cifrar la base: nada legible en ningún archivo, y vuelve igual', async () => {
  const d = dir(), a = abrirDatos(d); a.escribirLista(L3({ agenda: [{ id: 'q', titulo: 'Ecografía secreta' }] })); a.escribir('borradores', 'Zulmira borrador'); a.copiaDiaria();
  const l = a.leerLista(); a.escribirLista(l.replace('Radiograf', 'Tomograf')); a.escribirLista(l);
  assert.match(bytes(d), /Zulmira/);
  await assert.rejects(a.cifrarBase('corta')); assert.deepEqual(await a.cifrarBase(F), []);
  assert.doesNotMatch(bytes(d), /Zulmira|529\.982|Radiograf|Tomograf|secreta/);
  assert.equal(a.leerLista(), l); assert.equal(a.deDia(hoy()), l); assert.equal(a.leer('borradores'), 'Zulmira borrador'); assert.equal(a.historial('a').length, 2); assert.match(a.historial('a')[0].previa.falta, /Tomograf/);
  a.escribirLista(l.replace('Inventada', 'Cambiada')); a.escribirLista(l); a.copiaDiaria(); a.cerrar(); assert.doesNotMatch(bytes(d), /Zulmira|Cambiada/);
  const b = abrirDatos(d); assert.equal(b.aviso, ''); assert.deepEqual(b.seguridad(), { cifrada: true, abierta: false, sola: false });
  assert.throws(() => b.leerLista(), /BLOQUEADA/); assert.throws(() => b.escribirLista(l), /BLOQUEADA/); assert.throws(() => b.borrados().length || b.leer('borradores'), /BLOQUEADA/); assert.equal(b.leer('idioma'), null);
  assert.equal(await b.abrirBoveda('otra frase cualquiera'), false); assert.equal(b.abrirConClave(Buffer.alloc(32)), false); assert.equal(await b.abrirBoveda(F), true); assert.equal(b.leerLista(), l);
  assert.equal(await b.cambiarFrase('mala mala mala', 'x'.repeat(12)), false); assert.equal(await b.cambiarFrase(F, 'la segunda frase'), true); assert.equal(b.deDia(hoy()), l);
  { const { DatabaseSync } = require('node:sqlite'), dia = new DatabaseSync(path.join(d, 'copias-diarias', `pacientes-${hoy()}.db`)), v = dia.prepare("SELECT valor FROM ajustes WHERE clave='x:boveda'").get().valor; dia.close(); assert.equal(await require('./cripto.cjs').desenvolver(v, F), null); }
  const k = Buffer.from(b.clave()); b.cerrarBoveda(); assert.throws(() => b.leerLista(), /BLOQUEADA/);
  assert.equal(await b.abrirBoveda(F), false); assert.equal(b.abrirConClave(k), true); assert.equal(await b.quitarCifrado('no es esta frase'), null); assert.deepEqual(await b.quitarCifrado('la segunda frase'), []);
  assert.equal(b.leerLista(), l); assert.equal(b.deDia(hoy()), l); assert.ok(!b.seguridad().cifrada); b.cerrar();
});
test('un dato cifrado movido a otra ficha no abre', async () => {
  const d = dir(), a = abrirDatos(d); a.escribirLista(L([P('a'), P('b')])); await a.cifrarBase(F); a.cerrar();
  const { DatabaseSync } = require('node:sqlite'), x = new DatabaseSync(path.join(d, 'pacientes.db')); x.exec("DROP TRIGGER al_cambiar; UPDATE pacientes SET nombre=(SELECT nombre FROM pacientes WHERE id='b') WHERE id='a'"); x.close();
  const b = abrirDatos(d); await b.abrirBoveda(F); assert.throws(() => b.leerLista()); b.cerrar();
});
test('base cifrada y dañada: vuelve la copia, que pide la misma contraseña', async () => {
  const d = dir(), a = abrirDatos(d); a.escribirLista(L3()); await a.cifrarBase(F); a.copiaDiaria(); a.cerrar(); fs.writeFileSync(path.join(d, 'pacientes.db'), 'basura '.repeat(3000));
  const b = abrirDatos(d); assert.match(b.aviso, /dañada/); assert.equal(await b.abrirBoveda(F), true); assert.equal(b.leerLista(), L3()); b.cerrar();
});
test('quinientos pacientes cifrados se guardan rápido', async () => {
  const a = abrirDatos(dir()), l = Array.from({ length: 500 }, (_, i) => P('p' + i, { medicamento: 'x\n'.repeat(40) })); a.escribirLista(L(l)); await a.cifrarBase(F);
  const ms = mejorDeTres(i => { l[3].cama = String(i); a.escribirLista(L(l)); a.leerLista(); }); assert.ok(ms < 800, ms + ' ms'); a.cerrar();
});
