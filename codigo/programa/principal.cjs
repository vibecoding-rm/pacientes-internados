const usb = require('./usb.cjs');
const { safeStorage, app, BrowserWindow, ipcMain, dialog, shell, session } = require('electron');
const fs = require('node:fs'), path = require('node:path');
const { abrirDatos, hoy } = require('./datos.cjs');
let ventana, datos, pendiente, estado = { carpeta: '', error: '', hora: '' };

const LISTA = 'pacientes-internados-v2';
const hora = () => new Date().toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' });
/* Escribe al lado y cambia el nombre al final: un corte a medias nunca deja un archivo roto. */
function escribirArchivo(destino, contenido) {
  const tmp = destino + '.tmp', f = fs.openSync(tmp, 'w');
  try { fs.writeFileSync(f, contenido); fs.fsyncSync(f); } finally { fs.closeSync(f); }
  fs.renameSync(tmp, destino);
}
const enPt = () => (datos?.leer('idioma') || app.getLocale()).startsWith('pt'), di = (es, pt) => enPt() ? pt : es;
function decirEstado() { if (ventana && !ventana.isDestroyed()) ventana.webContents.send('estado', estado); }
function respaldar() {
  clearTimeout(pendiente); pendiente = null;
  let interna = '';
  if (!datos.seguridad().abierta) return; /* cerrada con contraseña: no hay nada que copiar */
  try { datos.copiaDiaria(); } catch { interna = di('No se pudo hacer la copia diaria. Revisa si queda espacio en la laptop.', 'Não foi possível fazer a cópia diária. Confira se há espaço no notebook.'); }
  const protegido = datos.leer('usbProtegida');
  estado = { ...estado, cifrada: protegido !== null, admiteCifrado: process.platform === 'win32', carpeta: datos.leer('carpeta') || '', error: interna };
  const texto = datos.leerLista();
  if (estado.carpeta && texto && JSON.parse(texto).pacientes.length) {
    let contenido = JSON.stringify({ ...JSON.parse(texto), copiaHecha: new Date().toISOString() });
    if (estado.cifrada) {
      try { contenido = usb.cifrar(contenido, protegido, safeStorage); }
      catch {
        estado.error = di('No se pudo cifrar. Se detuvo la copia USB. Configura la clave de nuevo.', 'Falha ao criptografar. Backup USB interrompido. Configure a chave novamente.');
        decirEstado();
        return;
      }
    }
    try {
      if (!fs.existsSync(estado.carpeta)) throw 0;
      escribirArchivo(path.join(estado.carpeta, `pacientes-${hoy()}${estado.cifrada ? '-aes' : ''}.json`), contenido);
      estado.hora = hora();
    } catch { estado.error = di(`No se encuentra «${estado.carpeta}» para el respaldo. Si es la USB, conéctala. La lista sí está guardada en la laptop.`, `«${estado.carpeta}» não foi encontrada para o backup. Se for o pen drive, conecte-o. A lista está salva no notebook.`); }
  }
  decirEstado();
}
const pronto = () => { if (!pendiente) pendiente = setTimeout(respaldar, 2500); };

/* Solo la página del programa puede pedir cosas. */
const propia = x => ventana && x.sender === ventana.webContents && x.senderFrame === ventana.webContents.mainFrame;
const directo = (canal, fn) => ipcMain.on(canal, (x, ...a) => { try { if (!propia(x)) throw new Error('No permitido'); x.returnValue = { valor: fn(...a) }; } catch (e) { x.returnValue = { error: String(e.message || e) }; } });
const pedir = (canal, fn) => ipcMain.handle(canal, (x, ...a) => { if (!propia(x)) throw new Error('No permitido'); return fn(...a); });

function ajuste(c) {
  if (typeof c !== 'string' || ['usbProtegida', 'carpeta', 'boveda', 'llavero', 'llaveroTauri'].includes(c)) throw Error('No permitido');
  return c;
}
directo('leer', c => c === LISTA ? datos.leerLista() : datos.leer(ajuste(c)));
directo('escribir', (c, v) => { if (c === LISTA) { datos.escribirLista(v); pronto(); } else datos.escribir(ajuste(c), v === null ? null : String(v)); });
directo('historial', id => datos.historial(String(id)));
directo('borrados', () => datos.borrados());
directo('dias', () => datos.dias());
directo('deDia', f => datos.deDia(String(f)));
directo('seguridad', () => ({ ...datos.seguridad(), llavero: hayLlavero() }));
/* Los botones de la ventana (minimizar, ampliar y cerrar) se pintan según el tema. */
const signos = tema => tema === 'noche' ? '#e6eef5' : '#1b2b38';
directo('tema', t => { if (t !== 'dia' && t !== 'noche') return; datos.escribir('tema', t); if (process.platform === 'win32') ventana.setTitleBarOverlay({ color: '#00000000', symbolColor: signos(t) }); });
directo('bloquear', () => { if (!datos.seguridad().cifrada) return false; if (pendiente) respaldar(); datos.cerrarBoveda(); return true; });
directo('estado', () => ({ ...estado, aviso: di(datos.aviso, datos.avisoPt) }));

