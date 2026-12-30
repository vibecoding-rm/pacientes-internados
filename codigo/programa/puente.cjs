const { contextBridge, ipcRenderer } = require('electron');
const directo = (...a) => { const r = ipcRenderer.sendSync(...a); if (r.error) throw new Error(r.error); return r.valor; };
contextBridge.exposeInMainWorld('programa', {
  leer: c => directo('leer', c), escribir: (c, v) => directo('escribir', c, v),
  borrados: () => directo('borrados'), dias: () => directo('dias'), deDia: f => directo('deDia', f), estado: () => directo('estado'),
  guardar: (nombre, contenido) => ipcRenderer.invoke('guardar', nombre, contenido), pdf: nombre => ipcRenderer.invoke('pdf', nombre),
  imprimir: () => ipcRenderer.invoke('imprimir'),
  elegirCarpeta: () => ipcRenderer.invoke('elegirCarpeta'), respaldar: () => ipcRenderer.invoke('respaldar'), abrirCarpeta: () => ipcRenderer.invoke('abrirCarpeta'),
  alCambiarEstado: fn => { ipcRenderer.on('estado', (_, x) => fn(x)); },
});
