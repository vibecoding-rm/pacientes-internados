<script>
  import { proteger, abrirCopia } from './proteccion.js';
  let clave=$state(''), repetir=$state(''), ocupado=$state(false);
  import { tick } from 'svelte';
  import { e, programa, ponerEstado, elegirArchivo, reconectar, guardarCopia, restaurar, mirarRescates, recuperarBorrado } from './almacen.svelte.js';
  import { leerCopia, comparar, nombrar, haceDias, diasEntre, fechaCorta, plural } from './logica.js';
  import { T, LOC } from './idioma.js';
  let { falta, alRestaurar } = $props();
  let guardados = $state([]), dia = $state('');
  let ventana, titulo = $state(), guardada = $state(null), error = $state(''), copia = $state.raw(null), encima = $state(false);
  export function abrir() { guardada = null; error = ''; copia = null; mirarRescates(); if (programa) { guardados = programa.dias(); dia = guardados.find(d => d !== e.hoy) || guardados[0] || ''; } ventana.showModal(); }
  export const abierta = () => !!ventana?.open;

  async function protegerUSB() {
    if (clave.length<12 || clave!==repetir) {
      error=T`Repite la misma contraseña de 12 caracteres o más.`;
      return;
    }
    ocupado=true;
    try {
      const estado=await programa.protegerUSB(clave);
      ponerEstado(estado);
      error=estado.error;
      clave=repetir='';
    } catch { error=T`No se pudo completar la operación.`; }
    finally { ocupado=false; }
  }
  const sola = $derived(programa && e.archivo && !e.archivoError && e.archivoHora);
  const hay = $derived(e.datos.pacientes.length > 0 && !e.roto);
  const dias = $derived(e.datos.ultimaCopia ? diasEntre(e.datos.ultimaCopia, e.hoy) : null);
  const cuenta = l => ({ dentro: l.filter(p => !p.alta).length, altas: l.filter(p => p.alta).length });
  const ahora = $derived(cuenta(e.datos.pacientes));
  const dif = $derived(copia && comparar(e.datos.pacientes, copia.datos.pacientes));
  const igual = $derived(dif && !e.roto && !dif.salen.length && !dif.vuelven.length && !dif.cambian.length);

  const foco = () => tick().then(() => titulo?.focus());
  async function guardar() {
    if (clave!==repetir || (clave && clave.length<12)) { error=T`Repite la misma contraseña de 12 caracteres o más.`; return; }
    ocupado=true;
    try { const r = await guardarCopia(clave); error = r.error; if (r.nombre) { guardada = r; clave=repetir=''; foco(); } }
    catch { error=T`No se pudo guardar la copia.`; }
    finally { ocupado=false; }
  }
  const decir = iso => { const t = new Date(iso); return t.toLocaleDateString(LOC(), { day: 'numeric', month: 'long', year: 'numeric' }) + T` a las ` + t.toLocaleTimeString(LOC(), { hour: '2-digit', minute: '2-digit' }); };
  const poner = (datos, titulo) => { copia = { datos, titulo, n: cuenta(datos.pacientes) }; foco(); };
  async function respaldo() { error = await elegirArchivo(); }
  /* Solo una copia cifrada puede fallar por la contraseña; lo demás lo explica leerCopia. */
  async function abrir2(texto) {
    let d; try { d = JSON.parse(texto); } catch { return texto; }
    if (!d?.protegida) return texto;
    if (!clave) throw Error(T`Esta copia está cifrada. Escribe arriba su contraseña y elígela otra vez.`);
    try { return await abrirCopia(texto, clave); } catch { throw Error(T`Archivo dañado o contraseña incorrecta.`); }
  }
  async function mirar(f) {
    error = ''; guardada = null; encima = false;
    if (!f) return;
    try {
      const { datos, hecha } = leerCopia(await abrir2(await f.text()));
      poner(datos, hecha ? T`«${f.name}», copia hecha el ${decir(hecha)}.` : T`«${f.name}», archivo del ${decir(f.lastModified)}.`);
    } catch (x) { error = x.message; }
  }
  function verDia() { error = ''; try { poner(leerCopia(programa.deDia(dia)).datos, T`Lista guardada en la laptop el ${fechaCorta(dia)}.`); } catch { error = T`No se pudo abrir la copia de ese día.`; } }
  function reemplazar() {
    error = restaurar(copia.datos);
    if (!error) { ventana.close(); alRestaurar(); }
  }