const hayLlavero = () => process.platform === 'win32' && safeStorage.isEncryptionAvailable();
/* La clave de los datos, guardada además con la cuenta de Windows: así no pide contraseña al abrir. */
const recordar = si => datos.escribir('llavero', si && hayLlavero() ? safeStorage.encryptString(datos.clave().toString('base64')).toString('base64') : null);
function abrirSola() {
  const s = datos.seguridad(); if (s.abierta || !s.sola || !hayLlavero()) return;
  try { datos.abrirConClave(Buffer.from(safeStorage.decryptString(Buffer.from(datos.leer('llavero'), 'base64')), 'base64')); } catch { /* otra cuenta u otro PC: se pide la contraseña */ }
}
let fallos = 0;
/* Cada contraseña equivocada hace esperar un poco más. */
const conFreno = async fn => { if (fallos > 2) await new Promise(r => setTimeout(r, Math.min(fallos * 500, 8000))); const bien = await fn(); fallos = bien ? 0 : fallos + 1; return bien; };

async function guardarComo(nombre, contenido) {
  const ext = path.extname(nombre).slice(1), tipo = { json: di('Copia de pacientes', 'Cópia de pacientes'), xlsx: di('Libro de Excel', 'Planilha do Excel'), pdf: 'Documento PDF' }[ext];
  if (!tipo) throw new Error('Tipo no permitido');
  const r = await dialog.showSaveDialog(ventana, { defaultPath: path.join(app.getPath('documents'), path.basename(nombre)), filters: [{ name: tipo, extensions: [ext] }] });
  if (r.canceled || !r.filePath) return { nombre: '', error: '' };
  try { escribirArchivo(r.filePath, typeof contenido === 'string' ? contenido : Buffer.from(contenido)); return { nombre: path.basename(r.filePath), error: '' }; }
  catch (x) { return { nombre: '', error: ['EBUSY', 'EPERM', 'EACCES'].includes(x.code) ? di('No se pudo guardar. Si ese archivo está abierto, ciérralo y prueba otra vez.', 'Não foi possível salvar. Se esse arquivo estiver aberto, feche-o e tente de novo.') : di('No se pudo guardar ahí. Prueba en otra carpeta.', 'Não foi possível salvar aí. Tente em outra pasta.') }; }
}
pedir('guardar', (nombre, contenido) => guardarComo(String(nombre), contenido));
pedir('abrir', frase => conFreno(async () => { const bien = await datos.abrirBoveda(String(frase)); if (bien) respaldar(); return bien; }));
pedir('cifrar', async (frase, sola) => {
  const mal = await datos.cifrarBase(frase); recordar(sola);
  let usbMal = false; try { if (hayLlavero()) datos.escribir('usbProtegida', await usb.preparar(frase, safeStorage)); } catch { usbMal = true; }
  estado.hora = ''; respaldar();
  return { mal, usbMal, danadas: datos.danadas().length };
});
pedir('descifrar', frase => conFreno(async () => { const mal = await datos.quitarCifrado(String(frase)); if (mal) respaldar(); return mal; }));
pedir('cambiarFrase', (vieja, nueva) => conFreno(async () => {
  const bien = await datos.cambiarFrase(String(vieja), String(nueva));
  if (bien && datos.leer('usbProtegida') !== null) { datos.escribir('usbProtegida', await usb.preparar(nueva, safeStorage)); respaldar(); }
  return bien;
}));
pedir('recordar', si => { if (!datos.clave()) throw new Error('No permitido'); recordar(!!si); return datos.seguridad(); });
pedir('pdf', async nombre => guardarComo(String(nombre), await ventana.webContents.printToPDF({ preferCSSPageSize: true, displayHeaderFooter: true, headerTemplate: '<span></span>', footerTemplate: '<div style="width:100%;font:9px Segoe UI;text-align:center;color:#555">Pacientes de Yaydeling &nbsp;|&nbsp; Página <span class="pageNumber"></span> de <span class="totalPages"></span></div>' })));
/* Apaisada desde el principio: Windows no lee la orientación de la página. */
pedir('imprimir', vertical => new Promise(r => ventana.webContents.print({ landscape: !vertical, pageSize: 'A4' }, (bien, motivo) => r({ nombre: '', error: bien || /cancel/i.test(motivo) ? '' : di('No se pudo imprimir. Prueba con «Guardar PDF» e imprime ese archivo.', 'Não foi possível imprimir. Tente «Salvar PDF» e imprima esse arquivo.') }))));
pedir('protegerUSB', async password => {
  if (process.platform !== 'win32') throw Error('Windows');
  const protegido = await usb.preparar(password, safeStorage);
  datos.escribir('usbProtegida', protegido);
  estado.hora = '';
  respaldar();
  return estado;
});
pedir('elegirCarpeta', async () => {
  const r = await dialog.showOpenDialog(ventana, { title: di('Elige la USB o una carpeta', 'Escolha o pen drive ou uma pasta'), properties: ['openDirectory', 'createDirectory'] });
  if (!r.canceled && r.filePaths[0]) { datos.escribir('carpeta', r.filePaths[0]); estado.hora = ''; respaldar(); }
  return estado;
});
pedir('respaldar', () => { respaldar(); return estado; });
pedir('abrirCarpeta', () => shell.openPath(datos.carpeta));

