<script>
  import { programa } from './almacen.svelte.js';
  import { T, idioma } from './idioma.js';
  import Seguridad from './Seguridad.svelte';
  let { tema = $bindable(), hablar, antes } = $props();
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
  {#if programa}
    <Seguridad {antes} />
    <section><label class="fila">{T`Bloquear Windows si nadie toca la laptop`}
      <select value={programa.leer('bloqueo') || '0'} onchange={x=>programa.escribir('bloqueo',x.currentTarget.value)}>
        <option value="0">{T`Desactivado`}</option>
        {#each [5,10,15] as min}<option value={min}>{T`A los ${min} minutos`}</option>{/each}
      </select>
    </label></section>
  {/if}
</dialog>

<style>
  dialog{width:min(520px,94vw)}
  header{display:flex;justify-content:space-between;align-items:center;margin-bottom:10px}h2{font-size:25px}
  h3{margin:0 0 8px;font-size:18px;font-weight:600}
  section{border-top:1px solid var(--linea);padding:14px 0 6px}.suave{font-size:14.5px;margin-top:8px}
  .fila{display:flex;gap:12px;align-items:center;justify-content:space-between;font-weight:600;font-size:15px}.fila select{width:auto}
  .par{display:grid;grid-template-columns:1fr 1fr;gap:10px}.par button{padding:11px;font-size:17px}
  .par [aria-pressed=true]{background:var(--palma);border-color:var(--palma);color:var(--en-palma);font-weight:600}
</style>
