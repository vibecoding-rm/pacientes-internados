# Pacientes de Yaydeling
Consulta [la guía de evaluación](GUIA.md) para la demo, las funciones nuevas y los límites de seguridad.

Pizarra de pacientes internados. Funciona sin internet en Windows 10 y 11, en español y portugués.

- Pizarra que cuenta los días de internación y destaca a quien lleva más tiempo.
- Inicio con indicadores, mapa de camas, agenda y pase de guardia.
- Ficha con alergias, diagnóstico, tratamientos con horario, evolución y qué falta para salir.
- Altas, reingresos, búsqueda y deshacer.
- Base de datos en la laptop, con contraseña y cifrado opcionales, copia diaria y copia automática en una USB.
- Informes en PDF o papel, y Excel.

Lo nuevo de cada versión está en [CAMBIOS.md](CAMBIOS.md).

El día de ingreso cuenta como día 0. Los datos no salen de la laptop. El programa ayuda a organizarse: no revisa dosis, interacciones ni valores.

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
npm run prueba:escritorio
npm run instalador
```

El instalador queda en `codigo/programa/salida`. `codigo/dist/index.html` es la misma pizarra en un solo archivo, para abrir en Edge o Chrome; guarda su lista aparte, en el navegador.

## Dónde está cada cosa

- `codigo/src`: las pantallas (Svelte). `logica.js` y `clinica.ts` tienen las reglas y `pt.js` los textos en portugués.
- `codigo/programa`: el programa de Windows (Electron), la base de datos (SQLite) y el cifrado (`cripto.cjs`).
- `codigo/src-tauri`: el mismo programa hecho en Rust con Tauri 2, con la misma página y la misma base. Está en pruebas y todavía no sustituye al de Electron.

No subas aquí copias ni listas de pacientes reales.
