#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
//! Yaydeling en Tauri. Hace lo mismo que programa/principal.cjs, con la misma página.
mod cripto;
mod datos;
mod sistema;

use base64::{engine::general_purpose::STANDARD as B64, Engine};
use datos::{hoy, Datos, Falla, R};
use serde_json::{json, Value};
use std::{fs, io::Write, path::{Path, PathBuf}, sync::{atomic::{AtomicBool, AtomicU64, Ordering::SeqCst}, Mutex, MutexGuard}, thread, time::{Duration, Instant}};
use tauri::{http, AppHandle, Manager, WebviewUrl, WebviewWindow, WebviewWindowBuilder, WindowEvent};

const LISTA: &str = "pacientes-internados-v2";
const RESERVADOS: [&str; 5] = ["usbProtegida", "carpeta", "boveda", "llavero", "llaveroTauri"];
const PAGINA: &str = "http://tauri.localhost";

#[derive(Default)]
struct Estado { carpeta: String, error: String, hora: String, cifrada: bool }
/// `copiando` se toma siempre antes que `datos`: las copias van aparte y nunca a la vez que un cambio de contraseña.
struct Todo { copiando: Mutex<()>, datos: Mutex<Datos>, estado: Mutex<Estado>, pendiente: Mutex<Option<Instant>>, fallos: AtomicU64, cerrando: AtomicBool, dibujada: AtomicBool, prueba: Prueba }
/// Solo con --prueba: carpetas en lugar de las ventanas de elegir archivo.
#[derive(Default)]
struct Prueba { si: bool, lenta: bool, reloj: Option<PathBuf>, datos: Option<PathBuf>, usb: Option<PathBuf>, fuera: Option<PathBuf>, antes: Option<PathBuf> }

fn cerrojo<T>(m: &Mutex<T>) -> MutexGuard<'_, T> { m.lock().unwrap_or_else(|e| e.into_inner()) }
fn ventana(app: &AppHandle) -> R<WebviewWindow> { app.get_webview_window("main").ok_or_else(|| Falla::de("Sin ventana")) }
/// Escribe al lado y cambia el nombre al final: un corte a medias nunca deja un archivo roto.
fn escribir_archivo(destino: &Path, contenido: &[u8]) -> std::io::Result<()> {
    let mut tmp = destino.as_os_str().to_owned(); tmp.push(".tmp");
    { let mut f = fs::File::create(&tmp)?; f.write_all(contenido)?; f.sync_all()?; }
    fs::rename(&tmp, destino)
}
fn di(d: &Datos, es: &str, pt: &str) -> String {
    let en_pt = match d.leer("idioma") { Ok(Some(i)) => i.starts_with("pt"), _ => sistema::en_portugues() };
    if en_pt { pt } else { es }.to_string()
}