function crear() {
  ventana = new BrowserWindow({ width: 1366, height: 768, minWidth: 420, minHeight: 480, show: false, backgroundColor: datos.leer('tema') === 'noche' ? '#0f171f' : '#f4f6f8', title: 'Pacientes de Yaydeling', icon: path.join(__dirname, 'icono.png'), autoHideMenuBar: true,
    titleBarStyle: 'hidden', titleBarOverlay: { color: '#00000000', symbolColor: signos(datos.leer('tema')), height: 40 },
    webPreferences: { preload: path.join(__dirname, 'puente.cjs'), contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false } });
  ventana.removeMenu();
  ventana.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  /* Solo puede volver a cargarse a sí misma (al cambiar de idioma). */
  ventana.webContents.on('will-navigate', (x, url) => { if (url !== ventana.webContents.getURL()) x.preventDefault(); });
  ventana.once('ready-to-show', () => { if (!process.argv.includes('--prueba')) ventana.maximize(); ventana.show(); });
  ventana.on('closed', () => { ventana = null; });
  ventana.loadFile(path.join(__dirname, 'index.html'));
}

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => { if (ventana) { if (ventana.isMinimized()) ventana.restore(); ventana.focus(); } });
  app.whenReady().then(() => {
    /* Sin internet a propósito: ningún dato puede salir de la laptop. */
    session.defaultSession.webRequest.onBeforeRequest((d, seguir) => seguir({ cancel: !/^(file|data|blob|devtools|chrome):/.test(d.url) }));
    session.defaultSession.setPermissionRequestHandler((_, __, responder) => responder(false));
    try { datos = abrirDatos(path.join(app.getPath('userData'), 'datos')); }
    catch (x) { dialog.showErrorBox(di('No se pudo abrir la lista', 'Não foi possível abrir a lista'), di('Los datos no se han tocado. Reinicia la laptop y prueba otra vez.', 'Os dados não foram alterados. Reinicie o notebook e tente de novo.') + '\n\n' + x.message); app.exit(1); return; }
    abrirSola(); respaldar(); crear();
    let bloqueado=false;
    setInterval(() => {
      const minutos=Number(datos.leer('bloqueo'));
      if(process.platform!=='win32' || ![5,10,15].includes(minutos)) return;
      const inactivo=require('electron').powerMonitor.getSystemIdleTime()>=minutos*60;
      if(inactivo && !bloqueado) {
        ventana?.webContents.send('inactiva'); /* si la base está cifrada, además se cierra */
        require('node:child_process').execFile(path.join(process.env.SystemRoot,'System32','rundll32.exe'),
          ['user32.dll,LockWorkStation'], err=>{ if(err) bloqueado=false; });
      }
      bloqueado=inactivo;
    },10000);
    setInterval(() => { if (estado.error) respaldar(); }, 30000); /* al volver a conectar la USB, sigue solo */
  });
  app.on('window-all-closed', () => app.quit());
  app.on('will-quit', () => { if (datos) { if (pendiente) respaldar(); datos.cerrar(); datos = null; } });
}
