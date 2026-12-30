<script>
  import { tick } from 'svelte';
  import { e, programa, guardarArchivo } from './almacen.svelte.js';
  import { hojasExcel, hoy, plural, normal, fechaCorta } from './logica.js';
  import { T } from './idioma.js';
  import { libro } from './excel.js';
  let suelto = $state('');
  let ventana, hecho = $state(''), error = $state(''), que = $state('internados'), ocupado = $state(false);
  export function abrir(x = 'internados') { hecho = ''; error = ''; suelto = x; que = x; ventana.showModal(); }
  export const abierta = () => !!ventana?.open;
  const altas = $derived(e.datos.pacientes.filter(p => p.alta).length), dentro = $derived(e.datos.pacientes.length - altas), ficha = $derived(suelto.startsWith('paciente:') && e.datos.pacientes.find(p => p.id === suelto.slice(9))), vieja = $derived(suelto.startsWith('guardia:') && e.datos.guardias?.find(g => g.id === suelto.slice(8)));
  const nada = $derived(que === 'altas' ? !altas : que.includes(':') ? !(ficha || vieja) : !dentro), vertical = $derived(que !== 'altas' && que !== 'internados');
  const nombre = $derived(ficha && que === suelto ? 'resumen-' + normal(ficha.nombre).replace(/[^a-z0-9]+/g, '-').slice(0, 40) : que.startsWith('guardia') ? 'pase-de-guardia' : 'pacientes-' + que);
  async function sacar(fn) {
    hecho = ''; error = ''; ocupado = true;
    try { const r = await fn(); error = r.error; if (r.nombre) hecho = r.bajada ? T`«${r.nombre}» está en Descargas.` : T`Guardado en «${r.nombre}».`; }
    catch { error = T`No se pudo crear el archivo. Prueba otra vez.`; }
    ocupado = false; e.hoja = '';
  }
  const excel = () => sacar(() => guardarArchivo(`pacientes-${hoy()}.xlsx`, libro(hojasExcel(e.datos.pacientes, e.hoy, e.datos)), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', T`Libro de Excel`));
  const pdf = () => sacar(async () => { e.hoja = que; await tick(); return programa.pdf(`${nombre}-${hoy()}.pdf`); });
  async function imprimir() {
    if (programa) return sacar(async () => { e.hoja = que; await tick(); return programa.imprimir(vertical); });
    e.hoja = que; hecho = ''; error = ''; await tick(); window.print(); }
</script>

<dialog bind:this={ventana} aria-labelledby="tExportar">
  <header><h2 id="tExportar">{T`Imprimir o exportar`}</h2><button onclick={() => ventana.close()}>{T`Cerrar`}</button></header>
  {#if error}<p class="nota mal" role="alert">{error}</p>{:else if hecho}<p class="nota" role="status">{hecho}</p>{/if}
  <section>
    <h3>{T`En papel o PDF`}</h3>
    <div class="cual" role="radiogroup" aria-label={T`Qué lista`}>
      <label><input type="radio" name="que" value="internados" bind:group={que}> {plural(dentro, T`internado`, T`internados`)}</label>
      <label><input type="radio" name="que" value="altas" bind:group={que}> {plural(altas, T`alta`, T`altas`)}</label>
      <label><input type="radio" name="que" value="guardia" bind:group={que}> {T`Pase de guardia`}</label>
      {#if ficha}<label><input type="radio" name="que" value={suelto} bind:group={que}> {T`Resumen de ${ficha.nombre}`}</label>{/if}
      {#if vieja}<label><input type="radio" name="que" value={suelto} bind:group={que}> {T`Pase del ${fechaCorta(vieja.cuando.slice(0, 10))} ${vieja.cuando.slice(11)}`}</label>{/if}
    </div>
    <div class="botones">{#if programa}<button class="principal" disabled={nada || ocupado} onclick={pdf}>{T`Guardar PDF`}</button><button disabled={nada || ocupado} onclick={imprimir}>{T`Imprimir`}</button>
      {:else}<button class="principal" disabled={nada} onclick={imprimir}>{T`Imprimir o guardar PDF`}</button>{/if}</div>
    <p class="suave">{programa ? T`Para ver cómo queda antes de imprimir, guarda el PDF.` : T`Para el PDF, elige «Guardar como PDF» donde pone la impresora.`}</p>
  </section>
  <section>
    <h3>{T`En Excel`}</h3>
    <p class="suave">{T`Un libro con internados, altas y medicamentos, y si los usas también tratamientos, evolución y agenda.`}</p>
    <div class="botones"><button class="principal" disabled={!e.datos.pacientes.length || ocupado} onclick={excel}>{T`Guardar Excel`}</button></div>
  </section>
  <p class="suave">{T`Estos archivos son para leer. Para llevar la lista a otra laptop usa «Copias».`}</p>
</dialog>

<style>
  dialog{width:min(520px,94vw)}
  header{display:flex;justify-content:space-between;align-items:center;margin-bottom:10px}h2{font-size:25px}
  h3{margin:0 0 6px;font-size:18px;font-weight:600}
  section{border-top:1px solid var(--linea);padding:14px 0}
  .cual{display:flex;flex-wrap:wrap;gap:4px 22px;margin-bottom:12px}.cual label{cursor:pointer;padding:4px 0}.cual input{width:19px;height:19px;vertical-align:-3px;margin-right:6px;accent-color:var(--palma)}
  .botones{display:flex;gap:10px;flex-wrap:wrap}.suave{font-size:14.5px}section .suave{margin:6px 0 10px}.nota{margin-bottom:12px}.mal{background:var(--sol);color:var(--en-sol)}
  button:disabled{opacity:.5;cursor:default}
</style>
