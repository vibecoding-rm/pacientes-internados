/* El recorrido entero, igual para los dos programas: Electron (prueba-escritorio.cjs) y Tauri (prueba-tauri.cjs).
   Todo con pacientes inventados, en una carpeta temporal. */
const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const assert = require('node:assert/strict');
const { abrirDatos, hoy } = require('./datos.cjs');
const FRASE = 'frase inventada larga 1', WIN = process.platform === 'win32';
const paciente = (id, nombre, cama, otros) => ({ id, nombre, edad: 41, cpf: '', cama, ingreso: hoy(), alta: '', medicamento: '', diagnostico: 'Prueba', listo: false, falta: '', ...otros });

/* Una carpeta nueva con una base creada por la versión de Electron. */
function preparar() {
  const perfil = fs.mkdtempSync(path.join(os.tmpdir(), 'yaydeling-test-')), usb = path.join(perfil, 'unidad'), fuera = path.join(perfil, 'fuera');
  fs.mkdirSync(usb); fs.mkdirSync(fuera);
  const db = abrirDatos(path.join(perfil, 'datos'));
  db.escribirLista(JSON.stringify({ app: 'pacientes-internados', v: 2, pacientes: [paciente('demo', 'Ejemplo Inventado', 'Cama 12', { falta: 'Control' }), paciente('dos', 'Segundo Inventado', 'Cama 3')], umbral: 7, ultimaCopia: null }));
  db.escribir('idioma', 'es'); db.cerrar();
  return { perfil, usb, fuera };
}
/* `run(fn, ...datos)` ejecuta la función dentro de la página; `captura()` devuelve un PNG; `errores` recoge los de la consola. */
async function recorrer({ perfil, usb, fuera }, { run, captura, errores }) {
  const pasos = [], paso = t => { pasos.push(t); if (process.env.GUARDAR) console.log('·', t); };
  const duerme = ms => new Promise(r => setTimeout(r, ms));
  let paciencia = 1000;
  async function espera(fn, ...a) { for (let i = 0; i < 160; i++) { const v = await Promise.race([run(fn, ...a).catch(() => null), duerme(paciencia)]); if (v) return v; await duerme(50); } throw new Error('No llegó: ' + fn + JSON.stringify(a)); }
  const hay = sel => espera(s => !!document.querySelector(s), sel);
  const toca = async sel => { await hay(sel); await run(s => { document.querySelector(s).click(); }, sel); await duerme(60); };
  /* Con el botón se espera más: si la página tarda en contestar, repetirlo sería pulsar dos veces. */
  const boton = async (texto, dentro = 'body') => { paciencia = 10000; await espera((t, d) => { const b = [...(document.querySelector(d)?.querySelectorAll('button') ?? [])].find(x => x.textContent.trim() === t && !x.disabled && x.offsetParent); if (b) b.click(); return !!b; }, texto, dentro); paciencia = 1000; await duerme(60); };
  const pon = async (sel, valor) => { await hay(sel); await run((s, v) => { const c = document.querySelector(s); c.focus(); c.value = v; c.dispatchEvent(new Event('input', { bubbles: true })); c.dispatchEvent(new Event('change', { bubbles: true })); }, sel, valor); await duerme(40); };
  const lista = () => run(() => JSON.parse(window.programa.leer('pacientes-internados-v2')));
  const demo = async () => (await lista()).pacientes.find(p => p.id === 'demo');
  const legibles = (...palabras) => { const mal = []; const mira = d => { for (const f of fs.readdirSync(d, { withFileTypes: true })) { const r = path.join(d, f.name); if (f.isDirectory()) mira(r); else if (palabras.some(p => fs.readFileSync(r).includes(p))) mal.push(f.name); } }; mira(path.join(perfil, 'datos')); return mal; };
  const guardado = async (dentro, sufijo) => { const m = await espera((d, s) => { const t = document.querySelector(d + ' [role=status]')?.textContent ?? ''; return t.includes(s) && t; }, dentro, sufijo); const n = fs.readdirSync(fuera).find(x => x.endsWith(sufijo)); assert.ok(n, m); return path.join(fuera, n); };
  const foto = async n => { if (process.env.GUARDAR) { await duerme(500); fs.writeFileSync(path.join(process.env.GUARDAR, n + '.png'), await captura()); } };
  try {
    await hay('.carta'); assert.equal(await run(() => document.querySelectorAll('.carta').length), 2);
    await toca('.carta[data-id=demo]'); await toca('.pendiente input');
    assert.equal(await run(() => window.programa.historial('demo')[0].previa.falta), 'Control'); paso('ficha e historial');

    await pon('#c-resumen input[placeholder="Ninguna anotada"]', 'Penicilina');
    await toca('#p-medicacion'); await boton('Poner tratamiento');
    await pon('#c-medicacion form input[maxlength="120"]', 'Dipirona'); await pon('#c-medicacion form input[placeholder="500 mg"]', '500 mg'); await pon('#c-medicacion form select', '0');
    await boton('Guardar tratamiento'); await boton('Dar ahora');
    await toca('#p-datos'); await pon('#c-datos input[name=direccion]', 'Rua Inventada 123'); await foto('direccion');
    let p = await demo(); assert.equal(p.direccion, 'Rua Inventada 123'); assert.equal(p.alergias, 'Penicilina'); assert.equal(p.tratamientos[0].tomas.length, 1); assert.match(p.medicamento, /Dipirona 500 mg/); paso('alergias, tratamiento y toma');
    await toca('#p-evolucion'); await pon('#c-evolucion textarea', 'Mejor que ayer'); await pon('#c-evolucion .signos input', '120/80'); await boton('Guardar evolución');
    p = await demo(); assert.equal(p.evoluciones[0].texto, 'Mejor que ayer'); assert.equal(p.evoluciones[0].ta, '120/80'); await foto('ficha');
    await pon('#c-evolucion textarea', 'Nota sin guardar'); await toca('#p-resumen'); await boton('Cerrar', 'aside');
    assert.equal((await demo()).evoluciones.length, 2, 'cerrar la ficha guarda la nota'); paso('evolución');

    await toca('[data-ir=camas]'); await boton('Poner mis camas'); await pon('dialog[open] input[placeholder="1-12"]', '1-12'); await boton('Guardar camas');
    await espera(() => document.querySelectorAll('.plaza').length === 12);
    await run(() => { document.querySelector('.ocupada [data-id=demo]').closest('.ocupada').querySelector('.mover').click(); }); await duerme(80);
    await toca('.ocupada [data-id=dos]');
    assert.deepEqual((await lista()).pacientes.map(x => [x.id, x.cama]).sort(), [['demo', 'Cama 3'], ['dos', 'Cama 12']]); await foto('camas'); paso('mapa de camas y cambio de cama');

    await toca('[data-ir=agenda]'); await pon('.dia form input', 'Radiografía'); await boton('Anotar en este día');
    assert.equal((await lista()).agenda[0].titulo, 'Radiografía'); await foto('agenda'); paso('agenda');
    await toca('[data-ir=guardia]'); await toca('[data-guardia=demo] .grave'); await pon('[data-guardia=demo] textarea', 'Vigilar fiebre'); await boton('Cerrar pase'); await pon('dialog[open] input', 'Turno inventado'); await boton('Guardar pase');
    const g = (await lista()).guardias[0]; assert.equal(g.entrega, 'Turno inventado'); assert.equal(g.pacientes[0].estado, 'grave'); assert.equal(g.pacientes[0].nota, 'Vigilar fiebre'); await foto('guardia'); paso('pase de guardia');
    await toca('[data-ir=inicio]'); await hay('.caja'); await foto('inicio');

    await toca('[data-ir=pizarra]');
    const estado = await run(() => window.programa.elegirCarpeta()); assert.equal(estado.error, '');
    const archivo = path.join(usb, `pacientes-${hoy()}.json`); let copia = JSON.parse(fs.readFileSync(archivo, 'utf8'));
    assert.equal(copia.agenda.length, 1); assert.equal(copia.pacientes.find(x => x.id === 'demo').alergias, 'Penicilina'); assert.equal(copia.pacientes.find(x => x.id === 'demo').direccion, 'Rua Inventada 123');
    assert.equal(await run(() => JSON.parse(window.programa.deDia(window.programa.dias()[0])).guardias.length), 1);
    fs.renameSync(usb, usb + '-fuera'); assert.ok((await run(() => window.programa.respaldar())).error);
    fs.renameSync(usb + '-fuera', usb); assert.equal((await run(() => window.programa.respaldar())).error, ''); paso('copia diaria, USB y reconexión');

    await toca('[data-ir=exportar]');
    const medidas = {};
    for (const [valor, nombre] of [['internados', 'pacientes-internados'], ['guardia', 'pase-de-guardia']]) {
      await toca(`dialog[open] input[value=${valor}]`); await boton('Guardar PDF', 'dialog[open]');
      const r = await guardado('dialog[open]', `${nombre}-${hoy()}.pdf`), b = fs.readFileSync(r); assert.equal(b.subarray(0, 4).toString(), '%PDF');
      medidas[valor] = b.toString('latin1').match(/\/MediaBox\s*\[\s*0\s+0\s+([\d.]+)\s+([\d.]+)/).slice(1).map(Number);
    }
    assert.ok(medidas.internados[0] > medidas.internados[1], 'la lista sale apaisada'); assert.ok(medidas.guardia[0] < medidas.guardia[1], 'el pase sale vertical');
    await boton('Guardar Excel', 'dialog[open]'); assert.equal(fs.readFileSync(await guardado('dialog[open]', '.xlsx')).subarray(0, 2).toString(), 'PK');
    await boton('Cerrar', 'dialog[open]'); await toca('.carta[data-id=demo]'); await boton('Informe'); await boton('Guardar PDF', 'dialog[open]'); await guardado('dialog[open]', `resumen-ejemplo-inventado-${hoy()}.pdf`); await boton('Cerrar', 'dialog[open]'); await boton('Cerrar', 'aside'); paso('PDF de lista, pase y paciente, y Excel');

    await toca('[data-ir=copias]'); await foto('copias'); await pon('dialog[open] input[type=password]', 'clave de ejemplo'); await pon('dialog[open] input[autocomplete=new-password]', 'clave de ejemplo'); await boton('Guardar copia', 'dialog[open]');
    const manual = await espera(() => document.querySelector('dialog[open] .estado b')?.textContent), cifrada = fs.readFileSync(path.join(fuera, manual), 'utf8'); assert.equal(JSON.parse(cifrada).protegida, 1); assert.ok(!cifrada.includes('Inventado'));
    await boton('Cerrar', 'dialog[open]');
    const vieja = JSON.stringify({ app: 'pacientes-internados', v: 2, umbral: 7, ultimaCopia: null, pacientes: [paciente('viejo', 'Copia Antigua', '')] }); /* como las de la 1.1: sin camas, agenda ni pases */
    const elegir = async (texto, clave) => { await toca('[data-ir=copias]'); await pon('dialog[open] input[type=password]', clave); await run(t => { const c = document.querySelector('dialog[open] input[type=file]'), d = new DataTransfer(); d.items.add(new File([t], 'copia.json')); c.files = d.files; c.dispatchEvent(new Event('change', { bubbles: true })); }, texto); };
    await elegir(cifrada, 'incorrecta'); await espera(() => /contraseña incorrecta/.test(document.querySelector('dialog[open] [role=alert]')?.textContent)); await boton('Cerrar', 'dialog[open]');
    await elegir('esto no es una copia', ''); await espera(() => { const t = document.querySelector('dialog[open] [role=alert]')?.textContent; return t && !/contraseña/.test(t); }); await boton('Cerrar', 'dialog[open]');
    await elegir(vieja, ''); await boton('Restaurar y quitar 2', 'dialog[open]'); await hay('.carta[data-id=viejo]');
    let d = await lista(); assert.deepEqual([d.pacientes.length, d.unidades.length, d.agenda.length, d.guardias.length], [1, 1, 1, 1], 'una copia antigua no borra camas, agenda ni pases');
    if (await run(() => !!document.querySelector('dialog[open]'))) await boton('Cerrar', 'dialog[open]');
    await elegir(cifrada, 'clave de ejemplo'); await boton('Restaurar y quitar 1', 'dialog[open]'); await hay('.carta[data-id=demo]'); assert.equal((await demo()).alergias, 'Penicilina');
    if (await run(() => !!document.querySelector('dialog[open]'))) await boton('Cerrar', 'dialog[open]'); paso('copia cifrada, contraseña equivocada, archivo malo, copia antigua y restaurar');

    await toca('[data-ir=ajustes]'); assert.ok(legibles('Inventado').length, 'antes de cifrar el nombre se lee en el disco');
    await boton('Poner contraseña', 'dialog[open]');
    for (const i of [0, 1]) await run((i, v) => { const c = document.querySelectorAll('dialog[open] input[type=password]')[i]; c.value = v; c.dispatchEvent(new Event('input', { bubbles: true })); }, i, FRASE);
    await run(sola => { for (const c of document.querySelectorAll('dialog[open] form input[type=checkbox]')) { const quiero = sola || c === document.querySelector('dialog[open] form input[type=checkbox]'); if (c.checked !== quiero) c.click(); } }, false);
    await foto('contrasena'); await boton('Cifrar mi lista', 'dialog[open]'); await espera(() => window.programa.seguridad().cifrada && [...document.querySelectorAll('dialog[open] button')].some(b => b.textContent.trim() === 'Bloquear ahora'));
    assert.deepEqual(legibles('Inventado', 'Rua Inventada', 'Penicilina', 'Dipirona', 'Radiograf', 'Vigilar fiebre'), [], 'nada legible en el disco');
    if (WIN) assert.equal(JSON.parse(fs.readFileSync(archivo.replace('.json', '-aes.json'), 'utf8')).protegida, 1);
    await foto('seguridad'); paso('cifrado del disco, las copias y la USB');

    await boton('Bloquear ahora', 'dialog[open]'); await hay('input[aria-describedby=fallaClave]'); await foto('cerrada');
    assert.equal(await run(() => document.body.textContent.includes('Inventado')), false);
    assert.ok(await run(() => { try { return !JSON.parse(window.programa.leer('pacientes-internados-v2'))?.pacientes; } catch { return true; } }), 'cerrada no entrega la lista');
    await pon('input[type=password]', 'esta no es la buena'); await toca('form .sol'); await espera(() => document.querySelector('#fallaClave').textContent.length > 5);
    await pon('input[type=password]', FRASE); await toca('form .sol'); await hay('.carta');
    p = await demo(); assert.equal(p.alergias, 'Penicilina'); assert.equal((await lista()).guardias.length, 1); assert.equal(await run(() => window.programa.historial('demo').some(h => h.previa.falta === 'Control')), true); paso('bloquear, contraseña equivocada y volver a abrir');

    await run(() => { window.programa.escribir('idioma', 'pt'); location.reload(); }); await espera(() => document.documentElement.lang === 'pt-BR' && document.querySelector('.carta'));
    for (const v of ['inicio', 'camas', 'agenda', 'guardia', 'altas', 'pizarra']) { await toca(`[data-ir=${v}]`); await duerme(60); } await foto('portugues'); paso('las seis pantallas en portugués');
    await toca('.principal.anota'); await pon('#n-nombre', 'Nova Inventada'); await pon('#n-direccion', 'Avenida Inventada 45'); await foto('nuevo'); await toca('.nuevo footer button');
    await espera(() => JSON.parse(window.programa.leer('pacientes-internados-v2')).pacientes.some(x => x.nombre === 'Nova Inventada' && x.direccion === 'Avenida Inventada 45')); paso('paciente nuevo con dirección');
    assert.deepEqual(errores, []);
    if (process.env.GUARDAR) for (const f of fs.readdirSync(fuera)) fs.copyFileSync(path.join(fuera, f), path.join(process.env.GUARDAR, f));
  } catch (x) { await foto('fallo').catch(() => {}); console.error('Falló después de: ' + pasos.at(-1), errores); throw x; }
  return pasos;
}
module.exports = { preparar, recorrer, FRASE };
