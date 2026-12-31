/* Instala de verdad, como lo haría ella: una versión anterior, la de ahora encima, y después la de Tauri, que trae la lista.
   Solo en una máquina de usar y tirar (GitHub Actions): en una computadora con pacientes cambiaría el programa instalado.
     node prueba-instaladores.cjs <instalador anterior> <instalador de ahora> <instalador Tauri>
   Para ensayarla sin instalar nada, con perfiles temporales y los programas ya sacados de sus instaladores:
     node prueba-instaladores.cjs --ensayo <exe anterior> <exe de ahora> <exe Tauri>
   La versión anterior se dice en ANTERIOR; si no, es la 1.1.0. */
const { spawn, spawnSync, execFileSync } = require('node:child_process');
const fs = require('node:fs'), path = require('node:path'), net = require('node:net'), os = require('node:os'), crypto = require('node:crypto');
const assert = require('node:assert/strict');
const args = process.argv.slice(2), ensayo = args[0] === '--ensayo'; if (ensayo) args.shift();
if (!ensayo && process.env.GITHUB_ACTIONS !== 'true') { console.error('Esta prueba instala programas: solo se ejecuta en GitHub Actions. Aquí usa --ensayo.'); process.exit(2); }
if (args.length !== 3) { console.error('Faltan los tres archivos.'); process.exit(2); }

const [v11, v30, tauri] = args.map(a => path.resolve(a)), K = 'pacientes-internados-v2', FRASE = 'una frase inventada larga';
const ANTES = (process.env.ANTERIOR ?? '1.1.0').replace(/^v/, ''), AHORA = require('./package.json').version;
const duerme = ms => new Promise(r => setTimeout(r, ms));
const libre = () => new Promise(r => { const s = net.createServer().listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => r(p)); }); });
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'yaydeling-instala-'));
const datosElectron = ensayo ? path.join(tmp, 'electron') : path.join(process.env.APPDATA, 'Pacientes de Yaydeling');
const datosTauri = ensayo ? path.join(tmp, 'tauri') : path.join(process.env.APPDATA, 'app.yaydeling.pizarra');
const local = process.env.LOCALAPPDATA, dirElectron = path.join(local, 'Programs', 'pacientes-yaydeling'), dirTauri = path.join(local, 'Yaydeling');
const exeElectron = path.join(dirElectron, 'Pacientes de Yaydeling.exe'), exeTauri = path.join(dirTauri, 'yaydeling.exe');
let abierto;
const paso = t => console.log('·', t);