impl Prueba {
    /// Con `--reloj=carpeta` la inactividad se lee de `quieto` y el bloqueo solo se apunta en `bloqueos`: no bloquea Windows.
    fn inactivo(&self) -> u32 { match &self.reloj { Some(c) => fs::read_to_string(c.join("quieto")).ok().and_then(|x| x.trim().parse().ok()).unwrap_or(0), None => sistema::inactivo() } }
    fn bloquear(&self) -> bool {
        let Some(c) = &self.reloj else { return sistema::bloquear_windows() };
        fs::OpenOptions::new().create(true).append(true).open(c.join("bloqueos")).and_then(|mut f| f.write_all(b"x")).is_ok()
    }
}
/// ¿Toca bloquear ahora? Una sola vez por rato sin tocar la computadora: al volver a entrar no se repite.
fn toca_bloquear(min: u32, quieto: u32, bloqueado: &mut bool) -> bool {
    let vence = [5, 10, 15].contains(&min) && quieto >= min * 60;
    if !vence { *bloqueado = false; }
    vence && !*bloqueado
}
impl Todo {
    fn en_json(&self, d: &Datos) -> Value {
        let e = cerrojo(&self.estado);
        json!({"carpeta": e.carpeta, "error": e.error, "hora": e.hora, "cifrada": e.cifrada, "admiteCifrado": true, "aviso": di(d, &d.aviso[0], &d.aviso[1])})
    }
    /// Copia diaria y copia en la USB. Solo toma los datos un instante: con una USB lenta la pantalla sigue respondiendo.
    fn respaldar(&self, app: &AppHandle) {
        let _una = cerrojo(&self.copiando);
        *cerrojo(&self.pendiente) = None;
        let (carpeta, protegido, lista, mut e) = {
            let d = cerrojo(&self.datos);
            if !d.abierta().unwrap_or(false) { return; } /* cerrada con contraseña: no hay nada que copiar */
            let protegido = d.leer("usbProtegida").ok().flatten();
            let e = Estado { hora: cerrojo(&self.estado).hora.clone(), cifrada: protegido.is_some(), carpeta: d.leer("carpeta").ok().flatten().unwrap_or_default(), ..Default::default() };
            (d.carpeta.clone(), protegido, if e.carpeta.is_empty() { None } else { d.leer_lista().ok().flatten() }, e)
        };
        let falla = |es: &str, pt: &str| di(&cerrojo(&self.datos), es, pt);
        if datos::copia_diaria(&carpeta).is_err() { e.error = falla("No se pudo hacer la copia diaria. Revisa si queda espacio en la laptop.", "Não foi possível fazer a cópia diária. Confira se há espaço no notebook."); }
        let lista = lista.and_then(|t| serde_json::from_str::<Value>(&t).ok()).filter(|l| l["pacientes"].as_array().is_some_and(|p| !p.is_empty()));
        if let Some(mut l) = lista {
            l["copiaHecha"] = json!(chrono::Utc::now().format("%Y-%m-%dT%H:%M:%S%.3fZ").to_string());
            match protegido.map(|p| sistema::cifrar_usb(&l.to_string(), &p)).unwrap_or_else(|| Ok(l.to_string())) {
                Err(_) => e.error = falla("No se pudo cifrar. Se detuvo la copia USB. Configura la clave de nuevo.", "Falha ao criptografar. Backup USB interrompido. Configure a chave novamente."),
                Ok(t) => {
                    let c = Path::new(&e.carpeta);
                    if self.prueba.lenta { thread::sleep(Duration::from_secs(2)); }
                    if c.is_dir() && escribir_archivo(&c.join(format!("pacientes-{}{}.json", hoy(), if e.cifrada { "-aes" } else { "" })), t.as_bytes()).is_ok() { e.hora = chrono::Local::now().format("%H:%M").to_string(); }
                    else { e.error = falla(&format!("No se encuentra «{}» para el respaldo. Si es la USB, conéctala. La lista sí está guardada en la laptop.", e.carpeta), &format!("«{}» não foi encontrada para o backup. Se for o pen drive, conecte-o. A lista está salva no notebook.", e.carpeta)); }
                }
            }
        }
        *cerrojo(&self.estado) = e;
        let x = self.en_json(&cerrojo(&self.datos));
        if let Ok(w) = ventana(app) { let _ = w.eval(format!("window.__avisar?.('estado',{x})")); }
    }
    /// Cada contraseña equivocada hace esperar un poco más.
    fn freno(&self) { let n = self.fallos.load(SeqCst); if n > 2 { thread::sleep(Duration::from_millis((n * 500).min(8000))); } }
    fn anotar(&self, bien: bool) { if bien { self.fallos.store(0, SeqCst) } else { self.fallos.fetch_add(1, SeqCst); } }
    fn sin_hora(&self) { cerrojo(&self.estado).hora.clear(); }
}
fn seguridad(d: &Datos) -> R<Value> { Ok(json!({"cifrada": d.cifrada()?, "abierta": d.abierta()?, "sola": d.leer("llaveroTauri")?.is_some(), "llavero": true})) }
/// La clave de los datos, guardada además con la cuenta de Windows: así no pide contraseña al abrir.
fn recordar(d: &Datos, si: bool) -> R<()> {
    let v = match d.clave() { Some(k) if si => Some(sistema::proteger(&**k)?), _ => None };
    d.escribir("llaveroTauri", v.as_deref())
}
fn guardar_como(app: &AppHandle, t: &Todo, nombre: &str, contenido: &[u8]) -> R<Value> {
    let nombre = Path::new(nombre).file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_default();
    let ext = Path::new(&nombre).extension().map(|x| x.to_string_lossy().into_owned()).unwrap_or_default();
    let (tipo, decir) = { let d = cerrojo(&t.datos); (match ext.as_str() {
        "json" => di(&d, "Copia de pacientes", "Cópia de pacientes"), "xlsx" => di(&d, "Libro de Excel", "Planilha do Excel"), "pdf" => "Documento PDF".into(), _ => return Err(Falla::de("Tipo no permitido")),
    }, [di(&d, "No se pudo guardar. Si ese archivo está abierto, ciérralo y prueba otra vez.", "Não foi possível salvar. Se esse arquivo estiver aberto, feche-o e tente de novo."), di(&d, "No se pudo guardar ahí. Prueba en otra carpeta.", "Não foi possível salvar aí. Tente em outra pasta.")]) };
    let ruta = match &t.prueba.fuera { Some(f) => Some(f.join(&nombre)), None => {
        let mut v = rfd::FileDialog::new().set_parent(&ventana(app)?).set_file_name(&nombre).add_filter(tipo, &[&ext]);
        if let Ok(d) = app.path().document_dir() { v = v.set_directory(d); }
        v.save_file()
    } };
    let Some(ruta) = ruta else { return Ok(json!({"nombre": "", "error": ""})) };
    Ok(match escribir_archivo(&ruta, contenido) {
        Ok(()) => json!({"nombre": ruta.file_name().map(|n| n.to_string_lossy()), "error": ""}),
        Err(e) => json!({"nombre": "", "error": decir[!matches!(e.raw_os_error(), Some(5 | 32 | 33)) as usize]}),
    })
}