</script>

<dialog onclose={()=>clave=repetir=''} bind:this={ventana} aria-labelledby="tCopias">
  <header><h2 id="tCopias" tabindex="-1" bind:this={titulo}>{copia ? T`Antes de restaurar` : T`Copias`}</h2><button onclick={() => ventana.close()}>{T`Cerrar`}</button></header>
  {#if error}<p class="aviso" role="alert">{error}</p>{/if}

  {#if copia}
    <p>{copia.titulo}</p>
    <table>
      <thead><tr><td></td><th scope="col">{T`Ahora`}</th><th scope="col">{T`En la copia`}</th></tr></thead>
      <tbody>
        <tr><th scope="row">{T`Internados`}</th><td>{e.roto ? '?' : ahora.dentro}</td><td>{copia.n.dentro}</td></tr>
        <tr><th scope="row">{T`Con alta`}</th><td>{e.roto ? '?' : ahora.altas}</td><td>{copia.n.altas}</td></tr>
      </tbody>
    </table>
    {#if e.roto}<p>{T`La lista de esta laptop no se puede leer. La copia ocupará su lugar.`}</p>
    {:else if igual}<p>{T`La copia es igual a la lista de ahora. No hace falta restaurarla.`}</p>
    {:else}
      <ul>
        {#if dif.salen.length}<li class="pierde"><b>{plural(dif.salen.length, T`paciente se quitará`, T`pacientes se quitarán`)}</b>{T`, porque no ${dif.salen.length === 1 ? T`está` : T`están`} en la copia: ${nombrar(dif.salen)}.`}</li>{/if}
        {#if dif.cambian.length}<li><b>{plural(dif.cambian.length, T`paciente volverá`, T`pacientes volverán`)}{T` a como ${dif.cambian.length === 1 ? T`estaba` : T`estaban`}`}</b>{T` en la copia: ${nombrar(dif.cambian)}.`}</li>{/if}
        {#if dif.vuelven.length}<li><b>{plural(dif.vuelven.length, T`paciente se añadirá`, T`pacientes se añadirán`)}</b>{T` desde la copia: ${nombrar(dif.vuelven)}.`}</li>{/if}
      </ul>
    {/if}
    <div class="botones"><button class={dif.salen.length && !e.roto ? 'principal' : ''} onclick={() => { copia = null; foco(); }}>{T`No restaurar`}</button>{#if !igual}<button class={dif.salen.length && !e.roto ? 'riesgo' : 'principal'} onclick={reemplazar}>{dif.salen.length && !e.roto ? T`Restaurar y quitar ${dif.salen.length}` : T`Restaurar esta copia`}</button>{/if}</div>
  {:else}
    <section class="estado" class:falta={falta && !guardada}>
      {#if e.roto}<p class="grande">{T`No se pudo leer la lista`}</p><p>{T`Restaura aquí abajo tu última copia.`}</p>
      {:else if !hay}<p class="grande">{T`La lista está vacía`}</p><p>{T`Si vienes de otra laptop, restaura aquí abajo tu copia.`}</p>
      {:else if guardada}
        <p class="grande">{T`Copia guardada`}</p>
        {#if guardada.bajada}<p>{T`Comprueba que el archivo está en Descargas. Para tenerla a salvo:`}</p>
        <ol><li>{T`Conecta la USB y abre Descargas.`}</li><li>{T`Arrastra a la USB el archivo `}<b>{guardada.nombre}</b>.</li></ol>
        {:else}<p>{T`Está en`} «<b>{guardada.nombre}</b>», {T`donde la elegiste.`}</p>{/if}
      {:else}
        <div class="renglon"><div><p class="grande">{sola ? T`Respaldo al día` : dias === null ? T`Todavía no hay copia` : haceDias(dias)}</p><p>{sola ? T`Copiado a las ${e.archivoHora}. Se actualiza solo con cada cambio.` : dias === null ? T`${plural(e.datos.pacientes.length, T`paciente está`, T`pacientes están`)} solo en ${programa ? T`esta laptop` : T`este navegador`}.` : T`Última copia: ${fechaCorta(e.datos.ultimaCopia)}.`}</p></div>
          <button class="principal" disabled={ocupado} onclick={guardar}>{T`Guardar copia`}</button></div>
      {/if}
    </section>
    <p class="suave">{programa ? T`La lista está en la base de datos de esta laptop. Una copia en la USB la salva si la laptop falla o se pierde.` : T`La lista vive en este navegador. Una copia en la USB la salva si se borra el historial o falla la laptop.`}</p>

    {#if !guardada}<section class="otra claves"><h3>{T`Contraseña de las copias`}</h3>
    <label>{T`Contraseña para abrir o cifrar la copia manual`}<input autocomplete="off" type="password" bind:value={clave}/></label>
    {#if clave}<label>{T`Repetir solo al guardar`}<input autocomplete="new-password" type="password" bind:value={repetir}/></label>{/if}
    <p class="suave">{T`Sin contraseña la copia manual no se cifra. No se pueden recuperar contraseñas perdidas.`}</p>
    {#if e.admiteCifrado}
      <h4>{e.cifrada ? T`USB cifrada` : T`USB sin cifrar`}</h4>
      <p class="suave">{T`Activa el cifrado antes de elegir la carpeta. Se aplica a futuros respaldos automáticos externos. Las copias anteriores y la base local no cambian.`}</p>
      <button type="button" disabled={ocupado || !clave} onclick={protegerUSB}>{e.cifrada ? T`Cambiar clave USB` : T`Usar esta contraseña para la USB`}</button>
    {/if}
    </section>{/if}

    {#if e.puedeArchivo && hay}
      <section class="renglon otra">
        <div><h3>{T`Respaldo automático`}</h3>
          {#if !e.archivo}<p class="suave">{programa ? T`Elige la USB una vez: cada día se guardará en ella una copia, sola y al día.` : T`Elige un archivo una vez y se actualizará solo con cada cambio.`}</p>
          {:else if e.archivoError}<p class="error">{T`Está parado: «${e.archivo}» no se actualiza.`}</p>
          {:else}<p class="suave">{e.archivoHora ? (programa ? T`En «${e.archivo}».` : T`Al día en «${e.archivo}», a las ${e.archivoHora}.`) : T`Se guarda en «${e.archivo}».`}</p>{/if}</div>
        <div class="acciones">{#if e.archivo && e.archivoError}<button class="principal" onclick={reconectar}>{T`Volver a conectar`}</button>{/if}<button disabled={ocupado} onclick={respaldo}>{e.archivo ? (programa ? T`Cambiar carpeta` : T`Cambiar archivo`) : programa ? T`Elegir USB` : T`Activar`}</button></div>
      </section>
    {/if}

    <section class="otra">
      <h3>{T`Restaurar una copia`}</h3>
      <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
      <label class="soltar" class:encima ondragover={x => { x.preventDefault(); encima = true; }} ondragleave={() => { encima = false; }} ondrop={x => { x.preventDefault(); mirar(x.dataTransfer.files[0]); }}>
        <b>{T`Elegir archivo`}</b>{T` o arrástralo aquí. Antes de cambiar nada verás qué contiene.`}
        <input class="oculto" type="file" accept=".json" onchange={x => { const f = x.currentTarget.files[0]; mirar(f); x.currentTarget.value = ''; }}></label>
    </section>
    {#if (e.antes && e.antes.datos.pacientes.length) || e.borrados.length || guardados.length}
      <section class="otra">
        <h3>{T`Recuperar`}</h3>
        {#if guardados.length}<div class="renglon rescate"><label>{T`Cómo estaba la lista el `}<select bind:value={dia}>{#each guardados as d (d)}<option value={d}>{fechaCorta(d)}</option>{/each}</select></label><button onclick={verDia}>{T`Ver ese día`}</button></div>{/if}
        {#if e.antes && e.antes.datos.pacientes.length}<div class="renglon rescate"><p>{T`Lista anterior a la restauración del ${decir(e.antes.cuando)}`}</p><button onclick={() => poner(e.antes.datos, T`Lista que había antes de restaurar, el ${decir(e.antes.cuando)}.`)}>{T`Ver`}</button></div>{/if}
        {#each e.borrados as b (b.paciente.id)}<div class="renglon rescate"><p>{T`${b.paciente.nombre}, borrado de la lista el ${decir(b.cuando)}`}</p><button onclick={() => { if (recuperarBorrado(b)) ventana.close(); }}>{T`Recuperar`}</button></div>{/each}
        {#if programa}<p class="suave pie">{T`El programa guarda una copia de cada día y todos los pacientes borrados. `}<button class="enlace" onclick={() => programa.abrirCarpeta()}>{T`Abrir la carpeta de datos`}</button></p>{/if}
      </section>
    {/if}
  {/if}
</dialog>

<style>
  dialog{width:min(600px,94vw)}
  header{display:flex;justify-content:space-between;align-items:center;margin-bottom:14px}h2{font-size:25px;outline:none;box-shadow:none}
  h3{margin:0 0 2px;font-size:18px;font-weight:600}
  .estado{background:var(--salen);border-radius:10px;padding:16px 18px;margin-bottom:10px}.estado.falta{background:var(--sol);color:var(--en-sol)}
  .falta .principal{background:var(--en-sol);border-color:var(--en-sol);color:var(--sol)}
  .grande{font-size:28px;font-weight:600;line-height:1.15;margin-bottom:3px}
  .renglon{display:flex;gap:18px;align-items:center;justify-content:space-between}.renglon button{flex:none}
  .claves{display:grid;gap:8px;justify-items:start}.claves h3,.claves p{margin:0}.claves label{width:100%;font-weight:600;font-size:14.5px}.claves label input{margin-top:3px}h4{margin:8px 0 0;font-size:15px}
  .acciones{display:flex;gap:8px;flex:none}
  .otra{border-top:1px solid var(--linea);margin-top:16px;padding-top:14px}
  ol{margin:8px 0 0;padding-left:22px}ol b{overflow-wrap:anywhere}
  .soltar{display:block;position:relative;margin-top:8px;border:2px dashed var(--borde);border-radius:10px;padding:18px;text-align:center;cursor:pointer}.soltar b{text-decoration:underline}
  .soltar:hover,.encima{background:var(--salen)}.encima{border-color:var(--sol)}.soltar:focus-within{outline:3px solid var(--sol);outline-offset:2px}
  .aviso{background:var(--larga);color:var(--en-larga);border-radius:8px;padding:9px 13px;margin-bottom:12px;font-weight:600}
  table{border-collapse:collapse;margin:14px 0;width:100%}table th{font-weight:400;text-align:left;padding:7px 0}thead th,tbody td{text-align:right!important;width:120px}
  tbody tr{border-top:1px solid var(--linea)}tbody td{font-size:25px;font-weight:600}
  ul{list-style:none;margin:0;padding:0;display:grid;gap:8px}li{overflow-wrap:anywhere}ul li{background:var(--salen);border-radius:8px;padding:9px 13px}ul .pierde{background:var(--larga);color:var(--en-larga)}
  .rescate{margin-top:8px}.rescate p{overflow-wrap:anywhere;min-width:0}
  select{font:inherit;color:inherit;background:var(--hoja);border:1px solid var(--borde);border-radius:6px;padding:6px 8px;margin-left:4px}.pie{font-size:14.5px;margin-top:12px}.enlace{border:0;background:none;padding:0;text-decoration:underline}
  .riesgo{border-color:var(--hibisco);color:var(--hibisco);font-weight:600}
  .botones{display:flex;gap:10px;justify-content:flex-end;margin-top:20px}
  @media(max-width:560px){.renglon{flex-direction:column;align-items:stretch}.acciones{flex-direction:column}thead th,tbody td{width:84px}}
</style>
