<script>
  /* Base cifrada y cerrada: hasta que no se abre, la página no tiene ningún dato. */
  import { programa } from './almacen.svelte.js';
  import { T, idioma, elegirIdioma } from './idioma.js';
  let clave = $state(''), falla = $state(''), ocupado = $state(false), caja;
  $effect(() => { caja.focus(); });
  async function abrir(x) {
    x.preventDefault(); if (ocupado || !clave) return;
    ocupado = true; falla = '';
    try { if (await programa.abrir(clave)) { location.reload(); return; } falla = T`Esa no es la contraseña.`; }
    catch { falla = T`No se pudo abrir la base de datos. Cierra el programa y ábrelo otra vez.`; }
    ocupado = false; clave = ''; setTimeout(() => caja?.focus());
  }
</script>

<main>
  <form onsubmit={abrir} class:mal={!!falla}>
    <span class="logo" aria-hidden="true"><i></i><i></i><i></i></span>
    <h1>{T`Tu lista está cerrada`}</h1>
    <label>{T`Contraseña`}<input type="password" autocomplete="off" bind:value={clave} bind:this={caja} aria-invalid={!!falla} aria-describedby="fallaClave"></label>
    <p id="fallaClave" role="alert">{falla}</p>
    <button class="sol" disabled={ocupado || !clave}>{ocupado ? T`Abriendo…` : T`Abrir`}</button>
    <button type="button" class="otro" lang={idioma === 'pt' ? 'es' : 'pt-BR'} onclick={() => elegirIdioma(idioma === 'pt' ? 'es' : 'pt')}>{idioma === 'pt' ? 'Usar en español' : 'Usar em português'}</button>
  </form>
</main>

<style>
  main{-webkit-app-region:drag;height:100vh;display:grid;place-content:center;background:var(--banda);color:var(--banda-texto)}
  form{-webkit-app-region:no-drag;width:min(340px,90vw);display:grid;gap:12px;justify-items:stretch}
  h1{font-size:28px;margin-bottom:6px}label{font-weight:600}label input{margin-top:5px;padding:11px 13px;font-size:17px}
  p{min-height:22px;color:var(--sol);font-weight:600}.sol{padding:12px;font-size:17px}
  .otro{background:none;border:0;color:var(--banda-suave);text-decoration:underline}
  .logo{display:flex;align-items:flex-end;gap:5px;width:46px;height:46px}.logo i{flex:1;border-radius:4px;background:#4fae9f;height:45%}.logo i:nth-child(2){height:70%;background:var(--sol)}.logo i:nth-child(3){height:100%;background:#e0466f}
  @media(prefers-reduced-motion:no-preference){.mal{animation:no .3s}@keyframes no{25%{transform:translateX(-7px)}75%{transform:translateX(7px)}}}
</style>