fn atender(app: &AppHandle, canal: &str, a: &[Value]) -> R<Value> {
    let t = app.state::<Todo>();
    let txt = |i: usize| a.get(i).and_then(Value::as_str).ok_or_else(|| Falla::de("No permitido"));
    let si = |i: usize| a.get(i).and_then(Value::as_bool).unwrap_or(false);
    let libre = |c| if RESERVADOS.contains(&c) { Err(Falla::de("No permitido")) } else { Ok(c) };
    let datos = || cerrojo(&t.datos);
    Ok(match canal {
        "leer" => json!(match txt(0)? { LISTA => datos().leer_lista()?, c => datos().leer(libre(c)?)? }),
        "escribir" => {
            if txt(0)? == LISTA { datos().escribir_lista(txt(1)?)?; cerrojo(&t.pendiente).get_or_insert_with(Instant::now); }
            else { datos().escribir(libre(txt(0)?)?, a.get(1).and_then(Value::as_str))?; }
            Value::Null
        }
        "historial" => datos().historial(txt(0)?)?,
        "borrados" => datos().borrados()?,
        "dias" => json!(datos().dias()?),
        "deDia" => json!(datos().de_dia(txt(0)?)?),
        "seguridad" => seguridad(&datos())?,
        "estado" => t.en_json(&datos()),
        "tema" => {
            t.dibujada.store(true, SeqCst); /* es lo primero que pide la pantalla al dibujarse */
            let c = txt(0)?;
            if c == "dia" || c == "noche" { datos().escribir("tema", Some(c))?; let _ = ventana(app)?.set_theme(Some(if c == "noche" { tauri::Theme::Dark } else { tauri::Theme::Light })); }
            Value::Null
        }
        "bloquear" => {
            if !datos().cifrada()? { return Ok(json!(false)); }
            let falta = cerrojo(&t.pendiente).is_some();
            if falta { t.respaldar(app); }
            datos().cerrar_boveda(); json!(true)
        }
        "abrir" => { t.freno(); let bien = datos().abrir_boveda(txt(0)?)?; t.anotar(bien); if bien { t.respaldar(app); } json!(bien) }
        "cifrar" => {
            let r = {
                let _una = cerrojo(&t.copiando); let mut d = datos();
                let mal = d.cifrar_base(txt(0)?)?;
                recordar(&d, si(1))?;
                let usb_mal = sistema::preparar_usb(txt(0)?).and_then(|p| d.escribir("usbProtegida", Some(&p))).is_err();
                json!({"mal": mal, "usbMal": usb_mal, "danadas": d.danadas()})
            };
            t.sin_hora(); t.respaldar(app); r
        }
        "descifrar" => { t.freno(); let mal = { let _una = cerrojo(&t.copiando); let mal = datos().quitar_cifrado(txt(0)?)?; mal }; t.anotar(mal.is_some()); if mal.is_some() { t.respaldar(app); } json!(mal) }
        "cambiarFrase" => {
            t.freno();
            let (bien, usb) = {
                let _una = cerrojo(&t.copiando); let d = datos(); let bien = d.cambiar_frase(txt(0)?, txt(1)?)?; let usb = bien && d.leer("usbProtegida")?.is_some();
                if usb { d.escribir("usbProtegida", Some(&sistema::preparar_usb(txt(1)?)?))?; } (bien, usb)
            };
            t.anotar(bien); if usb { t.respaldar(app); }
            json!(bien)
        }
        "recordar" => { let d = datos(); if d.clave().is_none() { return Err(Falla::de("No permitido")); } recordar(&d, si(0))?; seguridad(&d)? }
        "guardar" => { let c = &a.get(1).ok_or_else(|| Falla::de("No permitido"))?; let b = match c.as_str() { Some(s) => s.as_bytes().to_vec(), None => B64.decode(c["base64"].as_str().unwrap_or("")).map_err(|_| Falla::de("No permitido"))? }; guardar_como(app, &t, txt(0)?, &b)? }
        "pdf" => guardar_como(app, &t, txt(0)?, &sistema::pdf(&ventana(app)?)?)?,
        "protegerUSB" => { let p = sistema::preparar_usb(txt(0)?)?; datos().escribir("usbProtegida", Some(&p))?; t.sin_hora(); t.respaldar(app); t.en_json(&datos()) }
        "elegirCarpeta" => {
            let titulo = di(&datos(), "Elige la USB o una carpeta", "Escolha o pen drive ou uma pasta");
            let c = match &t.prueba.usb { Some(u) => Some(u.clone()), None => rfd::FileDialog::new().set_parent(&ventana(app)?).set_title(titulo).pick_folder() };
            if let Some(c) = c { datos().escribir("carpeta", Some(&c.to_string_lossy()))?; t.sin_hora(); t.respaldar(app); }
            t.en_json(&datos())
        }
        "respaldar" => { t.respaldar(app); t.en_json(&datos()) }
        "abrirCarpeta" => { let c = datos().carpeta.clone(); std::process::Command::new("explorer.exe").arg(c).spawn()?; Value::Null }
        "cerrar" => { app.exit(0); Value::Null }
        _ => return Err(Falla::de("No permitido")),
    })
}

