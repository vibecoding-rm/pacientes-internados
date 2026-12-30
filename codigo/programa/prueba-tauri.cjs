/* El mismo recorrido contra el programa de Tauri ya compilado, y después abre su base con el código de Electron.
   npm run prueba:tauri [-- ruta\\del.exe]. Con GUARDAR=<carpeta> deja allí los PDF, el Excel y las capturas. */
const { spawn, execFileSync } = require('node:child_process');
const fs = require('node:fs'), path = require('node:path'), net = require('node:net');
const assert = require('node:assert/strict');
const { preparar, recorrer, FRASE } = require('./recorrido.cjs');
const { abrirDatos } = require('./datos.cjs');
const exe = process.argv[2] ?? path.join(__dirname, '../src-tauri/target/release/yaydeling.exe');
const duerme = ms => new Promise(r => setTimeout(r, ms));
const libre = () => new Promise(r => { const s = net.createServer().listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => r(p)); }); });

/* Arranca el programa y se conecta a su página. Windows pausa las ventanas tapadas por otras: aquí no, para que la prueba no dependa de eso. */
async function arrancar(c, ...mas) {
  const puerto = await libre(), inicio = Date.now(), errores = [];
  const hijo = spawn(exe, ['--prueba', `--datos=${c.perfil}`, ...mas, ...(c.antes ? [`--antes=${c.antes}`] : []), ...(c.usb ? [`--usb=${c.usb}`, `--fuera=${c.fuera}`] : [])], { env: { ...process.env, WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: `--remote-debugging-port=${puerto} --disable-features=CalculateNativeWinOcclusion` }, stdio: 'inherit' });
  const salida = new Promise(r => hijo.on('exit', r));
  let pagina; /* en una máquina recién instalada, el primer arranque de WebView2 puede tardar mucho */
  while (!pagina && hijo.exitCode === null && Date.now() - inicio < 60000) { await duerme(50); pagina = await fetch(`http://127.0.0.1:${puerto}/json`).then(r => r.json()).then(l => l.find(x => x.type === 'page' && x.url.startsWith('http://tauri.localhost')), () => null); }
  if (!pagina) {
    const mira = (cmd, a) => { try { return execFileSync(cmd, a, { encoding: 'utf8' }); } catch (x) { return String(x.message); } };
    console.error('Salida:', hijo.exitCode, '| páginas:', await fetch(`http://127.0.0.1:${puerto}/json`).then(r => r.text(), x => String(x.cause ?? x)));
    console.error(mira('tasklist', ['/V', '/FO', 'CSV', '/FI', 'IMAGENAME eq yaydeling.exe']), 'WebView2:', mira('tasklist', ['/FI', 'IMAGENAME eq msedgewebview2.exe']));
    console.error('Perfil:', fs.readdirSync(c.perfil, { recursive: true }).slice(0, 25).join(', '));
    console.error(mira('reg', ['query', 'HKLM\\SOFTWARE\\WOW6432Node\\Microsoft\\EdgeUpdate\\Clients\\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}', '/v', 'pv']));
    hijo.kill(); throw new Error('El programa no abrió su página');
  }
  if (process.env.GITHUB_ACTIONS) console.log(`· página en ${Date.now() - inicio} ms`);
  const ws = new WebSocket(pagina.webSocketDebuggerUrl), espera = new Map(); let n = 0, cogida;
  await new Promise((r, x) => { ws.onopen = r; ws.onerror = x; });
  ws.onmessage = ({ data }) => {
    const m = JSON.parse(data);
    if (m.id) { const [bien, mal] = espera.get(m.id); espera.delete(m.id); m.error ? mal(new Error(m.error.message)) : bien(m.result); }
    else if (m.method === 'Input.dragIntercepted') cogida?.(m.params.data);
    else if (m.method === 'Runtime.exceptionThrown') errores.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
    else if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errores.push(m.params.args.map(a => a.value ?? a.description).join(' '));
    else if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error') errores.push(m.params.entry.text + ' ' + (m.params.entry.url ?? ''));
  };
  ws.onclose = () => { for (const [, mal] of espera.values()) mal(new Error('Se cerró')); espera.clear(); };
  const cdp = (method, params = {}) => new Promise((r, x) => { espera.set(++n, [r, x]); ws.send(JSON.stringify({ id: n, method, params })); });
  await cdp('Runtime.enable'); await cdp('Log.enable');
  const run = async (fn, ...a) => {
    const r = await cdp('Runtime.evaluate', { expression: `(${fn})(...${JSON.stringify(a)})`, awaitPromise: true, returnByValue: true, userGesture: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
    return r.result.value;
  };
  const captura = async () => Buffer.from((await cdp('Page.captureScreenshot', { format: 'png' })).data, 'base64');
  /* Arrastrar de verdad por la página: pulsa, mueve y suelta. Windows no interviene, para no mover el ratón de nadie. */
  const arrastrar = async (desde, hasta) => {
    const centro = s => run(s => { const x = document.querySelector(s); x.scrollIntoView({ block: 'nearest' }); const r = x.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + Math.min(r.height / 2, 60) }; }, s);
    await cdp('Input.setInterceptDrags', { enabled: true });
    const a = await centro(desde), datos = new Promise((r, x) => { cogida = r; setTimeout(() => x(new Error('No se pudo coger ' + desde)), 5000).unref(); });
    await cdp('Input.dispatchMouseEvent', { type: 'mousePressed', ...a, button: 'left', buttons: 1, clickCount: 1 });
    for (const d of [4, 12]) await cdp('Input.dispatchMouseEvent', { type: 'mouseMoved', x: a.x + d, y: a.y + d, button: 'left', buttons: 1 });
    const data = await datos, b = await centro(hasta);
    for (const type of ['dragEnter', 'dragOver', 'drop']) await cdp('Input.dispatchDragEvent', { type, ...b, data });
    await cdp('Input.dispatchMouseEvent', { type: 'mouseReleased', ...b, button: 'left' }); await cdp('Input.setInterceptDrags', { enabled: false });
  };
  return { hijo, salida, arrastrar, run, captura, cdp, errores, tardo: Date.now() - inicio };
}
module.exports = { arrancar, duerme };

if (require.main === module) (async () => {
  const c = preparar(); let t;
  const limite = setTimeout(() => { console.error('Tiempo agotado'); t?.hijo.kill(); process.exitCode = 1; }, process.env.GITHUB_ACTIONS ? 300000 : 100000);
  try {
    t = await arrancar(c);
    const pasos = await recorrer(c, t);

    assert.deepEqual(await t.run(async () => { const r = {}; for (const [n, u] of [['internet', 'https://example.com/'], ['ipc', 'http://ipc.localhost/x']]) r[n] = await fetch(u).then(() => 'pasó', () => 'bloqueado'); return r; }), { internet: 'bloqueado', ipc: 'bloqueado' }); pasos.push('sin internet');
    for (const k of ['boveda', 'llaveroTauri', 'usbProtegida', 'carpeta']) assert.equal(await t.run(k => { try { window.programa.leer(k); return 'pasó'; } catch (x) { return x.message; } }, k), 'No permitido');
    pasos.push('claves fuera del alcance de la página');

    /* Con «abrir sin preguntar» la clave queda en la cuenta de Windows: se cierra, se abre y no pide nada. */
    assert.equal((await t.run(() => window.programa.recordar(true))).sola, true);
    await t.run(() => { const d = JSON.parse(window.programa.leer('pacientes-internados-v2')); d.pacientes[0].diagnostico = 'Último cambio'; window.programa.escribir('pacientes-internados-v2', JSON.stringify(d)); });
    t.run(() => window.programa.cerrar()).catch(() => {}); assert.equal(await t.salida, 0); pasos.push('cierre limpio');
    t = await arrancar(c);
    for (let i = 0; i < 100 && !await t.run(() => !!document.querySelector('.carta')); i++) await duerme(50);
    assert.equal(await t.run(() => JSON.parse(window.programa.leer('pacientes-internados-v2')).pacientes[0].diagnostico), 'Último cambio');
    assert.deepEqual(t.errores, []); pasos.push(`abre sola con la cuenta de Windows (${t.tardo} ms)`);

    /* Cerrar con la X a medio escribir: lo de las casillas se guarda y la nota de evolución espera como borrador. */
    await t.run(() => document.querySelector('.carta[data-id=demo]').click()); await duerme(300);
    const escribe = (sel, v) => t.run((s, v) => { const c = document.querySelector(s); c.focus(); c.value = v; c.dispatchEvent(new Event('input', { bubbles: true })); }, sel, v);
    await escribe('#c-resumen input[name=alergias]', 'Látex'); await t.run(() => document.querySelector('#p-evolucion').click()); await duerme(100); await escribe('#c-evolucion textarea', 'A medias'); await duerme(50);
    execFileSync('taskkill', ['/PID', String(t.hijo.pid)]); /* sin /F pide cerrar la ventana, igual que la X */
    assert.equal(await t.salida, 0);
    t = await arrancar(c); for (let i = 0; i < 100 && !await t.run(() => !!document.querySelector('.carta')); i++) await duerme(50);
    assert.equal(await t.run(() => JSON.parse(window.programa.leer('pacientes-internados-v2')).pacientes.find(p => p.id === 'demo').alergias), 'Látex');
    await t.run(() => document.querySelector('.carta[data-id=demo]').click()); await duerme(300); await t.run(() => document.querySelector('#p-evolucion').click()); await duerme(100);
    assert.equal(await t.run(() => document.querySelector('#c-evolucion textarea').value), 'A medias'); assert.deepEqual(t.errores, []); pasos.push('cerrar con la X a medio escribir');
    t.run(() => window.programa.cerrar()).catch(() => {}); await t.salida;

    /* Si la página se queda en blanco al arrancar, el programa la vuelve a cargar solo. */
    t = await arrancar(c, '--en-blanco'); await duerme(1500);
    assert.equal(await t.run(() => !!document.querySelector('.carta')), false);
    for (let i = 0; i < 160 && !await t.run(() => !!document.querySelector('.carta')).catch(() => false); i++) await duerme(50);
    assert.equal(await t.run(() => document.querySelectorAll('.carta').length), 2); pasos.push('se recupera de una página en blanco');
    t.run(() => window.programa.cerrar()).catch(() => {}); await t.salida;

    /* Con una USB que tarda 2 segundos, la pantalla sigue leyendo y guardando mientras copia. */
    t = await arrancar(c, '--usb-lenta'); for (let i = 0; i < 100 && !await t.run(() => !!document.querySelector('.carta')); i++) await duerme(50);
    const [espera, copia, error] = await t.run(async () => {
      const k = 'pacientes-internados-v2', ini = performance.now(), copiando = window.programa.respaldar(); let peor = 0;
      for (let i = 0; i < 12; i++) { const a = performance.now(); window.programa.escribir(k, window.programa.leer(k)); peor = Math.max(peor, performance.now() - a); await new Promise(r => setTimeout(r, 100)); }
      const r = await copiando; return [Math.round(peor), Math.round(performance.now() - ini), r.error];
    });
    assert.equal(error, ''); assert.ok(copia > 1900, 'la copia tardó de verdad'); assert.ok(espera < 1000, `la pantalla esperó ${espera} ms`); pasos.push(`USB lenta sin parar la pantalla (${espera} ms)`);
    t.run(() => window.programa.cerrar()).catch(() => {}); await t.salida;

    /* Arrastrar en la pizarra y en el mapa de camas, y abrirlo por segunda vez. */
    t = await arrancar(c, '--unica'); const listo = async s => { for (let i = 0; i < 100; i++) { if (await t.run(s => !!document.querySelector(s), s)) return; await duerme(50); } throw new Error('No llegó ' + s); };
    const demo = () => t.run(() => JSON.parse(window.programa.leer('pacientes-internados-v2')).pacientes.find(p => p.id === 'demo'));
    const cambia = async (k, v) => { for (let i = 0; i < 60 && (await demo())[k] !== v; i++) await duerme(50); assert.equal((await demo())[k], v); };
    await listo('.carta[data-id=demo]'); assert.equal((await demo()).listo, false);
    await t.arrastrar('.carta[data-id=demo]', 'section.salen'); await cambia('listo', true); await listo('section.salen [data-id=demo]');
    await t.arrastrar('section.salen [data-id=demo]', 'main.pizarra'); await cambia('listo', false);
    await t.run(() => document.querySelector('[data-ir=camas]').click()); await listo('.quien[data-id=demo]');
    await t.arrastrar('.quien[data-id=demo]', '.planta .plaza:nth-child(5)'); await cambia('cama', 'Leito 5');
    assert.deepEqual(t.errores, []); pasos.push('arrastrar en la pizarra y en las camas');
    const otra = spawn(exe, ['--prueba', '--unica', `--datos=${c.perfil}`], { stdio: 'inherit' });
    assert.equal(await Promise.race([new Promise(r => otra.on('exit', r)), duerme(8000).then(() => { otra.kill(); return 'se quedó abierta'; })]), 0);
    assert.equal(t.hijo.exitCode, null); await cambia('cama', 'Leito 5'); pasos.push('abrirlo dos veces deja uno solo');
    t.run(() => window.programa.cerrar()).catch(() => {}); await t.salida;

    /* Bloqueo por inactividad con un reloj simulado: a los 5 minutos justos, una vez, y de nuevo tras volver. */
    const reloj = path.join(c.perfil, 'reloj'), veces = () => fs.existsSync(path.join(reloj, 'bloqueos')) ? fs.statSync(path.join(reloj, 'bloqueos')).size : 0; fs.mkdirSync(reloj);
    const quieto = async s => { fs.writeFileSync(path.join(reloj, 'quieto'), String(s)); await duerme(1600); };
    t = await arrancar(c, `--reloj=${reloj}`); await listo('.quien'); /* reabre donde se quedó: en el mapa de camas */ await t.run(() => window.programa.escribir('bloqueo', '5'));
    const cerrada = () => t.run(() => { try { window.programa.leer('pacientes-internados-v2'); return false; } catch { return !document.querySelector('.quien') && !!document.querySelector('input[type=password]'); } });
    await quieto(299); assert.equal(veces(), 0); assert.equal(await cerrada(), false); await quieto(300); assert.equal(veces(), 1); await quieto(4000); assert.equal(veces(), 1);
    assert.equal(await cerrada(), true); /* con los datos cifrados, el programa también se cierra con su contraseña */
    await quieto(2); assert.equal(veces(), 1); assert.equal(await t.run(f => window.programa.abrir(f), FRASE), true); await t.run(() => { location.reload(); }); await listo('.quien'); await duerme(1100); assert.equal(await cerrada(), false);
    await quieto(301); assert.equal(veces(), 2); assert.equal(await cerrada(), true);
    await t.run(() => window.programa.escribir('bloqueo', '0')); await quieto(1); await quieto(9000); assert.equal(veces(), 2); assert.deepEqual(t.errores, []); pasos.push('bloqueo a los 5 minutos justos, con la lista cerrada y sin repetirse al entrar (reloj simulado)');
    t.run(() => window.programa.cerrar()).catch(() => {}); await t.salida;

    /* La vuelta: Electron abre lo que dejó Tauri, con la misma contraseña y todo su historial. */
    const db = abrirDatos(path.join(c.perfil, 'datos'));
    try {
      assert.equal(db.seguridad().cifrada, true); assert.throws(() => db.leerLista(), /BLOQUEADA/);
      assert.equal(await db.abrirBoveda(FRASE), true);
      const l = JSON.parse(db.leerLista()); assert.equal(l.pacientes.length, 2); assert.equal(l.pacientes[0].diagnostico, 'Último cambio');
      assert.equal(l.guardias.length, 1); assert.equal(l.unidades.length, 1); assert.ok(db.historial('demo').length > 3); assert.ok(db.borrados().some(x => x.paciente.nombre === 'Copia Antigua'));
      db.escribirLista(JSON.stringify(l)); assert.equal(await db.quitarCifrado(FRASE).then(x => x.length), 0);
    } finally { db.cerrar(); }
    pasos.push('Electron abre la base que dejó Tauri');
    console.log('OK Tauri: ' + pasos.join('; '));
  } catch (x) {
    console.error(x); process.exitCode = 1;
    /* Cómo quedó la página: ayuda a distinguir una página en blanco de un paso que no se cumplió. */
    if (t) console.error('Página:', await Promise.race([t.run(() => ({ estado: document.readyState, visible: document.visibilityState, conFoco: document.hasFocus(), ms: Math.round(performance.now()), programa: typeof window.programa, cuerpo: document.body?.innerText.slice(0, 300), pedidos: performance.getEntriesByType('resource').map(r => r.name.split('/').pop() + ':' + Math.round(r.duration)).slice(-12) })).catch(String), duerme(3000).then(() => 'no responde')]), t.errores);
    t?.hijo.kill();
  }
  finally { clearTimeout(limite); await t?.salida; await duerme(500); try { fs.rmSync(c.perfil, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch (x) { console.error('Quedó la carpeta temporal', c.perfil, x.code); } }
})();
