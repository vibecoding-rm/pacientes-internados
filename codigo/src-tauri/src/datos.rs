//! La base de datos. Mismo archivo, mismas tablas y mismo cifrado que programa/datos.cjs.
use crate::cripto::{self, Clave};
use rusqlite::{params_from_iter, types::{Value as Sql, ValueRef}, Connection, ErrorCode, OpenFlags, OptionalExtension};
use serde_json::{json, Map, Value};
use std::{collections::HashMap, fs, path::{Path, PathBuf}};

#[derive(Debug)]
pub struct Falla { pub texto: String, danada: bool }
pub type R<T> = Result<T, Falla>;
impl Falla {
    pub fn de(t: impl Into<String>) -> Self { Falla { texto: t.into(), danada: false } }
    fn danada(t: impl Into<String>) -> Self { Falla { texto: t.into(), danada: true } }
}
impl From<rusqlite::Error> for Falla {
    fn from(e: rusqlite::Error) -> Self { Falla { danada: matches!(e.sqlite_error_code(), Some(ErrorCode::DatabaseCorrupt | ErrorCode::NotADatabase)), texto: e.to_string() } }
}
impl From<serde_json::Error> for Falla { fn from(e: serde_json::Error) -> Self { Falla::danada(format!("JSON: {e}")) } }
impl From<std::io::Error> for Falla { fn from(e: std::io::Error) -> Self { Falla::de(e.to_string()) } }

const COL: [&str; 10] = ["nombre", "edad", "cpf", "cama", "ingreso", "diagnostico", "medicamento", "alta", "listo", "extra"];
const EDAD: usize = 1;
const LISTO: usize = 8;
const EXTRA: usize = 9;
/// Lo que se cifra. Quedan a la vista el identificador, las fechas de ingreso y alta, el orden y «puede salir».
const SECRETOS: [usize; 7] = [0, 1, 2, 3, 5, 6, 9];
/// Ajustes que hacen falta antes de abrir la bóveda: nunca llevan datos de pacientes.
const A_LA_VISTA: [&str; 8] = ["idioma", "carpeta", "usbProtegida", "bloqueo", "tema", "boveda", "llavero", "llaveroTauri"];
const BASICO: [&str; 6] = ["app", "v", "pacientes", "umbral", "ultimaCopia", "copiaHecha"];
const CONSERVAR: usize = 90;
pub const BLOQUEADA: &str = "BLOQUEADA";

