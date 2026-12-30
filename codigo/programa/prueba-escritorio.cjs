/* Recorre el programa de Electron de verdad, con perfil y pacientes inventados en una carpeta temporal.
   npm run prueba:escritorio. Con GUARDAR=<carpeta> deja allí los PDF, el Excel y las capturas para mirarlos. */
const { app, dialog } = require('electron');
const fs = require('node:fs'), path = require('node:path');
const { preparar, recorrer } = require('./recorrido.cjs');
const c = preparar();
app.setPath('userData', c.perfil);
app.commandLine.appendSwitch('disable-features', 'CalculateNativeWinOcclusion'); /* Windows pausa las ventanas tapadas por otras */
dialog.showSaveDialog = async (_, o) => ({ filePath: path.join(c.fuera, path.basename(o.defaultPath)), canceled: false });
dialog.showOpenDialog = async () => ({ filePaths: [c.usb], canceled: false });
const limite = setTimeout(() => { console.error('Tiempo agotado'); app.exit(1); }, 100000);

app.once('browser-window-created', (_, win) => {
  const wc = win.webContents, errores = [];
  wc.on('console-message', d => { if (d.level === 'error') errores.push(d.message); });
  const run = (fn, ...a) => wc.executeJavaScript(`(${fn})(...${JSON.stringify(a)})`);
  wc.once('did-finish-load', async () => {
    try { console.log('OK Electron: ' + (await recorrer(c, { run, errores, captura: async () => (await wc.capturePage()).toPNG() })).join('; ')); clearTimeout(limite); app.quit(); }
    catch (x) { console.error(x); app.exit(1); }
  });
});
/* El perfil temporal se borra al salir. */
process.on('exit', () => { try { fs.rmSync(c.perfil, { recursive: true, force: true }); } catch { /* Windows aún lo tiene abierto */ } });
require('./principal.cjs');
