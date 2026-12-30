//! Lo propio de Windows: claves guardadas con la cuenta, inactividad, idioma y PDF.
use crate::{cripto, datos::{Falla, R}};
use base64::{engine::general_purpose::STANDARD as B64, Engine};
use serde_json::{json, Value};
use windows::Win32::{Foundation::{LocalFree, HLOCAL}, Security::Cryptography::{CryptProtectData, CryptUnprotectData, CRYPTPROTECT_UI_FORBIDDEN, CRYPT_INTEGER_BLOB}};
use zeroize::{Zeroize, Zeroizing};

const MARCA: &str = "dpapi1:";
fn pasar(datos: &[u8], guardar: bool) -> R<Zeroizing<Vec<u8>>> {
    let entra = CRYPT_INTEGER_BLOB { cbData: datos.len() as u32, pbData: datos.as_ptr() as *mut u8 };
    let mut sale = CRYPT_INTEGER_BLOB::default();
    // SAFETY: `entra` apunta a `datos`, vivo durante la llamada; `sale` lo reserva Windows y se copia, se limpia y se libera una vez.
    unsafe {
        if guardar { CryptProtectData(&entra, None, None, None, None, CRYPTPROTECT_UI_FORBIDDEN, &mut sale) } else { CryptUnprotectData(&entra, None, None, None, None, CRYPTPROTECT_UI_FORBIDDEN, &mut sale) }.map_err(|e| Falla::de(e.message()))?;
        let s = std::slice::from_raw_parts_mut(sale.pbData, sale.cbData as usize);
        let v = Zeroizing::new(s.to_vec());
        s.zeroize();
        LocalFree(Some(HLOCAL(sale.pbData.cast())));
        Ok(v)
    }
}
/// Solo la misma cuenta de Windows puede volver a abrirlo.
pub fn proteger(datos: &[u8]) -> R<String> { Ok(format!("{MARCA}{}", B64.encode(&*pasar(datos, true)?))) }
pub fn desproteger(t: &str) -> R<Zeroizing<Vec<u8>>> { pasar(&B64.decode(t.strip_prefix(MARCA).ok_or_else(|| Falla::de("Clave de otro programa"))?).map_err(|_| Falla::de("Clave dañada"))?, false) }

/// Clave de las copias de la USB: sal y clave derivada, protegidas por la cuenta. Igual que usb.cjs.
pub fn preparar_usb(frase: &str) -> R<String> {
    if !cripto::larga(frase) { return Err(Falla::de("USB")); }
    let sal = cripto::azar::<16>()?;
    let k = cripto::derivar(frase, &sal, cripto::VUELTAS);
    proteger(&Zeroizing::new([&sal[..], &k[..]].concat()))
}
/// Mismo formato que proteccion.js. Una clave inaccesible detiene la escritura.
pub fn cifrar_usb(texto: &str, protegido: &str) -> R<String> {
    let p = desproteger(protegido)?;
    if p.len() != 48 { return Err(Falla::de("USB")); }
    let k: cripto::Clave = Zeroizing::new(p[16..].try_into().map_err(|_| Falla::de("USB"))?);
    let iv = cripto::azar::<12>()?;
    Ok(json!({"protegida": 1, "salt": &p[..16], "iv": iv, "datos": B64.encode(cripto::sellar(&k, &iv, texto.as_bytes(), b"")?)}).to_string())
}
pub fn en_portugues() -> bool {
    let mut b = [0u16; 85];
    // SAFETY: Windows escribe como mucho 85 unidades en `b`.
    let n = unsafe { windows::Win32::Globalization::GetUserDefaultLocaleName(&mut b) };
    String::from_utf16_lossy(&b[..n.max(0) as usize]).to_lowercase().starts_with("pt")
}
/// Segundos sin tocar teclado ni ratón.
pub fn inactivo() -> u32 {
    use windows::Win32::{System::SystemInformation::GetTickCount, UI::Input::KeyboardAndMouse::{GetLastInputInfo, LASTINPUTINFO}};
    let mut x = LASTINPUTINFO { cbSize: std::mem::size_of::<LASTINPUTINFO>() as u32, dwTime: 0 };
    // SAFETY: `x` tiene el tamaño declarado.
    unsafe { if GetLastInputInfo(&mut x).as_bool() { GetTickCount().wrapping_sub(x.dwTime) / 1000 } else { 0 } }
}
// SAFETY: no recibe punteros.
pub fn bloquear_windows() -> bool { unsafe { windows::Win32::System::Shutdown::LockWorkStation().is_ok() } }