pub fn hoy() -> String { chrono::Local::now().format("%Y-%m-%d").to_string() }
fn vieja() -> String { format!("json_object('id',OLD.id,{})", COL.map(|c| format!("'{c}',OLD.{c}")).join(",")) }
fn esquema() -> String {
    format!("CREATE TABLE IF NOT EXISTS pacientes(id TEXT PRIMARY KEY, orden INTEGER NOT NULL, nombre TEXT NOT NULL, edad INTEGER, cpf TEXT, cama TEXT, ingreso TEXT NOT NULL, diagnostico TEXT, medicamento TEXT, alta TEXT, listo INTEGER NOT NULL DEFAULT 0, extra TEXT);
CREATE TABLE IF NOT EXISTS ajustes(clave TEXT PRIMARY KEY, valor TEXT);
CREATE TABLE IF NOT EXISTS historial(n INTEGER PRIMARY KEY AUTOINCREMENT, cuando TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')), accion TEXT NOT NULL, paciente TEXT NOT NULL, antes TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS historial_paciente ON historial(paciente, n);
CREATE TRIGGER IF NOT EXISTS al_borrar AFTER DELETE ON pacientes BEGIN INSERT INTO historial(accion,paciente,antes) VALUES('borrado',OLD.id,{}); END;", vieja())
}
fn vigia() -> String { format!("DROP TRIGGER IF EXISTS al_cambiar; CREATE TRIGGER al_cambiar AFTER UPDATE OF {} ON pacientes BEGIN INSERT INTO historial(accion,paciente,antes) VALUES('cambio',OLD.id,{}); END;", COL.join(","), vieja()) }

/// Una fila: el identificador y las diez columnas en el orden de COL.
#[derive(Clone)]
struct Fila { id: String, v: Vec<Value> }

fn de_sql(x: ValueRef) -> Value {
    match x {
        ValueRef::Null => Value::Null, ValueRef::Integer(n) => json!(n), ValueRef::Real(n) => json!(n),
        ValueRef::Text(t) | ValueRef::Blob(t) => Value::String(String::from_utf8_lossy(t).into_owned()),
    }
}
fn a_sql(x: &Value) -> Sql {
    match x {
        Value::Null => Sql::Null, Value::Bool(b) => Sql::Integer(*b as i64), Value::String(s) => Sql::Text(s.clone()),
        Value::Number(n) => n.as_i64().map(Sql::Integer).unwrap_or_else(|| Sql::Real(n.as_f64().unwrap_or(0.0))), otro => Sql::Text(otro.to_string()),
    }
}
fn texto(x: &Value) -> String { match x { Value::Null => String::new(), Value::String(s) => s.clone(), o => o.to_string() } }
fn cierto(x: &Value) -> bool { match x { Value::Null => false, Value::Bool(b) => *b, Value::Number(n) => n.as_f64() != Some(0.0), Value::String(s) => !s.is_empty(), _ => true } }

fn a_paciente(f: Fila) -> R<Value> {
    let mut p = Map::new();
    p.insert("id".into(), json!(f.id));
    for (i, x) in f.v[..EXTRA].iter().enumerate() {
        p.insert(COL[i].into(), if i == LISTO { json!(cierto(x)) } else if x.is_null() { json!("") } else { x.clone() });
    }
    if cierto(&f.v[EXTRA]) { if let Value::Object(o) = serde_json::from_str(&texto(&f.v[EXTRA]))? { for (c, x) in o { p.insert(c, x); } } }
    Ok(Value::Object(p))
}
fn a_fila(p: &Value) -> R<Fila> {
    let o = p.as_object().ok_or_else(|| Falla::de("Lista no válida"))?;
    let id = o.get("id").and_then(Value::as_str).ok_or_else(|| Falla::de("Lista no válida"))?.to_string();
    let mut v: Vec<Value> = COL[..EXTRA].iter().enumerate().map(|(i, c)| {
        let x = o.get(*c).unwrap_or(&Value::Null);
        if i == LISTO { json!(cierto(x) as i64) } else if i == EDAD { if x.is_null() || x == "" { Value::Null } else { x.clone() } } else { Value::String(texto(x)) }
    }).collect();
    let extra: Map<String, Value> = o.iter().filter(|(c, _)| *c != "id" && !COL[..EXTRA].contains(&c.as_str())).map(|(c, x)| (c.clone(), x.clone())).collect();
    v.push(if extra.is_empty() { Value::Null } else { Value::String(Value::Object(extra).to_string()) });
    Ok(Fila { id, v })
}
fn cerrar_fila(mut f: Fila, k: &Clave) -> R<Fila> {
    for i in SECRETOS { if !f.v[i].is_null() { f.v[i] = Value::String(cripto::cifrar(k, &texto(&f.v[i]), &format!("{}.{}", f.id, COL[i]))?); } }
    Ok(f)
}
fn abrir_fila(mut f: Fila, k: &Clave) -> R<Fila> {
    for i in SECRETOS {
        if f.v[i].is_null() { continue; }
        let t = cripto::descifrar(k, f.v[i].as_str().unwrap_or(""), &format!("{}.{}", f.id, COL[i]))?;
        f.v[i] = if i == EDAD { serde_json::from_str::<serde_json::Number>(&t).map(Value::Number).unwrap_or(Value::Null) } else { Value::String(t) };
    }
    Ok(f)
}
fn pasar(f: Fila, de: Option<&Clave>, a: Option<&Clave>) -> R<Fila> {
    let f = match de { Some(k) => abrir_fila(f, k)?, None => f };
    match a { Some(k) => cerrar_fila(f, k), None => Ok(f) }
}
fn filas(db: &Connection) -> R<Vec<(Fila, i64)>> {
    let mut s = db.prepare(&format!("SELECT id,orden,{} FROM pacientes ORDER BY orden", COL.join(",")))?;
    let l = s.query_map([], |r| Ok((Fila { id: r.get(0)?, v: (0..COL.len()).map(|i| r.get_ref(i + 2).map(de_sql)).collect::<Result<_, _>>()? }, r.get(1)?)))?.collect::<Result<_, _>>()?;
    Ok(l)
}
/// Lo que guarda el historial: la fila en JSON, con las columnas secretas cifradas si la base lo está.
fn de_antes(t: &str) -> R<Fila> {
    let o: Value = serde_json::from_str(t)?;
    Ok(Fila { id: texto(&o["id"]), v: COL.iter().map(|c| o[*c].clone()).collect() })
}
fn en_antes(f: &Fila) -> String {
    let mut o = Map::new();
    o.insert("id".into(), json!(f.id));
    for (i, c) in COL.iter().enumerate() { o.insert((*c).into(), f.v[i].clone()); }
    Value::Object(o).to_string()
}
fn ajuste(db: &Connection, clave: &str) -> R<Option<String>> { Ok(db.query_row("SELECT valor FROM ajustes WHERE clave=?", [clave], |r| r.get::<_, Option<String>>(0)).optional()?.flatten()) }
fn poner(db: &Connection, clave: &str, valor: &str) -> R<()> { db.execute("INSERT INTO ajustes VALUES(?,?) ON CONFLICT(clave) DO UPDATE SET valor=excluded.valor", [clave, valor])?; Ok(()) }
fn boveda(db: &Connection) -> R<Option<String>> { ajuste(db, "x:boveda") }
/// La clave si hace falta, None si la base no está cifrada; error si está cerrada.
fn clave_de<'a>(db: &Connection, k: Option<&'a Clave>) -> R<Option<&'a Clave>> { if boveda(db)?.is_none() { Ok(None) } else { k.map(Some).ok_or_else(|| Falla::de(BLOQUEADA)) } }

fn componer(db: &Connection, k: Option<&Clave>) -> R<Option<String>> {
    let Some(umbral) = ajuste(db, "umbral")? else { return Ok(None) };
    let c = clave_de(db, k)?;
    let mut o = Map::new();
    o.insert("app".into(), json!("pacientes-internados"));
    o.insert("v".into(), json!(2));
    o.insert("pacientes".into(), Value::Array(filas(db)?.into_iter().map(|(f, _)| a_paciente(pasar(f, c, None)?)).collect::<R<_>>()?));
    o.insert("umbral".into(), serde_json::from_str(&umbral)?);
    o.insert("ultimaCopia".into(), serde_json::from_str(ajuste(db, "ultimaCopia")?.as_deref().unwrap_or("null"))?);
    if let Some(mas) = ajuste(db, "mas")? {
        let claro = match c { Some(c) => cripto::descifrar(c, &mas, "ajuste.mas")?, None => mas };
        if let Value::Object(m) = serde_json::from_str(&claro)? { for (c, x) in m { o.insert(c, x); } }
    }
    Ok(Some(Value::Object(o).to_string()))
}
/// Todo o nada.
fn en_bloque(db: &Connection, hacer: impl FnOnce() -> R<()>) -> R<()> {
    db.execute_batch("BEGIN IMMEDIATE")?;
    match hacer().and_then(|_| Ok(db.execute_batch("COMMIT")?)) { Ok(()) => Ok(()), Err(e) => { let _ = db.execute_batch("ROLLBACK"); Err(e) } }
}
/// Pasa una base entera, con su historial, de una clave a otra (None: sin cifrar).
fn convertir(db: &Connection, de: Option<&Clave>, a: Option<&Clave>, nueva: Option<&str>) -> R<()> {
    db.execute_batch("PRAGMA secure_delete=ON")?;
    en_bloque(db, || {
        db.execute_batch("DROP TRIGGER IF EXISTS al_cambiar")?;
        for (f, _) in filas(db)? {
            let g = pasar(f, de, a)?;
            db.execute(&format!("UPDATE pacientes SET {} WHERE id=?", SECRETOS.map(|i| format!("{}=?", COL[i])).join(",")), params_from_iter(SECRETOS.iter().map(|i| a_sql(&g.v[*i])).chain([Sql::Text(g.id.clone())])))?;
        }
        let viejos: Vec<(i64, String)> = db.prepare("SELECT n, antes FROM historial")?.query_map([], |r| Ok((r.get(0)?, r.get(1)?)))?.collect::<Result<_, _>>()?;
        for (n, t) in viejos { db.execute("UPDATE historial SET antes=? WHERE n=?", (en_antes(&pasar(de_antes(&t)?, de, a)?), n))?; }
        let sueltos: Vec<(String, Option<String>)> = db.prepare("SELECT clave, valor FROM ajustes")?.query_map([], |r| Ok((r.get(0)?, r.get(1)?)))?.collect::<Result<_, _>>()?;
        for (c, v) in sueltos {
            let Some(v) = v else { continue };
            if c != "mas" && !c.strip_prefix("x:").is_some_and(|x| !A_LA_VISTA.contains(&x)) { continue; }
            let sitio = format!("ajuste.{c}");
            let claro = match de { Some(k) => cripto::descifrar(k, &v, &sitio)?, None => v };
            poner(db, &c, &match a { Some(k) => cripto::cifrar(k, &claro, &sitio)?, None => claro })?;
        }
        db.execute_batch("DELETE FROM ajustes WHERE clave IN ('x:boveda','x:llavero','x:llaveroTauri')")?;
        if let Some(b) = nueva { poner(db, "x:boveda", b)?; }
        Ok(db.execute_batch(&vigia())?)
    })?;
    Ok(db.execute_batch("VACUUM")?)
}
fn sana(db: &Connection) -> R<()> { if db.query_row("PRAGMA quick_check", [], |r| r.get::<_, String>(0))? == "ok" { Ok(()) } else { Err(Falla::danada("dañada")) } }
/// Una base cerrada con contraseña está sana: no se aparta ni se sustituye.
fn mirar(db: &Connection) -> R<()> { match componer(db, None) { Err(e) if e.texto != BLOQUEADA => Err(e), _ => Ok(()) } }
fn conectar(archivo: &Path) -> R<Connection> {
    let db = Connection::open(archivo)?;
    sana(&db)?;
    db.execute_batch(&format!("PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA busy_timeout=3000; {}{}", esquema(), vigia()))?;
    mirar(&db)?;
    Ok(db)
}
fn solo_leer(archivo: &Path) -> R<Connection> { Ok(Connection::open_with_flags(archivo, OpenFlags::SQLITE_OPEN_READ_ONLY | OpenFlags::SQLITE_OPEN_NO_MUTEX)?) }

fn nombre_dia(dias: &Path, f: &str) -> PathBuf { dias.join(format!("pacientes-{f}.db")) }
fn lista_dias(dias: &Path) -> R<Vec<String>> {
    let mut l: Vec<String> = fs::read_dir(dias)?.flatten().filter_map(|x| {
        let n = x.file_name().into_string().ok()?;
        let f = n.strip_prefix("pacientes-")?.strip_suffix(".db")?;
        (f.len() == 10 && f.bytes().enumerate().all(|(i, b)| if i == 4 || i == 7 { b == b'-' } else { b.is_ascii_digit() })).then(|| f.to_string())
    }).collect();
    l.sort_by(|a, b| b.cmp(a));
    Ok(l)
}

/// Todo lo que hay en una tabla, para comparar dos bases.
fn volcar(db: &Connection, tabla: &str) -> R<Vec<Vec<Value>>> {
    let mut s = db.prepare(&format!("SELECT * FROM {tabla} ORDER BY 1"))?;
    let n = s.column_count();
    let l = s.query_map([], |r| (0..n).map(|i| r.get_ref(i).map(de_sql)).collect())?.collect::<Result<_, _>>()?;
    Ok(l)
}
/// La primera vez, trae la lista del programa anterior con su historial y sus copias diarias. Solo lee de allí.
/// Se prepara aparte y se compara dato por dato; si algo falla no queda nada a medias. Devuelve cuántos pacientes vinieron.
pub fn traer(antes: &Path, carpeta: &Path) -> R<Option<usize>> {
    let origen = antes.join("pacientes.db");
    if carpeta.exists() || !origen.exists() { return Ok(None); }
    let aparte = carpeta.with_file_name("datos-a-medias");
    if aparte.exists() { fs::remove_dir_all(&aparte)?; } /* de un intento anterior que se cortó */
    let dias = aparte.join("copias-diarias");
    fs::create_dir_all(&dias)?;
    let r = (|| {
        let nueva = aparte.join("pacientes.db");
        let o = solo_leer(&origen)?;
        o.execute_batch("PRAGMA busy_timeout=3000")?;
        sana(&o)?;
        o.execute("VACUUM INTO ?", [nueva.to_string_lossy()])?;
        let n = Connection::open(&nueva)?;
        sana(&n)?;
        for t in ["pacientes", "ajustes", "historial"] { if volcar(&o, t)? != volcar(&n, t)? { return Err(Falla::de("La copia no salió igual")); } }
        mirar(&n)?;
        n.execute("DELETE FROM ajustes WHERE clave='x:llavero'", [])?; /* clave de Windows que solo entiende el otro programa */
        let cuantos = volcar(&n, "pacientes")?.len();
        let viejas = antes.join("copias-diarias");
        if viejas.exists() { for f in lista_dias(&viejas)? { fs::copy(nombre_dia(&viejas, &f), nombre_dia(&dias, &f))?; } }
        Ok(cuantos)
    })();
    match r.and_then(|n| { fs::rename(&aparte, carpeta)?; Ok(n) }) { Ok(n) => Ok(Some(n)), Err(e) => { let _ = fs::remove_dir_all(&aparte); Err(e) } }
}

/// La copia de hoy, con su propia conexión: mientras se escribe, la lista se puede seguir leyendo y cambiando.
pub fn copia_diaria(carpeta: &Path) -> R<()> {
    let db = solo_leer(&carpeta.join("pacientes.db"))?;
    db.execute_batch("PRAGMA busy_timeout=3000")?;
    if db.query_row("SELECT 1 FROM pacientes LIMIT 1", [], |_| Ok(())).optional()?.is_none() { return Ok(()); }
    let dias = carpeta.join("copias-diarias");
    let fin = nombre_dia(&dias, &hoy());
    let tmp = fin.with_extension("db.tmp");
    let _ = fs::remove_file(&tmp);
    db.execute("VACUUM INTO ?", [tmp.to_string_lossy()])?;
    fs::rename(&tmp, &fin)?;
    for f in lista_dias(&dias)?.iter().skip(CONSERVAR) { let _ = fs::remove_file(nombre_dia(&dias, f)); }
    Ok(())
}

pub struct Datos { db: Connection, clave: Option<Clave>, pub carpeta: PathBuf, dias: PathBuf, pub aviso: [String; 2] }

impl Datos {
    pub fn abrir(carpeta: &Path) -> R<Datos> {
        let (archivo, dias) = (carpeta.join("pacientes.db"), carpeta.join("copias-diarias"));
        fs::create_dir_all(&dias)?;
        let mut aviso = [String::new(), String::new()];
        let db = match conectar(&archivo) {
            Ok(db) => db,
            Err(e) if !e.danada => return Err(e),
            Err(_) => {
                /* Solo si el archivo está dañado: se aparta sin borrarlo y se abre la última copia diaria que esté sana. */
                let aparte = carpeta.join(format!("danada-{}", chrono::Utc::now().format("%Y-%m-%dT%H-%M-%S-%3fZ")));
                fs::create_dir(&aparte)?;
                for s in ["", "-wal", "-shm"] { let x = carpeta.join(format!("pacientes.db{s}")); if x.exists() { fs::rename(&x, aparte.join(format!("pacientes.db{s}")))?; } }
                let mut buena = None;
                for f in lista_dias(&dias)? {
                    let copia = nombre_dia(&dias, &f);
                    let r = solo_leer(&copia).and_then(|c| { sana(&c)?; mirar(&c) }).and_then(|_| { fs::copy(&copia, &archivo)?; conectar(&archivo) });
                    if let Ok(db) = r {
                        let d = f.split('-').rev().collect::<Vec<_>>().join("/");
                        aviso = [format!("La base de datos estaba dañada. Se abrió la copia del {d}: revisa lo anotado después."), format!("O banco de dados estava danificado. Foi aberta a cópia de {d}: confira o que foi anotado depois.")];
                        buena = Some(db); break;
                    }
                    let _ = fs::remove_file(&archivo);
                }
                match buena { Some(db) => db, None => {
                    aviso = ["La base de datos estaba dañada y no había copias. Restaura una en «Copias».".into(), "O banco de dados estava danificado e não havia cópias. Restaure uma em «Cópias».".into()];
                    conectar(&archivo)?
                } }
            }
        };
        Ok(Datos { db, clave: None, carpeta: carpeta.into(), dias, aviso })
    }
    pub fn cifrada(&self) -> R<bool> { Ok(boveda(&self.db)?.is_some()) }
    pub fn abierta(&self) -> R<bool> { Ok(!self.cifrada()? || self.clave.is_some()) }
    pub fn clave(&self) -> Option<&Clave> { self.clave.as_ref() }
    pub fn cerrar_boveda(&mut self) { self.clave = None; }
    fn limpiar(&self) -> R<()> { Ok(self.db.query_row("PRAGMA wal_checkpoint(TRUNCATE)", [], |_| Ok(()))?) }

    pub fn leer(&self, c: &str) -> R<Option<String>> {
        let v = ajuste(&self.db, &format!("x:{c}"))?;
        match v { Some(v) if !A_LA_VISTA.contains(&c) => match clave_de(&self.db, self.clave.as_ref())? { Some(k) => cripto::descifrar(k, &v, &format!("ajuste.x:{c}")).map(Some), None => Ok(Some(v)) }, v => Ok(v) }
    }
    pub fn escribir(&self, c: &str, v: Option<&str>) -> R<()> {
        let n = format!("x:{c}");
        let Some(v) = v else { self.db.execute("DELETE FROM ajustes WHERE clave=?", [n])?; return Ok(()) };
        let k = if A_LA_VISTA.contains(&c) { None } else { clave_de(&self.db, self.clave.as_ref())? };
        poner(&self.db, &n, &match k { Some(k) => cripto::cifrar(k, v, &format!("ajuste.{n}"))?, None => v.into() })
    }
    pub fn leer_lista(&self) -> R<Option<String>> { componer(&self.db, self.clave.as_ref()) }

    /// Recibe la lista entera y escribe solo lo que cambió, todo o nada.
    pub fn escribir_lista(&self, t: &str) -> R<()> {
        let d: Value = serde_json::from_str(t)?;
        let (true, Some(pacientes)) = (d["app"] == "pacientes-internados", d["pacientes"].as_array()) else { return Err(Falla::de("Lista no válida")) };
        let (db, k) = (&self.db, clave_de(&self.db, self.clave.as_ref())?);
        en_bloque(db, || {
            let mut hay: HashMap<String, (Fila, i64)> = filas(db)?.into_iter().map(|(f, o)| Ok((f.id.clone(), (pasar(f, k, None)?, o)))).collect::<R<_>>()?;
            for (i, p) in pacientes.iter().enumerate() {
                let (f, i) = (a_fila(p)?, i as i64);
                match hay.remove(&f.id) {
                    None => {
                        let g = pasar(f, None, k)?;
                        db.prepare_cached(&format!("INSERT INTO pacientes(id,orden,{}) VALUES(?,?{})", COL.join(","), ",?".repeat(COL.len())))?.execute(params_from_iter([Sql::Text(g.id.clone()), Sql::Integer(i)].into_iter().chain(g.v.iter().map(a_sql))))?;
                    }
                    Some((v, orden)) => {
                        if v.v != f.v {
                            let g = pasar(f.clone(), None, k)?;
                            db.prepare_cached(&format!("UPDATE pacientes SET {} WHERE id=?", COL.map(|c| format!("{c}=?")).join(",")))?.execute(params_from_iter(g.v.iter().map(a_sql).chain([Sql::Text(g.id.clone())])))?;
                        }
                        if orden != i { db.prepare_cached("UPDATE pacientes SET orden=? WHERE id=?")?.execute((i, &f.id))?; }
                    }
                }
            }
            for id in hay.keys() { db.execute("DELETE FROM pacientes WHERE id=?", [id])?; }
            poner(db, "umbral", &d["umbral"].to_string())?;
            poner(db, "ultimaCopia", &d["ultimaCopia"].to_string())?;
            /* Camas, agenda, pases de guardia y lo que venga: juntos, sin tocar la forma de la base. */
            let mas: Map<String, Value> = d.as_object().into_iter().flatten().filter(|(c, _)| !BASICO.contains(&c.as_str())).map(|(c, x)| (c.clone(), x.clone())).collect();
            if mas.is_empty() { db.execute("DELETE FROM ajustes WHERE clave='mas'", [])?; return Ok(()); }
            let t = Value::Object(mas).to_string();
            poner(db, "mas", &match k { Some(k) => cripto::cifrar(k, &t, "ajuste.mas")?, None => t })
        })
    }
    fn previa(&self, t: &str) -> R<Value> { a_paciente(pasar(de_antes(t)?, clave_de(&self.db, self.clave.as_ref())?, None)?) }
    fn del_historial(&self, sql: &str, de: &[&str], nombre: &str) -> R<Value> {
        let l: Vec<(String, String)> = self.db.prepare(sql)?.query_map(params_from_iter(de), |r| Ok((r.get(0)?, r.get(1)?)))?.collect::<Result<_, _>>()?;
        Ok(Value::Array(l.into_iter().map(|(cuando, t)| Ok(json!({"cuando": cuando, nombre: self.previa(&t)?}))).collect::<R<_>>()?))
    }
    pub fn historial(&self, id: &str) -> R<Value> { self.del_historial("SELECT cuando,antes FROM historial WHERE paciente=? AND accion='cambio' ORDER BY n DESC LIMIT 30", &[id], "previa") }
    pub fn borrados(&self) -> R<Value> { self.del_historial("SELECT cuando, antes FROM historial WHERE n IN (SELECT max(n) FROM historial WHERE accion='borrado' GROUP BY paciente) AND paciente NOT IN (SELECT id FROM pacientes) ORDER BY n DESC", &[], "paciente") }
    pub fn dias(&self) -> R<Vec<String>> { lista_dias(&self.dias) }
    pub fn de_dia(&self, f: &str) -> R<Option<String>> {
        if !self.dias()?.iter().any(|x| x == f) { return Err(Falla::de("No está esa copia")); }
        componer(&solo_leer(&nombre_dia(&self.dias, f))?, self.clave.as_ref())
    }
    pub fn danadas(&self) -> usize { fs::read_dir(&self.carpeta).map(|d| d.flatten().filter(|x| x.file_name().to_string_lossy().starts_with("danada-")).count()).unwrap_or(0) }

    /// Las copias diarias llevan lo mismo que la base: se convierten con ella. Devuelve las que no se pudieron.
    fn convertir_copias(&self, de: Option<&Clave>, a: Option<&Clave>, b: Option<&str>) -> R<Vec<String>> {
        let mut mal = vec![];
        for f in self.dias()? {
            let (fin, tmp) = (nombre_dia(&self.dias, &f), nombre_dia(&self.dias, &f).with_extension("db.tmp"));
            let r = (|| -> R<()> {
                fs::copy(&fin, &tmp)?;
                { let c = Connection::open(&tmp)?; c.execute_batch("PRAGMA journal_mode=DELETE")?; if boveda(&c)?.is_some() != a.is_some() { convertir(&c, de, a, b)?; } }
                Ok(fs::rename(&tmp, &fin)?)
            })();
            if r.is_err() { let _ = fs::remove_file(&tmp); mal.push(f); }
        }
        Ok(mal)
    }
    fn con_frase(&self, frase: &str) -> R<Option<Clave>> { match boveda(&self.db)? { Some(b) => cripto::desenvolver(&b, frase), None => Err(Falla::de("No está cifrada")) } }
    pub fn cifrar_base(&mut self, frase: &str) -> R<Vec<String>> {
        if self.cifrada()? { return Err(Falla::de("Ya está cifrada")); }
        let k = cripto::nueva_clave()?;
        let b = cripto::envolver(&k, frase)?;
        if cripto::desenvolver(&b, frase)?.as_deref() != Some(&*k) { return Err(Falla::de("No se pudo comprobar la contraseña")); }
        convertir(&self.db, None, Some(&k), Some(&b))?;
        self.clave = Some(k);
        self.limpiar()?;
        self.convertir_copias(None, self.clave.as_ref(), Some(&b))
    }
    /// None si la contraseña no es esa.
    pub fn quitar_cifrado(&mut self, frase: &str) -> R<Option<Vec<String>>> {
        let Some(k) = self.con_frase(frase)? else { return Ok(None) };
        convertir(&self.db, Some(&k), None, None)?;
        self.limpiar()?;
        let mal = self.convertir_copias(Some(&k), None, None)?;
        self.clave = None;
        Ok(Some(mal))
    }
    pub fn cambiar_frase(&self, vieja: &str, nueva: &str) -> R<bool> {
        let Some(k) = self.con_frase(vieja)? else { return Ok(false) };
        let b = cripto::envolver(&k, nueva)?;
        poner(&self.db, "x:boveda", &b)?;
        self.limpiar()?;
        /* También en las copias diarias: la contraseña vieja deja de abrirlas. */
        for f in self.dias()? { let _ = Connection::open(nombre_dia(&self.dias, &f)).map_err(Falla::from).and_then(|c| if boveda(&c)?.is_some() { poner(&c, "x:boveda", &b) } else { Ok(()) }); }
        Ok(true)
    }
    pub fn abrir_boveda(&mut self, frase: &str) -> R<bool> { let k = self.con_frase(frase)?; if k.is_some() { self.clave = k; } Ok(self.clave.is_some() && self.abierta()?) }
    /// Con la clave que guardó la cuenta de Windows. Se comprueba leyendo la lista: una clave ajena no vale.
    pub fn abrir_con_clave(&mut self, k: Clave) -> bool { let bien = componer(&self.db, Some(&k)).is_ok(); if bien { self.clave = Some(k); } bien }
}

#[cfg(test)]
mod pruebas {
    use super::*;
    struct Tmp(PathBuf);
    impl Drop for Tmp { fn drop(&mut self) { let _ = fs::remove_dir_all(&self.0); } }
    fn tmp(n: &str) -> Tmp { let p = std::env::temp_dir().join(format!("yay-rust-{n}-{}", std::process::id())); let _ = fs::remove_dir_all(&p); fs::create_dir_all(&p).unwrap(); Tmp(p) }
    const LISTA: &str = r#"{"app":"pacientes-internados","v":2,"pacientes":[{"id":"a","nombre":"Inventada Ñ","edad":41,"cpf":"","cama":"Cama 3","ingreso":"2026-12-20","diagnostico":"Neumonía","medicamento":"","alta":"","listo":false,"alergias":"Penicilina"},{"id":"b","nombre":"Inventado Dos","edad":"","cpf":"","cama":"","ingreso":"2026-12-21","diagnostico":"","medicamento":"","alta":"","listo":true}],"umbral":7,"ultimaCopia":null,"agenda":[{"id":"x","titulo":"Radiografía"}]}"#;
    fn legible(d: &Path, que: &str) -> bool { fs::read_dir(d).unwrap().flatten().any(|x| if x.path().is_dir() { legible(&x.path(), que) } else { fs::read(x.path()).unwrap().windows(que.len()).any(|w| w == que.as_bytes()) }) }

    #[test]
    fn guarda_historial_y_borrados() {
        let t = tmp("uno"); let d = Datos::abrir(&t.0).unwrap();
        assert_eq!(d.leer_lista().unwrap(), None);
        d.escribir_lista(LISTA).unwrap();
        assert_eq!(d.leer_lista().unwrap().unwrap(), LISTA, "vuelve igual, letra por letra");
        d.escribir_lista(LISTA).unwrap();
        assert_eq!(d.historial("a").unwrap(), json!([]), "guardar lo mismo no deja rastro");
        d.escribir_lista(&LISTA.replace("Penicilina", "Látex").replace(r#""edad":41"#, r#""edad":42"#)).unwrap();
        assert_eq!(d.historial("a").unwrap()[0]["previa"]["alergias"], "Penicilina");
        assert_eq!(d.historial("a").unwrap()[0]["previa"]["edad"], 41);
        d.escribir_lista(r#"{"app":"pacientes-internados","v":2,"pacientes":[],"umbral":7}"#).unwrap();
        assert_eq!(d.borrados().unwrap().as_array().unwrap().len(), 2);
        assert!(d.escribir_lista(r#"{"app":"otra"}"#).is_err());
        assert!(d.escribir_lista(&LISTA.replace(r#""id":"b""#, r#""id":"a""#)).is_err());
        assert_eq!(d.borrados().unwrap().as_array().unwrap().len(), 2, "un fallo a medias no deja nada");
    }
    #[test]
    fn cifra_todo_y_vuelve() {
        let t = tmp("dos"); let mut d = Datos::abrir(&t.0).unwrap();
        d.escribir_lista(LISTA).unwrap(); d.escribir_lista(&LISTA.replace("Neumonía", "Asma")).unwrap(); d.escribir("borrador", Some("Inventada")).unwrap(); copia_diaria(&t.0).unwrap();
        assert!(legible(&t.0, "Inventada"));
        assert_eq!(d.cifrar_base("frase inventada 1").unwrap(), Vec::<String>::new());
        for x in ["Inventada", "Penicilina", "Radiograf", "Neumon", "Asma"] { assert!(!legible(&t.0, x), "{x}"); }
        assert_eq!(d.historial("a").unwrap()[0]["previa"]["diagnostico"], "Neumonía");
        assert!(d.de_dia(&hoy()).unwrap().unwrap().contains("Penicilina"));
        drop(d); let mut d = Datos::abrir(&t.0).unwrap();
        assert_eq!(d.leer_lista().unwrap_err().texto, BLOQUEADA); assert!(d.escribir_lista(LISTA).is_err()); assert!(d.leer("borrador").is_err());
        assert!(!d.abrir_boveda("otra frase larga").unwrap()); assert!(!d.abrir_con_clave(cripto::nueva_clave().unwrap()));
        assert!(d.cambiar_frase("frase inventada 1", "frase inventada 2").unwrap()); assert!(!d.abrir_boveda("frase inventada 1").unwrap()); assert!(d.abrir_boveda("frase inventada 2").unwrap());
        assert_eq!(d.leer("borrador").unwrap().unwrap(), "Inventada");
        assert_eq!(d.quitar_cifrado("mala mala mala").unwrap(), None); assert_eq!(d.quitar_cifrado("frase inventada 2").unwrap(), Some(vec![]));
        assert_eq!(d.leer_lista().unwrap().unwrap(), LISTA.replace("Neumonía", "Asma"));
    }
    #[test]
    fn base_danada() {
        let t = tmp("tres"); { let d = Datos::abrir(&t.0).unwrap(); d.escribir_lista(LISTA).unwrap(); copia_diaria(&t.0).unwrap(); }
        for s in ["-wal", "-shm"] { let _ = fs::remove_file(t.0.join(format!("pacientes.db{s}"))); }
        fs::write(t.0.join("pacientes.db"), "esto no es una base de datos, ni de lejos".repeat(200)).unwrap();
        let d = Datos::abrir(&t.0).unwrap();
        assert!(d.aviso[0].contains("Se abrió la copia")); assert_eq!(d.danadas(), 1); assert_eq!(d.leer_lista().unwrap().unwrap(), LISTA);
    }
    #[test]
    fn trae_la_lista_anterior() {
        let t = tmp("cuatro"); let (antes, nueva) = (t.0.join("antes"), t.0.join("nueva").join("datos"));
        assert_eq!(traer(&antes, &nueva).unwrap(), None, "sin programa anterior no hace nada");
        let mut a = Datos::abrir(&antes).unwrap(); a.escribir_lista(LISTA).unwrap(); a.escribir_lista(&LISTA.replace("Asma", "x").replace("41", "42")).unwrap(); copia_diaria(&antes).unwrap(); a.cifrar_base("frase inventada 1").unwrap(); a.escribir("llavero", Some("de Electron")).unwrap();
        assert_eq!(traer(&antes, &nueva).unwrap(), Some(2), "también con el otro abierto y cifrada");
        let mut n = Datos::abrir(&nueva).unwrap(); assert_eq!(n.leer_lista().unwrap_err().texto, BLOQUEADA); assert!(n.abrir_boveda("frase inventada 1").unwrap());
        assert_eq!(n.leer_lista().unwrap(), a.leer_lista().unwrap()); assert_eq!(n.historial("a").unwrap(), a.historial("a").unwrap()); assert_eq!(n.dias().unwrap(), a.dias().unwrap()); assert!(n.de_dia(&hoy()).unwrap().is_some());
        assert_eq!(n.leer("llavero").unwrap(), None); assert_eq!(a.leer("llavero").unwrap().unwrap(), "de Electron");
        n.escribir_lista(r#"{"app":"pacientes-internados","v":2,"pacientes":[],"umbral":7}"#).unwrap();
        assert_eq!(traer(&antes, &nueva).unwrap(), None, "solo la primera vez"); assert!(a.leer_lista().unwrap().unwrap().contains("Inventada"));
        drop(a); for s in ["-wal", "-shm"] { let _ = fs::remove_file(antes.join(format!("pacientes.db{s}"))); }
        fs::write(antes.join("pacientes.db"), "roto ".repeat(3000)).unwrap(); let otra = t.0.join("otra").join("datos");
        assert!(traer(&antes, &otra).is_err()); assert!(!otra.exists() && !otra.with_file_name("datos-a-medias").exists(), "si falla no deja nada a medias");
    }
}
