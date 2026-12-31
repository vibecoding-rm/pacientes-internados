# Cambios

## Sin publicar

- **Dirección** del paciente, en «Paciente nuevo» y en la pestaña Datos. Sale en el resumen impreso y en el Excel, y se puede buscar. No aparece en la pizarra, la lista impresa ni el pase de guardia. Con contraseña, se cifra. Las listas anteriores se abren igual.

## 3.0.0

### Pantallas nuevas
- **Inicio**: internados, quién puede salir, ocupación, qué frena las altas, ingresos y altas por mes (gráfica o tabla) y lo que toca en las próximas 12 horas.
- **Camas**: cada sector con sus camas. Se arrastra a un paciente a otra cama, o se usa «Mover». Si está ocupada, se cambian entre sí.
- **Agenda**: calendario del mes con exámenes, consultas, altas previstas y lo que quedó sin hacer.
- **Pase de guardia**: estado (estable, vigilar o grave), nota y tomas pendientes de cada paciente. Al cerrar el pase se guarda; se conservan los últimos 60.

### Ficha
- Pestañas: Resumen, Medicación, Evolución y Datos.
- Alergias, a la vista en la pizarra, el pase y los informes.
- Tratamientos con horario o «si hace falta». Cada toma marcada también queda en «Medicamentos dados», así que las versiones anteriores la ven.
- Evolución con presión, pulso, temperatura y saturación.

### Seguridad
- Contraseña opcional para la lista (**Ajustes**). Cifra la base, el historial, las copias diarias y las nuevas copias de la USB con AES-256-GCM; la clave sale de la contraseña con PBKDF2-SHA256 (600 000 vueltas).
- Se puede bloquear al momento, y también al bloquearse Windows por inactividad. Las contraseñas equivocadas hacen esperar cada vez más.
- Quedan sin cifrar, porque el programa los necesita para ordenar: la fecha de ingreso y de alta, el orden y si puede salir. No llevan nombre.
- Una contraseña perdida no se puede recuperar.

### Informes
- PDF e impresión de internados, altas, pase de guardia y resumen de un paciente, con páginas numeradas y espacio para firmar.
- El Excel añade tratamientos, evolución y agenda si se usan.

### Errores arreglados
- Después de imprimir una lista, Ctrl+P volvía a sacar esa misma aunque se estuviera en otra.
- Al restaurar un archivo que no era una copia, el aviso hablaba de la contraseña en vez del problema real.
- La página podía leer y cambiar ajustes internos de las claves.
- «Deshacer» podía avisar de un cambio que no existía en los campos con listas.

### Rendimiento
- La página pasa de 656 a unos 396 KB. Con 500 pacientes inventados, en la computadora de desarrollo, abre en 0,24 s y cambia de pantalla en menos de 0,25 s.

### Tauri (en pruebas)
- Base de datos, historial, copias diarias, cifrado, USB, PDF, Excel y bloqueo por inactividad pasados a Rust. Pasa el mismo recorrido que Electron, y cada uno abre la base del otro.
- La primera vez trae la lista del programa anterior sin tocar la original.
- Las copias se hacen aparte: con una USB lenta la pantalla sigue respondiendo.
- Si la pantalla se queda en blanco al abrir, se vuelve a cargar sola.
- Al imprimir sale el pie del programa, con el número de página, en vez de la dirección interna.
- El instalador ocupa 2,4 MB; el de Electron, 113 MB. Electron sigue siendo el programa hasta comprobar lo que falta (ver `GUIA.md`).
- Se quitan de «Copias» los dos botones del laboratorio anterior.

### Compatibilidad
- Abre las bases de la 1.1.0 sin convertirlas, y la 1.1.0 puede volver a abrir la misma base si no tiene contraseña. Con contraseña, solo la 3.0.
- Restaurar una copia antigua conserva las camas, la agenda y los pases actuales.