/// Si la pantalla no llegó a dibujarse, se vuelve a cargar. No hay nada escrito que perder.
fn revivir(app: AppHandle) {
    for _ in 0..3 {
        thread::sleep(Duration::from_secs(10)); /* un primer arranque lento puede pasar de 6 */
        if app.state::<Todo>().dibujada.load(SeqCst) { return; }
        if let Ok(w) = ventana(&app) { let _ = w.reload(); }
    }
}

/// Copia pendiente a los 2,5 s, USB que vuelve cada 30 s y bloqueo por inactividad cada 10 s.
fn vigilar(app: AppHandle) {
    let mut bloqueado = false;
    for n in 1u64.. {
        thread::sleep(Duration::from_millis(500));
        let t = app.state::<Todo>();
        let toca = cerrojo(&t.pendiente).is_some_and(|x| x.elapsed() > Duration::from_millis(2500)) || (n % 60 == 0 && !cerrojo(&t.estado).error.is_empty());
        if toca { t.respaldar(&app); }
        if n % 20 == 0 || t.prueba.reloj.is_some() {
            let min: u32 = cerrojo(&t.datos).leer("bloqueo").ok().flatten().and_then(|x| x.parse().ok()).unwrap_or(0);
            if toca_bloquear(min, t.prueba.inactivo(), &mut bloqueado) {
                if let Ok(w) = ventana(&app) { let _ = w.eval("window.__avisar?.('inactiva')"); }
                bloqueado = t.prueba.bloquear(); /* si Windows no quiso, lo intenta de nuevo */
            }
        }
    }
}

/// Avisa y se cierra sin haber tocado nada.
fn fatal(titulo: [&str; 2], texto: [&str; 2], detalle: &str) -> ! {
    let i = sistema::en_portugues() as usize;
    rfd::MessageDialog::new().set_level(rfd::MessageLevel::Error).set_title(titulo[i]).set_description(format!("{}\n\n{detalle}", texto[i]).trim_end()).show();
    std::process::exit(1)
}

