<script>
  import { tick } from 'svelte';
  import { e, programa, guardarArchivo } from './almacen.svelte.js';
  import { hojasExcel, hoy, plural } from './logica.js';
  import { T } from './idioma.js';
  import { libro } from './excel.js';
  let ventana, hecho = $state(''), error = $state(''), que = $state('internados'), ocupado = $state(false);
  export function abrir(altas) { hecho = ''; error = ''; que = altas ? 'altas' : 'internados'; ventana.showModal(); }
  export const abierta = () => !!ventana?.open;
  const altas = $derived(e.datos.pacientes.filter(p => p.alta).length), dentro = $derived(e.datos.pacientes.length - altas), nada = $derived(!(que === 'altas' ? altas : dentro));
  async function sacar(fn) {
    hecho = ''; error = ''; ocupado = true;
    try { const r = await fn(); error = r.error; if (r.nombre) hecho = r.bajada ? T`«${r.nombre}» está en Descargas.` : T`Guardado en «${r.nombre}».`; }
    catch { error = T`No se pudo crear el archivo. Prueba otra vez.`; }
    ocupado = false;
  }
  const excel = () => sacar(() => guardarArchivo(`pacientes-${hoy()}.xlsx`, libro(hojasExcel(e.datos.pacientes, e.hoy)), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', T`Libro de Excel`));
  const pdf = () => sacar(async () => { e.hoja = que; await tick(); return programa.pdf(`pacientes-${que}-${hoy()}.pdf`); });
  async function imprimir() {
    if (programa) return sacar(async () => { e.hoja = que; await tick(); return programa.imprimir(); });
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
    </div>
    <div class="botones">{#if programa}<button class="principal" disabled={nada || ocupado} onclick={pdf}>{T`Guardar PDF`}</button><button disabled={nada || ocupado} onclick={imprimir}>{T`Imprimir`}</button>
      {:else}<button class="principal" disabled={nada} onclick={imprimir}>{T`Imprimir o guardar PDF`}</button>{/if}</div>
    <p class="suave">{programa ? T`Para ver cómo queda antes de imprimir, guarda el PDF.` : T`Para el PDF, elige «Guardar como PDF» donde pone la impresora.`}</p>
  </section>
  <section>
    <h3>{T`En Excel`}</h3>
    <p class="suave">{T`Un libro con tres hojas: internados, altas y medicamentos.`}</p>
    <div class="botones"><button class="principal" disabled={!e.datos.pacientes.length || ocupado} onclick={excel}>{T`Guardar Excel`}</button></div>
  </section>
  <p class="suave">{T`Estos archivos son para leer. Para llevar la lista a otra laptop usa «Copias».`}</p>
</dialog>

<style>
  dialog{border:0;border-radius:12px;padding:20px 24px 24px;width:min(520px,94vw);max-height:94vh;overflow:auto;background:var(--hoja);color:inherit}dialog::backdrop{background:#06201acc}
  header{display:flex;justify-content:space-between;align-items:center;margin-bottom:10px}h2{font-size:25px}
  h3{margin:0 0 6px;font-family:var(--cifra);font-size:18px;font-weight:600}
  section{border-top:1px solid var(--linea);padding:14px 0}
  .cual{display:flex;gap:22px;margin-bottom:12px}.cual label{cursor:pointer;padding:4px 0}.cual input{width:19px;height:19px;vertical-align:-3px;margin-right:6px;accent-color:var(--palma)}
  .botones{display:flex;gap:10px;flex-wrap:wrap}.suave{font-size:14.5px}section .suave{margin:6px 0 10px}.nota{margin-bottom:12px}.mal{background:var(--sol);color:var(--en-sol)}
  button:disabled{opacity:.5;cursor:default}
</style>
