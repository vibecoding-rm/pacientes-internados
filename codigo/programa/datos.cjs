/* La base de datos: un archivo SQLite propio, fuera del navegador. Nada se borra sin dejar rastro en «historial». */
const { DatabaseSync } = require('node:sqlite');
const fs = require('node:fs'), path = require('node:path');
const cripto = require('./cripto.cjs');
const COL = ['nombre', 'edad', 'cpf', 'cama', 'ingreso', 'diagnostico', 'medicamento', 'alta', 'listo'];
/* Lo que se cifra. Quedan a la vista el identificador, las fechas de ingreso y alta, el orden y «puede salir». */
const SECRETOS = ['nombre', 'edad', 'cpf', 'cama', 'diagnostico', 'medicamento', 'extra'];
/* Ajustes que hacen falta antes de abrir la bóveda: nunca llevan datos de pacientes. */
const A_LA_VISTA = new Set(['idioma', 'carpeta', 'usbProtegida', 'bloqueo', 'tema', 'boveda', 'llavero', 'llaveroTauri']);
const BASICO = ['app', 'v', 'pacientes', 'umbral', 'ultimaCopia', 'copiaHecha'];
const CONSERVAR = 90; /* copias diarias que se guardan */
const hoy = () => { const d = new Date(), z = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`; };
const vieja = `json_object('id',OLD.id,${COL.map(c => `'${c}',OLD.${c}`).join(',')},'extra',OLD.extra)`;
const ESQUEMA = `
CREATE TABLE IF NOT EXISTS pacientes(id TEXT PRIMARY KEY, orden INTEGER NOT NULL, nombre TEXT NOT NULL, edad INTEGER, cpf TEXT, cama TEXT, ingreso TEXT NOT NULL, diagnostico TEXT, medicamento TEXT, alta TEXT, listo INTEGER NOT NULL DEFAULT 0, extra TEXT);
CREATE TABLE IF NOT EXISTS ajustes(clave TEXT PRIMARY KEY, valor TEXT);
CREATE TABLE IF NOT EXISTS historial(n INTEGER PRIMARY KEY AUTOINCREMENT, cuando TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')), accion TEXT NOT NULL, paciente TEXT NOT NULL, antes TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS historial_paciente ON historial(paciente, n);
CREATE TRIGGER IF NOT EXISTS al_borrar AFTER DELETE ON pacientes BEGIN INSERT INTO historial(accion,paciente,antes) VALUES('borrado',OLD.id,${vieja}); END;`;
const VIGIA = `DROP TRIGGER IF EXISTS al_cambiar; CREATE TRIGGER al_cambiar AFTER UPDATE OF ${COL.join(',')},extra ON pacientes BEGIN INSERT INTO historial(accion,paciente,antes) VALUES('cambio',OLD.id,${vieja}); END;`;

const aPaciente = f => {
  const p = { id: f.id };
  for (const c of COL) p[c] = c === 'listo' ? !!f.listo : c === 'edad' ? f.edad ?? '' : f[c] ?? '';
  return { ...p, ...(f.extra ? JSON.parse(f.extra) : {}) };
};
function aFila(p) {
  const { id, ...r } = p, f = { id };
  for (const c of COL) { f[c] = c === 'listo' ? +!!r.listo : c === 'edad' ? (r.edad === '' || r.edad == null ? null : r.edad) : String(r[c] ?? ''); delete r[c]; }
  f.extra = Object.keys(r).length ? JSON.stringify(r) : null;
  return f;
}
/* Cifra o descifra las columnas secretas de una fila. */
const cerrarFila = (f, k) => { const g = { ...f }; for (const c of SECRETOS) if (g[c] != null) g[c] = cripto.cifrar(k, String(g[c]), f.id + '.' + c); return g; };
const abrirFila = (f, k) => { const g = { ...f }; for (const c of SECRETOS) if (g[c] != null) g[c] = cripto.descifrar(k, g[c], f.id + '.' + c); if (g.edad != null) g.edad = +g.edad; return g; };
const boveda = db => db.prepare("SELECT valor FROM ajustes WHERE clave='x:boveda'").get()?.valor ?? null;
class Bloqueada extends Error { constructor() { super('BLOQUEADA'); } }
/* Devuelve la clave si hace falta, null si la base no está cifrada; lanza si está cerrada. */
const claveDe = (db, k) => { if (boveda(db) === null) return null; if (!k) throw new Bloqueada(); return k; };
function componer(db, k) {
  const a = Object.fromEntries(db.prepare("SELECT clave, valor FROM ajustes WHERE clave IN ('umbral','ultimaCopia','mas')").all().map(x => [x.clave, x.valor]));
  if (a.umbral === undefined) return null;
  const c = claveDe(db, k), mas = a.mas === undefined ? {} : JSON.parse(c ? cripto.descifrar(c, a.mas, 'ajuste.mas') : a.mas);
  return JSON.stringify({ app: 'pacientes-internados', v: 2, pacientes: db.prepare('SELECT * FROM pacientes ORDER BY orden').all().map(f => aPaciente(c ? abrirFila(f, c) : f)), umbral: JSON.parse(a.umbral), ultimaCopia: JSON.parse(a.ultimaCopia ?? 'null'), ...mas });
}
/* Pasa una base entera, con su historial, de clave `de` a clave `a` (null: sin cifrar). Todo o nada. */
function convertir(db, de, a, bovedaNueva) {
  const abre = f => de ? abrirFila(f, de) : f, cierra = f => a ? cerrarFila(f, a) : f;
  db.exec('PRAGMA secure_delete=ON; BEGIN IMMEDIATE');
  try {
    db.exec('DROP TRIGGER IF EXISTS al_cambiar');
    const pon = db.prepare(`UPDATE pacientes SET ${SECRETOS.map(c => c + '=?').join(',')} WHERE id=?`);
    for (const f of db.prepare('SELECT * FROM pacientes').all()) { const g = cierra(abre(f)); pon.run(...SECRETOS.map(c => g[c] ?? null), f.id); }
    const ponH = db.prepare('UPDATE historial SET antes=? WHERE n=?');
    for (const h of db.prepare('SELECT n, antes FROM historial').all()) ponH.run(JSON.stringify(cierra(abre(JSON.parse(h.antes)))), h.n);
    const ponA = db.prepare('UPDATE ajustes SET valor=? WHERE clave=?');
    for (const x of db.prepare('SELECT clave, valor FROM ajustes').all()) {
      if (x.clave !== 'mas' && !(x.clave.startsWith('x:') && !A_LA_VISTA.has(x.clave.slice(2)))) continue;
      const claro = de ? cripto.descifrar(de, x.valor, 'ajuste.' + x.clave) : x.valor;
      ponA.run(a ? cripto.cifrar(a, claro, 'ajuste.' + x.clave) : claro, x.clave);
    }
    db.exec("DELETE FROM ajustes WHERE clave IN ('x:boveda','x:llavero','x:llaveroTauri')");
    if (bovedaNueva) db.prepare("INSERT INTO ajustes VALUES('x:boveda',?)").run(bovedaNueva);
    db.exec(VIGIA + 'COMMIT');
  } catch (x) { db.exec('ROLLBACK'); throw x; }
  db.exec('VACUUM');
}
const sana = db => { if (db.prepare('PRAGMA quick_check').get().quick_check !== 'ok') throw new Error('dañada'); };

/* Comprueba que se puede leer. Una base cerrada con contraseña está sana: no se aparta ni se sustituye. */
const mirar = db => { try { componer(db); } catch (x) { if (!(x instanceof Bloqueada)) throw x; } };

function abrirDatos(carpeta) {
  const archivo = path.join(carpeta, 'pacientes.db'), dias = path.join(carpeta, 'copias-diarias');
  fs.mkdirSync(dias, { recursive: true });
  const nombreDia = f => path.join(dias, `pacientes-${f}.db`);
  const listaDias = () => fs.readdirSync(dias).map(n => n.match(/^pacientes-(\d{4}-\d\d-\d\d)\.db$/)?.[1]).filter(Boolean).sort().reverse();
  let aviso = '', avisoPt = '', db, clave = null;
  const abrir = () => {
    const d = new DatabaseSync(archivo);
    try { sana(d); d.exec('PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA busy_timeout=3000;'); d.exec(ESQUEMA + VIGIA); mirar(d); return d; }
    catch (x) { d.close(); throw x; }
  };
  try { db = abrir(); }
  catch (x) {
    /* Solo si el archivo está dañado: se aparta sin borrarlo y se abre la última copia diaria que esté sana. */
    if (!/dañada|malformed|not a database|JSON/i.test(x.message)) throw x;
    const aparte = path.join(carpeta, 'danada-' + new Date().toISOString().replace(/[:.]/g, '-'));
    fs.mkdirSync(aparte);
    for (const s of ['', '-wal', '-shm']) if (fs.existsSync(archivo + s)) fs.renameSync(archivo + s, path.join(aparte, 'pacientes.db' + s));
    for (const f of listaDias()) {
      try {
        const c = new DatabaseSync(nombreDia(f), { readOnly: true }); try { sana(c); mirar(c); } finally { c.close(); }
        fs.copyFileSync(nombreDia(f), archivo); db = abrir();
        aviso = `La base de datos estaba dañada. Se abrió la copia del ${f.split('-').reverse().join('/')}: revisa lo anotado después.`;
        avisoPt = `O banco de dados estava danificado. Foi aberta a cópia de ${f.split('-').reverse().join('/')}: confira o que foi anotado depois.`; break;
      } catch { fs.rmSync(archivo, { force: true }); /* esta copia tampoco sirve: se prueba la anterior */ }
    }
    if (!db) { db = abrir(); aviso = 'La base de datos estaba dañada y no había copias. Restaura una en «Copias».'; avisoPt = 'O banco de dados estava danificado e não havia cópias. Restaure uma em «Cópias».'; }
  }
  const ajuste = db.prepare('SELECT valor FROM ajustes WHERE clave=?'), poner = db.prepare('INSERT INTO ajustes VALUES(?,?) ON CONFLICT(clave) DO UPDATE SET valor=excluded.valor'), quitar = db.prepare('DELETE FROM ajustes WHERE clave=?');
  const campos = [...COL, 'extra', 'orden'];
  const nuevo = db.prepare(`INSERT INTO pacientes(id,${campos.join(',')}) VALUES(?,${campos.map(() => '?').join(',')})`);
  const cambia = db.prepare(`UPDATE pacientes SET ${[...COL, 'extra'].map(c => c + '=?').join(',')} WHERE id=?`), mueve = db.prepare('UPDATE pacientes SET orden=? WHERE id=?'), borra = db.prepare('DELETE FROM pacientes WHERE id=?');

  /* Ajustes sueltos: cifrados también, salvo los de A_LA_VISTA. */
  const secreto = c => !A_LA_VISTA.has(c) && claveDe(db, clave);
  const leerAjuste = c => { const v = ajuste.get('x:' + c)?.valor ?? null, k = v !== null && secreto(c); return k ? cripto.descifrar(k, v, 'ajuste.x:' + c) : v; };
  const escribirAjuste = (c, v) => { if (v === null) { quitar.run('x:' + c); return; } const k = secreto(c); poner.run('x:' + c, k ? cripto.cifrar(k, v, 'ajuste.x:' + c) : v); };
  /* Las copias diarias llevan lo mismo que la base: se convierten con ella. Devuelve las que no se pudieron. */
  function convertirCopias(de, a, b) {
    const mal = [];
    for (const f of listaDias()) {
      const tmp = nombreDia(f) + '.tmp';
      try {
        fs.copyFileSync(nombreDia(f), tmp);
        const c = new DatabaseSync(tmp);
        try { c.exec('PRAGMA journal_mode=DELETE'); if ((boveda(c) !== null) !== !!a) convertir(c, de, a, b); } finally { c.close(); }
        fs.renameSync(tmp, nombreDia(f));
      } catch { fs.rmSync(tmp, { force: true }); mal.push(f); }
    }
    return mal;
  }
  const deAntes = t => { const f = JSON.parse(t), k = claveDe(db, clave); return k ? abrirFila(f, k) : f; };
  const limpiarDiario = () => db.exec('PRAGMA wal_checkpoint(TRUNCATE)');

  return {
    aviso, avisoPt,
    /* Bóveda: la clave de los datos va envuelta con la contraseña y, si ella quiere, con su cuenta de Windows (llavero). */
    seguridad: () => ({ cifrada: boveda(db) !== null, abierta: boveda(db) === null || !!clave, sola: ajuste.get('x:llavero') !== undefined }),
    async cifrarBase(frase) {
      if (boveda(db) !== null) throw new Error('Ya está cifrada');
      const k = cripto.nuevaClave(), b = await cripto.envolver(k, frase);
      const prueba = await cripto.desenvolver(b, frase); if (!prueba?.equals(k)) throw new Error('No se pudo comprobar la contraseña');
      convertir(db, null, k, b); clave = k; limpiarDiario();
      return convertirCopias(null, k, b);
    },
    async quitarCifrado(frase) {
      const k = await cripto.desenvolver(boveda(db), frase); if (!k) return null;
      convertir(db, k, null, null); limpiarDiario(); const mal = convertirCopias(k, null, null); clave = null;
      return mal;
    },
    async cambiarFrase(vieja, nueva) {
      const k = await cripto.desenvolver(boveda(db), vieja); if (!k) return false;
      const b = await cripto.envolver(k, nueva); poner.run('x:boveda', b); limpiarDiario();
      /* También en las copias diarias: la contraseña vieja deja de abrirlas. */
      for (const f of listaDias()) try { const c = new DatabaseSync(nombreDia(f)); try { if (boveda(c) !== null) c.prepare("UPDATE ajustes SET valor=? WHERE clave='x:boveda'").run(b); } finally { c.close(); } } catch { /* esa copia sigue con la anterior */ }
      return true;
    },
    async abrirBoveda(frase) { const k = await cripto.desenvolver(boveda(db), frase); if (!k) return false; clave = k; return true; },
    /* Con la clave que guardó la cuenta de Windows. Se comprueba leyendo la lista: una clave ajena no vale. */
    abrirConClave(k) { try { componer(db, k); clave = k; return true; } catch { return false; } },
    danadas: () => fs.readdirSync(carpeta).filter(n => n.startsWith('danada-')),
    clave: () => clave, cerrarBoveda: () => { clave?.fill(0); clave = null; }, archivo, carpeta,
    historial: id => db.prepare("SELECT cuando,antes FROM historial WHERE paciente=? AND accion='cambio' ORDER BY n DESC LIMIT 30").all(id)
      .map(x => ({ cuando: x.cuando, previa: aPaciente(deAntes(x.antes)) })),
    leerLista: () => componer(db, clave),
    /* Recibe la lista entera y escribe solo lo que cambió, todo o nada. */
    escribirLista(texto) {
      const d = JSON.parse(texto);
      if (d?.app !== 'pacientes-internados' || !Array.isArray(d.pacientes)) throw new Error('Lista no válida');
      const k = claveDe(db, clave), listo = f => k ? cerrarFila(f, k) : f;
      db.exec('BEGIN IMMEDIATE');
      try {
        const hay = new Map(db.prepare('SELECT * FROM pacientes').all().map(f => [f.id, k ? abrirFila(f, k) : f]));
        d.pacientes.forEach((p, i) => {
          const f = aFila(p), v = hay.get(f.id); hay.delete(f.id);
          if (!v) { const g = listo(f); nuevo.run(f.id, ...campos.map(c => c === 'orden' ? i : g[c])); return; }
          if ([...COL, 'extra'].some(c => v[c] !== f[c])) { const g = listo(f); cambia.run(...[...COL, 'extra'].map(c => g[c]), f.id); }
          if (v.orden !== i) mueve.run(i, f.id);
        });
        for (const id of hay.keys()) borra.run(id);
        poner.run('umbral', JSON.stringify(d.umbral)); poner.run('ultimaCopia', JSON.stringify(d.ultimaCopia ?? null));
        /* Camas, agenda, pases de guardia y lo que venga: juntos, sin tocar la forma de la base. */
        const mas = JSON.stringify(Object.fromEntries(Object.entries(d).filter(([c]) => !BASICO.includes(c))));
        if (mas === '{}') db.prepare("DELETE FROM ajustes WHERE clave='mas'").run(); else poner.run('mas', k ? cripto.cifrar(k, mas, 'ajuste.mas') : mas);
        db.exec('COMMIT');
      } catch (x) { db.exec('ROLLBACK'); throw x; }
    },
    leer: leerAjuste, escribir: escribirAjuste,
    /* Todos los que se borraron alguna vez y no han vuelto, con sus últimos datos. */
    borrados: () => db.prepare(`SELECT cuando, antes FROM historial WHERE n IN (SELECT max(n) FROM historial WHERE accion='borrado' GROUP BY paciente) AND paciente NOT IN (SELECT id FROM pacientes) ORDER BY n DESC`).all().map(x => ({ cuando: x.cuando, paciente: aPaciente(deAntes(x.antes)) })),
    dias: listaDias,
    deDia(f) {
      if (!listaDias().includes(f)) throw new Error('No está esa copia');
      const c = new DatabaseSync(nombreDia(f), { readOnly: true });
      try { return componer(c, clave); } finally { c.close(); }
    },
    copiaDiaria() {
      if (!db.prepare('SELECT 1 FROM pacientes LIMIT 1').get()) return;
      const fin = nombreDia(hoy()), tmp = fin + '.tmp';
      fs.rmSync(tmp, { force: true });
      db.prepare('VACUUM INTO ?').run(tmp); fs.renameSync(tmp, fin);
      for (const f of listaDias().slice(CONSERVAR)) fs.rmSync(nombreDia(f), { force: true });
    },
    cerrar: () => { clave?.fill(0); db.close(); },
  };
}
module.exports = { abrirDatos, hoy };
