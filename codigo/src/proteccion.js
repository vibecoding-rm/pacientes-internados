function base64(datos) {
  let texto='';
  for(let i=0;i<datos.length;i+=8192) texto+=String.fromCharCode(...datos.subarray(i,i+8192));
  return btoa(texto);
}
const bytes = new TextEncoder();
async function clave(password, salt) {
  const base = await crypto.subtle.importKey('raw',bytes.encode(password),'PBKDF2',false,['deriveKey']);
  return crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',iterations:600000,salt},base,
    {name:'AES-GCM',length:256},false,['encrypt','decrypt']);
}
export async function proteger(texto,password) {
  if(password.length<12) throw new Error('12+');
  const salt=crypto.getRandomValues(new Uint8Array(16)), iv=crypto.getRandomValues(new Uint8Array(12));
  const datos=await crypto.subtle.encrypt({name:'AES-GCM',iv},await clave(password,salt),bytes.encode(texto));
  return JSON.stringify({protegida:1,salt:[...salt],iv:[...iv],datos:base64(new Uint8Array(datos))});
}
export async function abrirCopia(texto,password) {
  const d=JSON.parse(texto);
  if(!d.protegida) return texto;
  if(d.protegida!==1 || d.iv.length!==12 || d.salt.length!==16) throw new Error();
  const datos=await crypto.subtle.decrypt({name:'AES-GCM',iv:new Uint8Array(d.iv)},
    await clave(password,new Uint8Array(d.salt)),Uint8Array.from(atob(d.datos), c=>c.charCodeAt(0)));
  return new TextDecoder().decode(datos);
}
