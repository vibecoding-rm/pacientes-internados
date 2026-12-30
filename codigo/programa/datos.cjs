/* La base de datos: un archivo SQLite propio, fuera del navegador. Nada se borra sin dejar rastro en «historial». */
const { DatabaseSync } = require('node:sqlite');
const fs = require('node:fs'), path = require('node:path');
const COL = ['nombre', 'edad', 'cpf', 'cama', 'ingreso', 'diagnostico', 'medicamento', 'alta', 'listo'];
const CONSERVAR = 90; /* copias diarias que se guardan */
const hoy = () => { const d = new Date(), z = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`; };
const vieja = `json_object('id',OLD.id,${COL.map(c => `'${c}',OLD.${c}`).join(',')},'extra',OLD.extra)`;
const ESQUEMA = `
CREATE TABLE IF NOT EXISTS pacientes(id TEXT PRIMARY KEY, orden INTEGER NOT NULL, nombre TEXT NOT NULL, edad INTEGER, cpf TEXT, cama TEXT, ingreso TEXT NOT NULL, diagnostico TEXT, medicamento TEXT, alta TEXT, listo INTEGER NOT NULL DEFAULT 0, extra TEXT);
CREATE TABLE IF NOT EXISTS ajustes(clave TEXT PRIMARY KEY, valor TEXT);
CREATE TABLE IF NOT EXISTS historial(n INTEGER PRIMARY KEY AUTOINCREMENT, cuando TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')), accion TEXT NOT NULL, paciente TEXT NOT NULL, antes TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS historial_paciente ON historial(paciente, n);
CREATE TRIGGER IF NOT EXISTS al_borrar AFTER DELETE ON pacientes BEGIN INSERT INTO historial(accion,paciente,antes) VALUES('borrado',OLD.id,${vieja}); END;
CREATE TRIGGER IF NOT EXISTS al_cambiar AFTER UPDATE OF ${COL.join(',')} ON pacientes BEGIN INSERT INTO historial(accion,paciente,antes) VALUES('cambio',OLD.id,${vieja}); END;`;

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
function componer(db) {
  const a = Object.fromEntries(db.prepare('SELECT clave, valor FROM ajustes').all().map(x => [x.clave, x.valor]));
  if (a.umbral === undefined) return null;
  return JSON.stringify({ app: 'pacientes-internados', v: 2, pacientes: db.prepare('SELECT * FROM pacientes ORDER BY orden').all().map(aPaciente), umbral: JSON.parse(a.umbral), ultimaCopia: JSON.parse(a.ultimaCopia ?? 'null') });
}
const sana = db => { if (db.prepare('PRAGMA quick_check').get().quick_check !== 'ok') throw new Error('dañada'); };

function abrirDatos(carpeta) {
  const archivo = path.join(carpeta, 'pacientes.db'), dias = path.join(carpeta, 'copias-diarias');
  fs.mkdirSync(dias, { recursive: true });
  const nombreDia = f => path.join(dias, `pacientes-${f}.db`);
  const listaDias = () => fs.readdirSync(dias).map(n => n.match(/^pacientes-(\d{4}-\d\d-\d\d)\.db$/)?.[1]).filter(Boolean).sort().reverse();
  let aviso = '', avisoPt = '', db;
  const abrir = () => {
    const d = new DatabaseSync(archivo);
    try { sana(d); d.exec('PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA busy_timeout=3000;'); d.exec(ESQUEMA); componer(d); return d; }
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
        const c = new DatabaseSync(nombreDia(f), { readOnly: true }); try { sana(c); componer(c); } finally { c.close(); }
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

  return {
    aviso, avisoPt, archivo, carpeta,
    leerLista: () => componer(db),
    /* Recibe la lista entera y escribe solo lo que cambió, todo o nada. */
    escribirLista(texto) {
      const d = JSON.parse(texto);
      if (d?.app !== 'pacientes-internados' || !Array.isArray(d.pacientes)) throw new Error('Lista no válida');
      db.exec('BEGIN IMMEDIATE');
      try {
        const hay = new Map(db.prepare('SELECT * FROM pacientes').all().map(f => [f.id, f]));
        d.pacientes.forEach((p, i) => {
          const f = aFila(p), v = hay.get(f.id); hay.delete(f.id);
          if (!v) { nuevo.run(f.id, ...campos.map(c => c === 'orden' ? i : f[c])); return; }
          if ([...COL, 'extra'].some(c => v[c] !== f[c])) cambia.run(...[...COL, 'extra'].map(c => f[c]), f.id);
          if (v.orden !== i) mueve.run(i, f.id);
        });
        for (const id of hay.keys()) borra.run(id);
        poner.run('umbral', JSON.stringify(d.umbral)); poner.run('ultimaCopia', JSON.stringify(d.ultimaCopia ?? null));
        db.exec('COMMIT');
      } catch (x) { db.exec('ROLLBACK'); throw x; }
    },
    leer: c => ajuste.get('x:' + c)?.valor ?? null,
    escribir: (c, v) => { v === null ? quitar.run('x:' + c) : poner.run('x:' + c, v); },
    /* Todos los que se borraron alguna vez y no han vuelto, con sus últimos datos. */
    borrados: () => db.prepare(`SELECT cuando, antes FROM historial WHERE n IN (SELECT max(n) FROM historial WHERE accion='borrado' GROUP BY paciente) AND paciente NOT IN (SELECT id FROM pacientes) ORDER BY n DESC`).all().map(x => ({ cuando: x.cuando, paciente: aPaciente(JSON.parse(x.antes)) })),
    dias: listaDias,
    deDia(f) {
      if (!listaDias().includes(f)) throw new Error('No está esa copia');
      const c = new DatabaseSync(nombreDia(f), { readOnly: true });
      try { return componer(c); } finally { c.close(); }
    },
    copiaDiaria() {
      if (!db.prepare('SELECT 1 FROM pacientes LIMIT 1').get()) return;
      const fin = nombreDia(hoy()), tmp = fin + '.tmp';
      fs.rmSync(tmp, { force: true });
      db.prepare('VACUUM INTO ?').run(tmp); fs.renameSync(tmp, fin);
      for (const f of listaDias().slice(CONSERVAR)) fs.rmSync(nombreDia(f), { force: true });
    },
    cerrar: () => db.close(),
  };
}
module.exports = { abrirDatos, hoy };
