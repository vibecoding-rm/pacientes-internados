const { app, BrowserWindow, ipcMain, dialog, shell, session } = require('electron');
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
  try { datos.copiaDiaria(); } catch { interna = di('No se pudo hacer la copia diaria. Revisa si queda espacio en la laptop.', 'Não foi possível fazer a cópia diária. Confira se há espaço no notebook.'); }
  estado = { ...estado, carpeta: datos.leer('carpeta') || '', error: interna };
  const texto = datos.leerLista();
  if (estado.carpeta && texto && JSON.parse(texto).pacientes.length) {
    try {
      if (!fs.existsSync(estado.carpeta)) throw 0;
      escribirArchivo(path.join(estado.carpeta, `pacientes-${hoy()}.json`), JSON.stringify({ ...JSON.parse(texto), copiaHecha: new Date().toISOString() }));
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

directo('leer', c => c === LISTA ? datos.leerLista() : datos.leer(String(c)));
directo('escribir', (c, v) => { if (c === LISTA) { datos.escribirLista(v); pronto(); } else datos.escribir(String(c), v === null ? null : String(v)); });
directo('borrados', () => datos.borrados());
directo('dias', () => datos.dias());
directo('deDia', f => datos.deDia(String(f)));
directo('estado', () => ({ ...estado, aviso: di(datos.aviso, datos.avisoPt) }));

async function guardarComo(nombre, contenido) {
  const ext = path.extname(nombre).slice(1), tipo = { json: di('Copia de pacientes', 'Cópia de pacientes'), xlsx: di('Libro de Excel', 'Planilha do Excel'), pdf: 'Documento PDF' }[ext];
  if (!tipo) throw new Error('Tipo no permitido');
  const r = await dialog.showSaveDialog(ventana, { defaultPath: path.join(app.getPath('documents'), path.basename(nombre)), filters: [{ name: tipo, extensions: [ext] }] });
  if (r.canceled || !r.filePath) return { nombre: '', error: '' };
  try { escribirArchivo(r.filePath, typeof contenido === 'string' ? contenido : Buffer.from(contenido)); return { nombre: path.basename(r.filePath), error: '' }; }
  catch (x) { return { nombre: '', error: ['EBUSY', 'EPERM', 'EACCES'].includes(x.code) ? di('No se pudo guardar. Si ese archivo está abierto, ciérralo y prueba otra vez.', 'Não foi possível salvar. Se esse arquivo estiver aberto, feche-o e tente de novo.') : di('No se pudo guardar ahí. Prueba en otra carpeta.', 'Não foi possível salvar aí. Tente em outra pasta.') }; }
}
pedir('guardar', (nombre, contenido) => guardarComo(String(nombre), contenido));
pedir('pdf', async nombre => guardarComo(String(nombre), await ventana.webContents.printToPDF({ preferCSSPageSize: true, displayHeaderFooter: true, headerTemplate: '<span></span>', footerTemplate: '<div style="width:100%;font:9px Segoe UI;text-align:center">Página <span class="pageNumber"></span> de <span class="totalPages"></span></div>' })));
/* Apaisada desde el principio: Windows no lee la orientación de la página. */
pedir('imprimir', () => new Promise(r => ventana.webContents.print({ landscape: true, pageSize: 'A4' }, (bien, motivo) => r({ nombre: '', error: bien || /cancel/i.test(motivo) ? '' : di('No se pudo imprimir. Prueba con «Guardar PDF» e imprime ese archivo.', 'Não foi possível imprimir. Tente «Salvar PDF» e imprima esse arquivo.') }))));
pedir('elegirCarpeta', async () => {
  const r = await dialog.showOpenDialog(ventana, { title: di('Elige la USB o una carpeta', 'Escolha o pen drive ou uma pasta'), properties: ['openDirectory', 'createDirectory'] });
  if (!r.canceled && r.filePaths[0]) { datos.escribir('carpeta', r.filePaths[0]); estado.hora = ''; respaldar(); }
  return estado;
});
pedir('respaldar', () => { respaldar(); return estado; });
pedir('abrirCarpeta', () => shell.openPath(datos.carpeta));

function crear() {
  ventana = new BrowserWindow({ width: 1366, height: 768, minWidth: 420, minHeight: 480, show: false, backgroundColor: '#114d40', title: 'Pacientes de Yaydeling', icon: path.join(__dirname, 'icono.png'), autoHideMenuBar: true,
    titleBarStyle: 'hidden', titleBarOverlay: { color: '#00000000', symbolColor: '#f1faf5', height: 40 },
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
    respaldar(); crear();
    setInterval(() => { if (estado.error) respaldar(); }, 30000); /* al volver a conectar la USB, sigue solo */
  });
  app.on('window-all-closed', () => app.quit());
  app.on('will-quit', () => { if (datos) { if (pendiente) respaldar(); datos.cerrar(); datos = null; } });
}