/// Sin menú del navegador, recarga ni zoom con teclas: se comporta como un programa.
pub fn preparar_ventana(w: &tauri::WebviewWindow) {
    use windows::core::Interface;
    let _ = w.with_webview(|v| unsafe {
        // SAFETY: se llama en el hilo de la ventana, con el control vivo.
        if let Ok(s) = v.controller().CoreWebView2().and_then(|c| c.Settings()) {
            let _ = s.SetAreDefaultContextMenusEnabled(false);
            let _ = s.SetIsStatusBarEnabled(false);
            if let Ok(s) = s.cast::<webview2_com::Microsoft::Web::WebView2::Win32::ICoreWebView2Settings3>() { let _ = s.SetAreBrowserAcceleratorKeysEnabled(false); }
        }
    });
}
/// El mismo motor de PDF que usa Electron, con pie y número de página. No llamar desde el hilo de la ventana.
pub fn pdf(w: &tauri::WebviewWindow) -> R<Vec<u8>> {
    let (tx, rx) = std::sync::mpsc::channel::<R<String>>();
    let pide = json!({"preferCSSPageSize": true, "displayHeaderFooter": true, "headerTemplate": "<span></span>", "footerTemplate": "<div style=\"width:100%;font:9px Segoe UI;text-align:center;color:#555\">Pacientes de Yaydeling &nbsp;|&nbsp; Página <span class=\"pageNumber\"></span> de <span class=\"totalPages\"></span></div>"}).to_string();
    let falla = |e: windows::core::Error| Falla::de(e.message());
    w.with_webview(move |v| {
        let tx2 = tx.clone();
        let lista = webview2_com::CallDevToolsProtocolMethodCompletedHandler::create(Box::new(move |r, t| { let _ = tx2.send(r.map(|_| t).map_err(falla)); Ok(()) }));
        // SAFETY: se llama en el hilo de la ventana; los textos viven hasta que vuelve la llamada.
        let r = unsafe { v.controller().CoreWebView2().and_then(|c| c.CallDevToolsProtocolMethod(&windows::core::HSTRING::from("Page.printToPDF"), &windows::core::HSTRING::from(pide), &lista)) };
        if let Err(e) = r { let _ = tx.send(Err(falla(e))); }
    }).map_err(|e| Falla::de(e.to_string()))?;
    let r: Value = serde_json::from_str(&rx.recv_timeout(std::time::Duration::from_secs(60)).map_err(|_| Falla::de("El PDF no terminó"))??)?;
    B64.decode(r["data"].as_str().unwrap_or("")).ok().filter(|b| b.starts_with(b"%PDF")).ok_or_else(|| Falla::de("PDF vacío"))
}

#[cfg(test)]
mod pruebas {
    use super::*;
    #[test]
    fn cuenta_de_windows() {
        let p = proteger(b"secreto").unwrap();
        assert!(!p.contains("secreto")); assert_eq!(&**desproteger(&p).unwrap(), b"secreto"); assert!(desproteger("djEw").is_err());
        let c: Value = serde_json::from_str(&cifrar_usb("lista", &preparar_usb("frase larga 123").unwrap()).unwrap()).unwrap();
        assert_eq!(c["protegida"], 1); assert_eq!(c["iv"].as_array().unwrap().len(), 12);
    }
}
