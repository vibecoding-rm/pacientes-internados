# Yaydeling · Guía de evaluación

## Windows x64 · edición portátil de prueba

Yaydeling-Prueba-x64.exe es la edición Electron 3.1.0 de evaluación. Ejecuta el archivo desde una carpeta local. Se descomprime temporalmente y mantiene su propio perfil de usuario, Yaydeling Prueba. No instala accesos directos ni importa automáticamente la base anterior. Los datos se conservan entre ejecuciones en el perfil de Windows. Borrar el ejecutable no borra los datos.

El archivo no tiene firma digital. Verifica el SHA-256 con `Get-FileHash .\Yaydeling-Prueba-x64.exe`. Si el sistema bloquea el programa, respeta las políticas del equipo. No desactives las protecciones. No lo uses con datos reales. Usa siempre una carpeta de respaldo exclusiva para pruebas. Una carpeta compartida con la versión anterior podría sobrescribir sus copias del mismo día.

1. Al abrir, anota un paciente ficticio o restaura el archivo Ejemplos.json mediante Copias y Elegir archivo. Comprueba los recuentos antes de restaurar. La acción reemplaza la lista del perfil de prueba.
2. En Copias introduce y repite una contraseña de prueba de 12 caracteres o más. Pulsa Usar esta contraseña para la USB **antes** de elegir una carpeta. Verifica que aparezca USB cifrada. Elige una carpeta vacía dedicada, preferentemente en una unidad de prueba.
3. Comprueba que el archivo termina en -aes.json. Reinicia, modifica un pendiente, espera unos segundos y verifica que el archivo se actualice. Prueba a abrirlo en Copias con la misma contraseña. No hace falta reemplazar la lista para ver la comparación.
4. Si la cuenta de Windows pierde acceso a la clave, se suspende la escritura cifrada. Configura otra contraseña para las próximas copias. Conserva la anterior para los archivos históricos. Cambiar la contraseña no vuelve a cifrar archivos previos. El archivo diario se sustituye con cada cambio, así que guarda una copia independiente antes de rotar la clave.

## Probar sin instalar

Descarga Demo.html y ábrelo en Edge o Chrome reciente. La franja superior identifica la demo. Incluye 16 pacientes internados y 19 altas ficticias. Las fechas se calculan al abrir. Recargar descarta los cambios clínicos. La selección de idioma se conserva durante la sesión. Usa solo datos ficticios. Las descargas y las exportaciones sí crean archivos en el equipo.

Pacientes.html es la variante web sin ejemplos. Guarda en el almacenamiento del navegador, que puede depender de la ubicación del archivo y del perfil. No se sincroniza con SQLite ni protege automáticamente los datos. No uses la variante web como base de producción.

## Recorrido recomendado

1. **Inicio**: revisa los indicadores y marca una toma. En la gráfica cambia de meses o pulsa «Ver tabla».
2. **Pizarra**: cambia entre tarjetas y lista compacta, y busca con Ctrl+K una cama o un diagnóstico. Los colores representan duración, no gravedad. El día de ingreso es día 0.
3. **Ficha**: abre a Alba M. En Medicación pon un tratamiento cada 8 horas y marca una toma: aparece también en «Medicamentos dados». En Evolución anota una nota con signos vitales. «Informe» prepara el resumen en PDF.
4. **Camas**: arrastra a un paciente a otra cama. Con el teclado, usa «Mover» y elige el destino.
5. **Agenda**: anota algo para mañana. Lo que queda sin hacer se puede pasar a hoy.
6. **Pase de guardia**: pon el estado y una nota, y cierra el pase. Luego ábrelo en «Pases anteriores».
7. **Ajustes**: prueba el modo de noche y el portugués. En el programa de Windows, pon una contraseña a la lista, bloquéala con Ctrl+Mayús+L y vuelve a abrirla. Sin contraseña, esa combinación solo tapa la pantalla.
8. En el programa se pueden consultar hasta 30 versiones previas de cada ficha (Datos). Ese historial no identifica a la persona que hizo el cambio y no es una auditoría inmutable. Las internaciones anteriores se relacionan solo por CPF válido coincidente.

