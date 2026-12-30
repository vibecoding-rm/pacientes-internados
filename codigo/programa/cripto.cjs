/* Cifrado de la base: AES-256-GCM por dato, con una clave aleatoria que solo se guarda envuelta. El mismo formato que src-tauri/src/cripto.rs. */
const { randomBytes, createCipheriv, createDecipheriv, pbkdf2 } = require('node:crypto');
const derivar = require('node:util').promisify(pbkdf2);
const VUELTAS = 600000, MARCA = 'aes1:', ENVOLTURA = 'yaydeling-boveda';

/* `sitio` ata cada dato a su paciente y su columna: moverlo a otra ficha hace que no abra. */
function cifrar(clave, texto, sitio) {
  const iv = randomBytes(12), c = createCipheriv('aes-256-gcm', clave, iv).setAAD(Buffer.from(sitio));
  return MARCA + Buffer.concat([iv, c.update(texto, 'utf8'), c.final(), c.getAuthTag()]).toString('base64');
}
function descifrar(clave, valor, sitio) {
  if (typeof valor !== 'string' || !valor.startsWith(MARCA)) throw new Error('Dato sin cifrar');
  const b = Buffer.from(valor.slice(MARCA.length), 'base64');
  if (b.length < 28) throw new Error('Dato dañado');
  const d = createDecipheriv('aes-256-gcm', clave, b.subarray(0, 12), { authTagLength: 16 }).setAAD(Buffer.from(sitio)).setAuthTag(b.subarray(-16));
  return Buffer.concat([d.update(b.subarray(12, -16)), d.final()]).toString('utf8');
}
async function envolver(clave, frase) {
  if (typeof frase !== 'string' || frase.length < 12) throw new Error('Contraseña corta');
  const sal = randomBytes(16), llave = await derivar(frase.normalize('NFC'), sal, VUELTAS, 32, 'sha256');
  try { return JSON.stringify({ v: 1, vueltas: VUELTAS, sal: sal.toString('base64'), clave: cifrar(llave, clave.toString('base64'), ENVOLTURA) }); } finally { llave.fill(0); }
}
/* Devuelve la clave, o null si la contraseña no es esa. */
async function desenvolver(boveda, frase) {
  const b = JSON.parse(boveda);
  if (b.v !== 1 || !Number.isInteger(b.vueltas) || b.vueltas < 100000 || b.vueltas > 5000000) throw new Error('Bóveda desconocida');
  const llave = await derivar(String(frase).normalize('NFC'), Buffer.from(b.sal, 'base64'), b.vueltas, 32, 'sha256');
  try { return Buffer.from(descifrar(llave, b.clave, ENVOLTURA), 'base64'); } catch { return null; } finally { llave.fill(0); }
}
const nuevaClave = () => randomBytes(32);
module.exports = { cifrar, descifrar, envolver, desenvolver, nuevaClave, MARCA };
