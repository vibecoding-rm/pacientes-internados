<script>
  import { T, idioma } from './idioma.js';
  let { tema = $bindable(), hablar } = $props();
  let ventana;
  export function abrir() { ventana.showModal(); }
  export const abierta = () => !!ventana?.open;
</script>

<dialog bind:this={ventana} aria-labelledby="tAjustes">
  <header><h2 id="tAjustes">{T`Ajustes`}</h2><button onclick={() => ventana.close()}>{T`Cerrar`}</button></header>
  <section role="group" aria-labelledby="tIdioma"><h3 id="tIdioma">{T`Idioma`}</h3>
    <div class="par">{#each [['es', 'Español', 'es'], ['pt', 'Português', 'pt-BR']] as [i, nombre, lang]}<button {lang} aria-pressed={idioma === i} onclick={() => { if (idioma !== i && !hablar(i)) ventana.close(); }}>{nombre}</button>{/each}</div>
    <p class="suave">{T`Lo que ya está escrito se queda como está.`}</p></section>
  <section role="group" aria-labelledby="tAspecto"><h3 id="tAspecto">{T`Aspecto`}</h3>
    <div class="par"><button aria-pressed={tema !== 'noche'} onclick={() => { tema = 'dia'; }}>{T`Día`}</button><button aria-pressed={tema === 'noche'} onclick={() => { tema = 'noche'; }}>{T`Noche`}</button></div></section>
</dialog>

<style>
  dialog{border:0;border-radius:12px;padding:20px 24px 24px;width:min(440px,94vw);max-height:94vh;overflow:auto;background:var(--hoja);color:inherit}dialog::backdrop{background:#06201acc}
  header{display:flex;justify-content:space-between;align-items:center;margin-bottom:10px}h2{font-size:25px}
  h3{margin:0 0 8px;font-family:var(--cifra);font-size:18px;font-weight:600}
  section{border-top:1px solid var(--linea);padding:14px 0 6px}.suave{font-size:14.5px;margin-top:8px}
  .par{display:grid;grid-template-columns:1fr 1fr;gap:10px}.par button{padding:11px;font-size:17px}
  .par [aria-pressed=true]{background:var(--palma);border-color:var(--palma);color:var(--en-palma);font-weight:600}
</style>