fn main() {
    let arg = |n: &str| std::env::args().find_map(|a| a.strip_prefix(&format!("--{n}=")).map(PathBuf::from));
    let si = std::env::args().any(|a| a == "--prueba");
    let prueba = if si { Prueba { si, lenta: std::env::args().any(|a| a == "--usb-lenta"), datos: arg("datos"), usb: arg("usb"), reloj: arg("reloj"), fuera: arg("fuera"), antes: arg("antes") } } else { Prueba::default() };
    let mut b = tauri::Builder::default();
    if !si || std::env::args().any(|a| a == "--unica") { b = b.plugin(tauri_plugin_single_instance::init(|app, _, _| if let Ok(w) = ventana(app) { let _ = w.unminimize(); let _ = w.set_focus(); })); }
    let app = b
        .register_asynchronous_uri_scheme_protocol("programa", |ctx, req, responder| {
            let app = ctx.app_handle().clone();
            /* Solo la página del programa puede pedir cosas. */
            let propia = ctx.webview_label() == "main" && req.method() == "POST" && req.headers().get("origin").is_some_and(|o| o == PAGINA);
            thread::spawn(move || {
                let r = if propia { serde_json::from_slice::<Vec<Value>>(req.body()).map_err(Falla::from).and_then(|a| atender(&app, req.uri().path().trim_matches('/'), &a)) } else { Err(Falla::de("No permitido")) };
                let t = match r { Ok(v) => json!({"valor": v}), Err(e) => json!({"error": e.texto}) }.to_string();
                if let Ok(r) = http::Response::builder().header("content-type", "application/json").header("access-control-allow-origin", PAGINA).header("cache-control", "no-store").body(t.into_bytes()) { responder.respond(r); }
            });
        })
        .setup(move |app| {
            let raiz = match &prueba.datos { Some(d) => d.clone(), None => app.path().app_data_dir()? };
            let carpeta = raiz.join("datos");
            /* La carpeta de la versión en Electron. En las pruebas, solo la que se indique. */
            let antes = if prueba.si { prueba.antes.clone() } else { Some(app.path().data_dir()?.join("Pacientes de Yaydeling")) };
            let vino = match antes.filter(|a| !carpeta.exists() && a.join("datos").join("pacientes.db").exists()) {
                /* Mientras está abierto, Electron mantiene este archivo. Con los dos a la vez se perderían los últimos cambios. */
                Some(a) if a.join("lockfile").exists() => fatal(["Cierra primero el programa anterior", "Feche primeiro o programa anterior"], ["«Pacientes de Yaydeling» está abierto. Ciérralo y vuelve a abrir este: así trae la lista completa.", "«Pacientes de Yaydeling» está aberto. Feche-o e abra este de novo: assim a lista vem completa."], ""),
                Some(a) => datos::traer(&a.join("datos"), &carpeta).unwrap_or_else(|e| fatal(["No se pudo traer la lista", "Não foi possível trazer a lista"], ["No se ha cambiado nada. Tu lista sigue en el programa anterior: ábrelo una vez, ciérralo y prueba de nuevo.", "Nada foi alterado. Sua lista continua no programa anterior: abra-o uma vez, feche-o e tente de novo."], &e.texto)),
                None => None,
            };
            let mut datos = Datos::abrir(&carpeta).unwrap_or_else(|e| fatal(["No se pudo abrir la lista", "Não foi possível abrir a lista"], ["Los datos no se han tocado. Reinicia la laptop y prueba otra vez.", "Os dados não foram alterados. Reinicie o notebook e tente de novo."], &e.texto));
            if let Some(n) = vino { datos.aviso = [format!("Se trajo tu lista del programa anterior ({n} en total, con las altas). Desde ahora usa solo este: lo que anotes en el otro no llega aquí."), format!("Sua lista veio do programa anterior ({n} no total, com as altas). A partir de agora use só este: o que anotar no outro não chega aqui.")]; }
            if let (false, Ok(Some(l))) = (datos.abierta().unwrap_or(true), datos.leer("llaveroTauri")) {
                if let Some(k) = sistema::desproteger(&l).ok().and_then(|b| <[u8; 32]>::try_from(&b[..]).ok()) { datos.abrir_con_clave(zeroize::Zeroizing::new(k)); }
            }
            let prueba_si = prueba.si;
            let en_blanco = prueba.si && std::env::args().any(|a| a == "--en-blanco"); /* para probar «revivir» */
            let noche = datos.leer("tema").ok().flatten().as_deref() == Some("noche");
            let (maximizar, h) = (!prueba.si, app.handle().clone());
            app.manage(Todo { copiando: Default::default(), datos: Mutex::new(datos), estado: Default::default(), pendiente: Default::default(), fallos: Default::default(), cerrando: Default::default(), dibujada: Default::default(), prueba });
            app.state::<Todo>().respaldar(&h);
            /* Solo con --prueba: por este puerto las pruebas hablan con la página. Se repiten las opciones que Tauri pone siempre. */
            let puerto = std::env::args().find_map(|a| a.strip_prefix("--puerto=").and_then(|p| p.parse::<u16>().ok())).filter(|_| prueba_si);
            let mut opciones = String::from("--disable-features=msWebOOUI,msPdfOOUI,msSmartScreenProtection");
            if let Some(p) = puerto { opciones += &format!(",CalculateNativeWinOcclusion --remote-debugging-port={p}"); }
            let w = WebviewWindowBuilder::new(app, "main", WebviewUrl::App("index.html".into()))
                .title("Yaydeling (Tauri, en pruebas)").inner_size(1366.0, 768.0).min_inner_size(420.0, 480.0).maximized(maximizar)
                .theme(Some(if noche { tauri::Theme::Dark } else { tauri::Theme::Light }))
                .background_color(if noche { tauri::window::Color(15, 23, 31, 255) } else { tauri::window::Color(244, 246, 248, 255) })
                .data_directory(raiz.join("web"))
                .additional_browser_args(&opciones)
                .disable_drag_drop_handler() /* sin esto Windows no deja arrastrar las tarjetas */
                .initialization_script(include_str!("programa.js"))
                .initialization_script(if en_blanco { "if (!sessionStorage.blanca) { sessionStorage.blanca = 1; window.stop(); }" } else { "" })
                .on_navigation(|u| u.host_str() == Some("tauri.localhost"))
                .build()?;
            sistema::preparar_ventana(&w);
            let h2 = h.clone();
            thread::spawn(move || revivir(h2));
            thread::spawn(move || vigilar(h));
            Ok(())
        })
        .on_window_event(|w, x| if let WindowEvent::CloseRequested { api, .. } = x {
            /* Antes de irse, la página guarda lo que quedó a medias. Si no contesta, se cierra igual. */
            let app = w.app_handle().clone();
            if app.state::<Todo>().cerrando.swap(true, SeqCst) { return; }
            api.prevent_close();
            if let Ok(w) = ventana(&app) { let _ = w.eval("try{dispatchEvent(new Event('pagehide'))}finally{window.programa.cerrar()}"); }
            thread::spawn(move || { thread::sleep(Duration::from_secs(4)); app.exit(0); });
        })
        .build(tauri::generate_context!()).expect("Yaydeling");
    app.run(|app, x| if let tauri::RunEvent::Exit = x {
        let t = app.state::<Todo>();
        let falta = cerrojo(&t.pendiente).is_some();
        if falta { t.respaldar(app); }
    });
}

