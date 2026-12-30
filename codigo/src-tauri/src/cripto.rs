//! Cifrado de la base: el mismo formato que programa/cripto.cjs, para que los dos programas abran el mismo archivo.
use crate::datos::{Falla, R};
use aes_gcm::{aead::{Aead, KeyInit, Payload}, Aes256Gcm, Nonce};
use base64::{engine::general_purpose::STANDARD as B64, Engine};
use serde_json::{json, Value};
use unicode_normalization::UnicodeNormalization;
use zeroize::Zeroizing;

pub type Clave = Zeroizing<[u8; 32]>;
pub const VUELTAS: u32 = 600_000;
const MARCA: &str = "aes1:";
const ENVOLTURA: &str = "yaydeling-boveda";

pub fn azar<const N: usize>() -> R<[u8; N]> {
    let mut b = [0u8; N];
    getrandom::fill(&mut b).map_err(|e| Falla::de(e.to_string()))?;
    Ok(b)
}
pub fn nueva_clave() -> R<Clave> { Ok(Zeroizing::new(azar()?)) }

/// Cifra y devuelve el texto con su sello, sin el IV delante.
pub fn sellar(clave: &[u8; 32], iv: &[u8; 12], texto: &[u8], sitio: &[u8]) -> R<Vec<u8>> {
    Aes256Gcm::new(clave.into()).encrypt(Nonce::from_slice(iv), Payload { msg: texto, aad: sitio }).map_err(|_| Falla::de("No se pudo cifrar"))
}
/// `sitio` ata cada dato a su paciente y su columna: moverlo a otra ficha hace que no abra.
pub fn cifrar(clave: &Clave, texto: &str, sitio: &str) -> R<String> {
    let iv = azar::<12>()?;
    let mut b = iv.to_vec();
    b.extend(sellar(clave, &iv, texto.as_bytes(), sitio.as_bytes())?);
    Ok(format!("{MARCA}{}", B64.encode(b)))
}
pub fn descifrar(clave: &Clave, valor: &str, sitio: &str) -> R<String> {
    let b = B64.decode(valor.strip_prefix(MARCA).ok_or_else(|| Falla::de("Dato sin cifrar"))?).map_err(|_| Falla::de("Dato dañado"))?;
    if b.len() < 28 { return Err(Falla::de("Dato dañado")); }
    let claro = Aes256Gcm::new((&**clave).into()).decrypt(Nonce::from_slice(&b[..12]), Payload { msg: &b[12..], aad: sitio.as_bytes() }).map_err(|_| Falla::de("La clave no abre este dato"))?;
    String::from_utf8(claro).map_err(|_| Falla::de("Dato dañado"))
}
pub fn derivar(frase: &str, sal: &[u8], vueltas: u32) -> Clave {
    let mut k = Zeroizing::new([0u8; 32]);
    pbkdf2::pbkdf2_hmac::<sha2::Sha256>(frase.as_bytes(), sal, vueltas, &mut *k);
    k
}
/// Como `length` de JavaScript, para que las dos versiones acepten las mismas contraseñas.
pub fn larga(frase: &str) -> bool { frase.encode_utf16().count() >= 12 }
fn nfc(frase: &str) -> Zeroizing<String> { Zeroizing::new(frase.nfc().collect()) }

pub fn envolver(clave: &Clave, frase: &str) -> R<String> {
    if !larga(frase) { return Err(Falla::de("Contraseña corta")); }
    let sal = azar::<16>()?;
    let llave = derivar(&nfc(frase), &sal, VUELTAS);
    let dentro = Zeroizing::new(B64.encode(**clave));
    Ok(json!({"v": 1, "vueltas": VUELTAS, "sal": B64.encode(sal), "clave": cifrar(&llave, &dentro, ENVOLTURA)?}).to_string())
}
/// Devuelve la clave, o None si la contraseña no es esa.
pub fn desenvolver(boveda: &str, frase: &str) -> R<Option<Clave>> {
    let b: Value = serde_json::from_str(boveda)?;
    let vueltas = b["vueltas"].as_u64().unwrap_or(0);
    let (Some(sal), Some(dentro)) = (b["sal"].as_str().and_then(|s| B64.decode(s).ok()), b["clave"].as_str()) else { return Err(Falla::de("Bóveda desconocida")) };
    if b["v"] != 1 || !(100_000..=5_000_000).contains(&vueltas) { return Err(Falla::de("Bóveda desconocida")); }
    let llave = derivar(&nfc(frase), &sal, vueltas as u32);
    Ok(descifrar(&llave, dentro, ENVOLTURA).ok().and_then(|t| de_base64(&t)))
}
pub fn de_base64(t: &str) -> Option<Clave> { B64.decode(t).ok().and_then(|b| <[u8; 32]>::try_from(b).ok()).map(Zeroizing::new) }

#[cfg(test)]
mod pruebas {
    use super::*;
    #[test]
    fn ida_y_vuelta_y_sitio() {
        let k = nueva_clave().unwrap();
        let c = cifrar(&k, "Ñandú 🏥", "p1.nombre").unwrap();
        assert_eq!(descifrar(&k, &c, "p1.nombre").unwrap(), "Ñandú 🏥");
        assert!(descifrar(&k, &c, "p2.nombre").is_err());
        assert!(descifrar(&nueva_clave().unwrap(), &c, "p1.nombre").is_err());
        assert_ne!(c, cifrar(&k, "Ñandú 🏥", "p1.nombre").unwrap());
    }
    #[test]
    fn contrasena() {
        let k = nueva_clave().unwrap();
        let b = envolver(&k, "contraseña larga é").unwrap();
        assert_eq!(*desenvolver(&b, "contraseña larga e\u{301}").unwrap().unwrap(), *k, "da igual cómo escriba el teclado los acentos");
        assert!(desenvolver(&b, "otra contraseña larga").unwrap().is_none());
        assert!(envolver(&k, "corta").is_err());
    }
}