## Copias y protección

En Copias introduce y confirma una contraseña de al menos 12 caracteres antes de guardar una copia manual. Usa una frase larga, única y conservada aparte. La aplicación usa Web Crypto, AES-GCM de 256 bits y PBKDF2-SHA256 con 600 000 iteraciones. Para probar la restauración, introduce la contraseña en el primer campo y selecciona el JSON. Revisa la comparación antes de reemplazar. Prueba también una contraseña incorrecta. No existe recuperación de clave. Una copia manual sin contraseña sigue siendo JSON legible.

La versión de escritorio para Windows permite activar el cifrado de copias automáticas externas. Windows protege la clave derivada mediante el almacén de Electron asociado a la cuenta del sistema. La clave se reutiliza con un IV aleatorio nuevo en cada escritura. No dejes la sesión desbloqueada. Los archivos previos sin cifrar permanecen donde estaban. Si pones contraseña a la lista en Ajustes, también se cifran la base SQLite, el historial y las copias diarias internas. Las copias automáticas del navegador, los PDF, los Excel y lo que se imprime nunca se cifran. No compartas el perfil de usuario. Para Windows se incluye el asistente opcional codigo/programa/Cifrar-Carpeta.ps1 de EFS, sin ejecutar ni validar en este entorno. Solo para carpetas dedicadas en NTFS compatible. Afecta a todo el contenido. No protege contra quien acceda con la misma sesión. Un USB FAT/exFAT no admite EFS. No asumas que copiar un archivo conserva su cifrado.

Antes de usar EFS, valida una restauración independiente, genera y respalda con seguridad el certificado EFS y su clave privada y comprueba la recuperación en el entorno de prueba. Cierra la aplicación. Prueba primero con una carpeta ficticia. El parámetro CertificadoRespaldado es una declaración del operador. El script no genera ni comprueba el certificado.

```powershell
.\Cifrar-Carpeta.ps1 -Carpeta "C:\Pruebas\datos" -CertificadoRespaldado -WhatIf
```

Sin WhatIf solicita confirmación antes de ejecutar. Comprueba los archivos con cipher /C después de guardar, cerrar y crear nuevas copias. No apliques a datos reales hasta validar los permisos, los respaldos, la política de privacidad y el procedimiento de recuperación.

## Compilar

Desde codigo con Node 24 usa npm ci, npm test y npm run build. node demo.mjs genera dist/Demo.html. Para Electron sigue el README. Después de copiar dist/index.html a programa e instalar las dependencias allí, ejecuta desde programa `npm run prueba:escritorio` para las pruebas con un perfil temporal y `npm run portatil` para generar la versión independiente. El flujo de Windows también realiza estas operaciones. Esa prueba recorre todas las pantallas, los informes, el cifrado y la restauración; con la variable GUARDAR apuntando a una carpeta deja allí los PDF y las capturas. Las pruebas de JavaScript requieren Node 24. El flujo manual de GitHub Actions windows.yml genera artefactos de prueba independientes cuando se incorpora al repositorio y se ejecuta desde Actions. No publica releases ni firma binarios.

### Versión en Tauri (en pruebas)

Hace falta Rust estable con MSVC, las herramientas C++ de Visual Studio, WebView2 y Node 24. Desde codigo, tras npm ci:

- `npx --yes @tauri-apps/cli@2 build --no-bundle` deja el programa en `src-tauri/target/release/yaydeling.exe`.
- `cargo test`, desde src-tauri, prueba la base, el cifrado y las claves de Windows. Antes hace falta `npm run build` y `node laboratorio.mjs`, desde codigo.
- `npm run prueba:tauri`, desde programa, le hace el mismo recorrido que a Electron (`recorrido.cjs`) y luego abre su base con el código de Electron.

