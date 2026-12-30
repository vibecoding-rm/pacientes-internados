const { contextBridge, ipcRenderer } = require('electron');
const directo = (...a) => { const r = ipcRenderer.sendSync(...a); if (r.error) throw new Error(r.error); return r.valor; };
contextBridge.exposeInMainWorld('programa', {
  leer: c => directo('leer', c), escribir: (c, v) => directo('escribir', c, v),
  historial: id => directo('historial', id),
  borrados: () => directo('borrados'), dias: () => directo('dias'), deDia: f => directo('deDia', f), estado: () => directo('estado'),
  guardar: (nombre, contenido) => ipcRenderer.invoke('guardar', nombre, contenido), pdf: nombre => ipcRenderer.invoke('pdf', nombre),
  imprimir: vertical => ipcRenderer.invoke('imprimir', !!vertical),
  tema: t => directo('tema', t), seguridad: () => directo('seguridad'), bloquear: () => directo('bloquear'), abrir: f => ipcRenderer.invoke('abrir', f), cifrar: (f, sola) => ipcRenderer.invoke('cifrar', f, sola),
  descifrar: f => ipcRenderer.invoke('descifrar', f), cambiarFrase: (v, n) => ipcRenderer.invoke('cambiarFrase', v, n), recordar: si => ipcRenderer.invoke('recordar', si),
  alQuedarInactiva: fn => { ipcRenderer.on('inactiva', () => fn()); },
  protegerUSB: password => ipcRenderer.invoke('protegerUSB',password),
  elegirCarpeta: () => ipcRenderer.invoke('elegirCarpeta'), respaldar: () => ipcRenderer.invoke('respaldar'), abrirCarpeta: () => ipcRenderer.invoke('abrirCarpeta'),
  alCambiarEstado: fn => { ipcRenderer.on('estado', (_, x) => fn(x)); },
});