function instala(archivo) {
  const r = spawnSync(archivo, ['/S'], { timeout: 180000 });
  assert.equal(r.status, 0, `${path.basename(archivo)} salió con ${r.status} ${r.error ?? ''}`);
}
const instalados = () => { try { return execFileSync('reg', ['query', 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall', '/s', '/v', 'DisplayName'], { encoding: 'utf8' }); } catch { return ''; } };
/* Los desinstaladores se copian a otra carpeta y siguen desde allí: se espera a que falte el programa. */
async function desinstala(archivo, exe) {
  spawnSync(archivo, ['/S'], { timeout: 180000 });
  for (let i = 0; i < 120 && fs.existsSync(exe); i++) await duerme(500);
  assert.equal(fs.existsSync(exe), false, 'sigue instalado ' + exe);
}

/* Abre el programa y habla con su página por el puerto de depuración. */
async function abre(exe, esTauri) {
  const puerto = await libre(), depura = `--remote-debugging-port=${puerto}`, inicio = Date.now();
  const mas = esTauri ? ['--prueba', `--datos=${datosTauri}`, `--puerto=${puerto}`] : [depura, ...(ensayo ? ['--prueba', `--user-data-dir=${datosElectron}`] : [])];
  const h = spawn(exe, mas, { stdio: 'ignore' }), fin = new Promise(r => h.on('exit', r)); abierto = h;
  let p; for (let i = 0; i < 600 && !p && h.exitCode === null; i++) { await duerme(100); p = await fetch(`http://127.0.0.1:${puerto}/json`).then(r => r.json()).then(l => l.find(x => x.type === 'page' && /^(file:|http:\/\/tauri\.localhost)/.test(x.url)), () => null); }
  if (!p) { h.kill(); throw new Error('No abrió su página: ' + exe); }
  const w = new WebSocket(p.webSocketDebuggerUrl), m = new Map(); let n = 0; await new Promise((r, x) => { w.onopen = r; w.onerror = x; });
  w.onmessage = ({ data }) => { const d = JSON.parse(data); m.get(d.id)?.(d); m.delete(d.id); };
  const run = async (f, ...a) => {
    const r = (await new Promise(r => { m.set(++n, r); w.send(JSON.stringify({ id: n, method: 'Runtime.evaluate', params: { expression: `(${f})(...${JSON.stringify(a)})`, awaitPromise: true, returnByValue: true } })); })).result;
    if (r?.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text); return r?.result.value;
  };
  for (let i = 0; i < 200 && !await run(() => document.readyState === 'complete' && document.body.innerText.length > 20 && !!window.programa).catch(() => false); i++) await duerme(50);
  const cierra = async () => { w.close(); spawnSync('taskkill', ['/PID', String(h.pid)]); const r = await Promise.race([fin, duerme(20000).then(() => 'no se cerró')]); if (r !== 0) h.kill(); assert.equal(r, 0); await duerme(1000); };
  return { run, cierra, ms: Date.now() - inicio, lista: async () => JSON.parse(await run(k => window.programa.leer(k), K)) };
}
/* La primera vez se abre tal cual, sin opciones: debe traer la lista, seguir abierto y cerrarse bien con la X. */
async function estrena(exe) {
  const h = spawn(exe, ensayo ? ['--prueba', `--datos=${datosTauri}`, `--antes=${datosElectron}`] : [], { stdio: 'ignore' }), fin = new Promise(r => h.on('exit', r)); abierto = h;
  for (let i = 0; i < 600 && h.exitCode === null && !fs.existsSync(path.join(datosTauri, 'datos', 'pacientes.db')); i++) await duerme(100);
  await duerme(10000); assert.equal(h.exitCode, null, 'se cerró solo'); assert.ok(fs.existsSync(path.join(datosTauri, 'datos', 'pacientes.db')), 'no trajo la lista');
  spawnSync('taskkill', ['/PID', String(h.pid)]); assert.equal(await Promise.race([fin, duerme(20000).then(() => 'no se cerró')]), 0); await duerme(1000);
}
const huella = f => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const iguales = (l, d) => { assert.equal(d.pacientes.length, l.length); for (const p of l) { const q = d.pacientes.find(x => x.id === p.id); for (const k in p) assert.deepEqual(q[k], p[k], `${p.id}.${k}`); } };

(async () => {
  const dia = n => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10);
  const P = (id, nombre, cama, o) => ({ id, nombre, edad: 41, cpf: '529.982.247-25', cama, ingreso: dia(9), alta: '', medicamento: 'Dipirona 500 mg', diagnostico: 'Prueba', listo: false, falta: 'Radiografía', ...o });
  const l = [P('a', 'Inventada Uno', '3'), P('b', 'Inventado Dos', '12', { listo: true }), P('c', 'Inventada Tres', '', { alta: dia(0) })];
  let a; const e11 = ensayo ? v11 : exeElectron, e30 = ensayo ? v30 : exeElectron, eT = ensayo ? tauri : exeTauri;
  console.log(`Windows ${os.release()}${ensayo ? ', ensayo sin instalar' : ''}`);
  try {
    if (!ensayo) instala(v11);
    const escribe = () => a.run((k, t) => window.programa.escribir(k, t), K, JSON.stringify({ app: 'pacientes-internados', v: 2, umbral: 7, ultimaCopia: null, pacientes: l }));
    a = await abre(e11); await escribe(); l[0].diagnostico = 'Cambiado en la ' + ANTES; await escribe(); /* el cambio queda en el historial */
    await duerme(500); await a.cierra(); paso(`${ANTES} instalada y con 3 pacientes inventados (${a.ms} ms)`);

    if (!ensayo) { instala(v30); assert.ok(instalados().includes('Pacientes de Yaydeling ' + AHORA)); assert.ok(!instalados().includes('Pacientes de Yaydeling ' + ANTES)); }
    a = await abre(e30); iguales(l, await a.lista()); assert.ok((await a.run(() => window.programa.historial('a'))).length > 0);
    l[0].direccion = 'Rua Inventada 123'; await escribe();
    await a.run(f => window.programa.cifrar(f, false), FRASE); assert.equal((await a.run(() => window.programa.seguridad())).cifrada, true); await a.cierra();
    paso(`${AHORA} encima: la misma lista y su historial; se le ponen una dirección y contraseña (${a.ms} ms)`);

    const base = path.join(datosElectron, 'datos', 'pacientes.db'), antes = huella(base);
    if (!ensayo) { instala(tauri); assert.ok(fs.existsSync(exeTauri)); }
    await estrena(eT); a = await abre(eT, true); assert.equal((await a.run(() => window.programa.seguridad())).abierta, false);
    assert.equal(await a.run(f => window.programa.abrir(f), FRASE), true); iguales(l, await a.lista()); assert.ok((await a.run(() => window.programa.historial('a'))).length > 0); await a.cierra();
    assert.equal(huella(base), antes, 'la base del programa anterior no se toca'); paso(`Tauri trae la lista, pide la contraseña y no toca la original (${a.ms} ms)`);

    if (!ensayo) {
      await desinstala(path.join(dirTauri, 'uninstall.exe'), exeTauri); await desinstala(path.join(dirElectron, 'Uninstall Pacientes de Yaydeling.exe'), exeElectron);
      assert.equal(huella(base), antes); assert.ok(fs.existsSync(path.join(datosTauri, 'datos', 'pacientes.db'))); for (let i = 0; i < 60 && /aydeling/.test(instalados()); i++) await duerme(500); /* se quita de la lista de Windows lo último */
      assert.doesNotMatch(instalados(), /aydeling/); paso('al desinstalar los dos, las listas se conservan');
    }
    console.log('OK instaladores');
  } catch (x) { console.error(x); process.exitCode = 1; if (abierto?.exitCode === null) spawnSync('taskkill', ['/F', '/T', '/PID', String(abierto.pid)]); }
  finally { await duerme(1000); try { fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 15, retryDelay: 200 }); } catch (x) { console.error('Quedó la carpeta temporal', tmp, x.code); } process.exit(); }
})();