- `npx --yes @tauri-apps/cli@2 build`, sin `--no-bundle`, crea además el instalador en `src-tauri/target/release/bundle/nsis`. La primera vez descarga NSIS del GitHub de Tauri.

El instalador se llama Yaydeling y no reemplaza a «Pacientes de Yaydeling». Guarda la lista en `%APPDATA%\app.yaydeling.pizarra\datos`. Al desinstalar la conserva, salvo que se marque la casilla de borrar los datos.

La primera vez que se abre trae la lista de «Pacientes de Yaydeling», con su historial y sus copias diarias, y avisa. Solo lee la original y compara la copia dato por dato. Si el programa anterior está abierto pide cerrarlo, y si algo falla no cambia nada. Después las dos listas van por separado: conviene usar solo una. Electron y Tauri guardan de manera distinta las claves ligadas a la cuenta de Windows, así que hay que escribir la contraseña una vez y volver a poner la clave de la USB.

Si a un Windows 10 le falta WebView2, el instalador lo descarga: solo en ese caso necesita internet.

## Comprobaciones realizadas

En Windows 11, con Node 24 y datos inventados: 42 pruebas de lógica, datos, cifrado y traducción, y el recorrido completo en Electron (`prueba:escritorio`), que incluye la protección de claves de Windows, la desconexión de la carpeta de respaldo, los PDF, el Excel y que ningún nombre queda legible en el disco después de cifrar.

Falta comprobar: Windows 10, impresión en papel, una USB física, EFS, el bloqueo de sesión por inactividad y una revisión del portugués por alguien nativo.

En ordenadores limpios de GitHub (`windows.yml`, a mano desde Actions) se compilan los dos programas, se repiten sus recorridos y, en Windows Server 2022 y 2025, `prueba-instaladores.cjs` instala la 1.1.0 o la 3.0.0, pone la versión de ahora encima, instala Tauri, que trae la lista con contraseña sin tocar la original, y desinstala los dos conservando las listas. No son Windows 10 ni 11 normales.

En Tauri, en la misma computadora: 9 pruebas en Rust y el recorrido completo, más el cierre con la X a medio escribir, la apertura con la cuenta de Windows, una base de la 1.1.0, una base dañada, 500 pacientes, las ventanas de guardar y de elegir carpeta, el traspaso desde Electron (abierto, cerrado y con contraseña) y el instalador: instalar, recorrer lo instalado y desinstalar. A mano, con el ratón: arrastrar en la pizarra y en el mapa de camas, la ventana de imprimir con varias páginas y abrir el programa dos veces. También una USB lenta simulada y la recuperación de una página en blanco: esa página apareció dos veces en las pruebas al arrancar, no se pudo repetir en más de 160 arranques y no se conoce la causa. Arrastrar, abrirlo dos veces y el bloqueo a los 5 minutos justos se repiten en cada prueba automática; ahí el tiempo es simulado y Windows no se bloquea. Con Windows de verdad se vio bloquearse la computadora tras un rato largo sin tocarla y el programa siguió bien. Falta: esperar los 5 minutos reales, una USB física, una impresora de papel y Windows 10. Hasta entonces no sustituye al programa.

## Antes de instalar

Usa un perfil Windows de prueba independiente. Compara Electron y el laboratorio con los mismos datos ficticios. Mide inicio en frío, memoria y tamaño, comprueba modo offline, dos reinicios, recuperación de copia, edición, altas, reingresos, bloqueo, exportaciones, PDF, impresión y desconexión de USB. Verifica que los archivos restaurados mantienen fechas, medicamentos, CPF, pendientes y cantidades. El instalador de Electron comparte identidad con la aplicación original. No lo ejecutes sobre una instalación en uso para probarlo. Conserva la versión anterior y un respaldo verificado de la carpeta completa con la aplicación cerrada.
