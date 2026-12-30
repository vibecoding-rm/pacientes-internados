# Pacientes de Yaydeling

Pizarra de pacientes internados. Funciona sin internet en Windows 10 y 11, en español y portugués.

- Cuenta los días de internación y destaca a quien lleva más tiempo.
- Ficha con nombre, edad, CPF, cama, diagnóstico, medicamentos por fecha y qué falta para salir.
- Altas, reingresos, búsqueda, y deshacer.
- Base de datos en la laptop, copia diaria y copia automática en una USB.
- Exporta a Excel y PDF, e imprime.

El día de ingreso cuenta como día 0. Los datos no salen de la laptop.

## Instalar

Descarga `Instalar.Pacientes.exe` en **Releases** y ábrelo. Como no está firmado, Windows puede avisar: «Más información» y «Ejecutar de todas formas».

## Compilar

Necesita Node.js 24. En PowerShell, desde la carpeta `codigo`:

```powershell
npm ci
npm test
npm run build
Copy-Item dist/index.html programa/index.html
cd programa
npm ci
npm test
npm run instalador
```

El instalador queda en `codigo/programa/salida`. `codigo/dist/index.html` es la misma pizarra en un solo archivo, para abrir en Edge o Chrome; guarda su lista aparte, en el navegador.

## Dónde está cada cosa

- `codigo/src`: las pantallas (Svelte). `logica.js` tiene las reglas y `pt.js` los textos en portugués.
- `codigo/programa`: el programa de Windows (Electron) y la base de datos (SQLite).

No subas aquí copias ni listas de pacientes reales.