#[cfg(test)]
mod pruebas {
    use super::*;
    /// Recorre los segundos indicados de 10 en 10, como el programa, y devuelve cuándo bloqueó.
    fn recorre(min: u32, hasta: u32, bloqueado: &mut bool, sale_bien: bool) -> Vec<u32> {
        (0..=hasta).step_by(10).filter(|&q| { let toca = toca_bloquear(min, q, bloqueado); if toca { *bloqueado = sale_bien; } toca }).collect()
    }
    #[test]
    fn bloquea_a_su_hora_y_una_sola_vez() {
        for min in [5, 10, 15] {
            let mut b = false;
            assert_eq!(recorre(min, 4 * 3600, &mut b, true), [min * 60]); /* horas sin nadie: un solo bloqueo */
            assert!(!toca_bloquear(min, 0, &mut b)); /* al entrar no se repite */
            assert!(recorre(min, min * 60 - 10, &mut b, true).is_empty());
            assert_eq!(recorre(min, min * 60, &mut b, true), [min * 60]); /* y vuelve a contar */
        }
    }
    #[test]
    fn apagado_no_bloquea_y_si_falla_insiste() {
        for min in [0, 1, 7] { assert!(recorre(min, 7200, &mut false, true).is_empty()); }
        assert_eq!(recorre(5, 320, &mut false, false), [300, 310, 320]);
    }
}
