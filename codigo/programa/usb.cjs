const {randomBytes, pbkdf2, createCipheriv} = require('node:crypto');
const derivar = require('node:util').promisify(pbkdf2);

// Solo Windows. Se conserva la clave derivada protegida por la cuenta del sistema.
async function preparar(password, sistema) {
  if (typeof password !== 'string' || password.length < 12 || !sistema.isEncryptionAvailable()) throw Error('USB');
  const salt = randomBytes(16);
  const key = await derivar(password,salt,600000,32,'sha256');
  try {
    const paquete = Buffer.concat([salt,key]).toString('base64');
    const protegido = sistema.encryptString(paquete);
    if (sistema.decryptString(protegido) !== paquete) throw Error('USB');
    return protegido.toString('base64');
  } finally { key.fill(0); }
}

// Mismo formato que proteccion.js. Una clave inaccesible detiene la escritura.
function cifrar(texto, protegido, sistema) {
  if (!protegido || !sistema.isEncryptionAvailable()) throw Error('USB');
  const paquete = Buffer.from(sistema.decryptString(Buffer.from(protegido,'base64')), 'base64');
  try {
    if (paquete.length !== 48) throw Error('USB');
    const iv = randomBytes(12), salt = paquete.subarray(0,16);
    const aes = createCipheriv('aes-256-gcm',paquete.subarray(16),iv);
    const datos = Buffer.concat([aes.update(texto,'utf8'),aes.final(),aes.getAuthTag()]);
    return JSON.stringify({protegida:1, salt:[...salt], iv:[...iv], datos:datos.toString('base64')});
  } finally { paquete.fill(0); }
}
module.exports = {preparar,cifrar};
