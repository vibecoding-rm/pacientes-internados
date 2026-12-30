<script>
  /* El menú de la izquierda y la cortina de privacidad. */
  import House from '@lucide/svelte/icons/house';
  import LayoutGrid from '@lucide/svelte/icons/layout-grid';
  import BedDouble from '@lucide/svelte/icons/bed-double';
  import CalendarDays from '@lucide/svelte/icons/calendar-days';
  import ArrowLeftRight from '@lucide/svelte/icons/arrow-left-right';
  import LogOut from '@lucide/svelte/icons/log-out';
  import FileDown from '@lucide/svelte/icons/file-down';
  import Database from '@lucide/svelte/icons/database';
  import Settings from '@lucide/svelte/icons/settings';
  import EyeOff from '@lucide/svelte/icons/eye-off';
  import Lock from '@lucide/svelte/icons/lock';
  import PanelLeft from '@lucide/svelte/icons/panel-left';
  import { T } from './idioma.js';
  import { e, bloquear } from './almacen.svelte.js';
  let { botonAltas = $bindable(), vista, ir, ajustes, copias, exportar, faltaCopia, cuentas, antes } = $props();
  let cortina, amplia = $state(innerWidth >= 1240);
  try { const x = localStorage.getItem('pacientes-menu'); if (x) amplia = x === 'amplio'; } catch { /* sin preferencia */ }
  const abrirMenu = () => { amplia = !amplia; try { localStorage.setItem('pacientes-menu', amplia ? 'amplio' : 'corto'); } catch { /* solo esta vez */ } };
  /* Con la base cifrada se cierra de verdad; si no, solo se tapa la pantalla. */
  function ocultar() { if (cortina.open) return; if (e.seguridad.cifrada) { if (antes()) bloquear(); } else cortina.showModal(); }
  function atajo(x) {
    if (x.ctrlKey && x.shiftKey && x.key.toLowerCase() === 'l') { x.preventDefault(); ocultar(); }
    else if (x.altKey && !x.ctrlKey && /^[1-6]$/.test(x.key) && !document.querySelector('dialog[open]')) { x.preventDefault(); ir(vistas[x.key - 1][0]); }
  }
  const vistas = [['inicio', House, T`Inicio`], ['pizarra', LayoutGrid, T`Pizarra`], ['camas', BedDouble, T`Camas`], ['agenda', CalendarDays, T`Agenda`], ['guardia', ArrowLeftRight, T`Pase de guardia`], ['altas', LogOut, T`Altas`]];
</script>

<svelte:window onkeydown={atajo} />
<nav class="riel" class:amplia aria-label={T`Menú`}>
  <button class="marca" aria-expanded={amplia} title={T`Menú`} onclick={abrirMenu}><span class="logo" aria-hidden="true"><i></i><i></i><i></i></span><span class="letra">Yaydeling</span><PanelLeft /></button>
  {#each vistas as [id, Icono, nombre], i (id)}
    {#if id === 'altas'}<button data-ir={id} bind:this={botonAltas} class:activo={vista === id} aria-current={vista === id ? 'page' : undefined} title={`${nombre}   Alt ${i + 1}`} onclick={() => ir(id)}><Icono /><span class="letra">{nombre}</span></button>
    {:else}<button data-ir={id} class:activo={vista === id} aria-current={vista === id ? 'page' : undefined} title={`${nombre}   Alt ${i + 1}`} onclick={() => ir(id)}><Icono /><span class="letra">{nombre}</span>{#if cuentas[id]}<b class="cuenta">{cuentas[id]}</b>{/if}</button>{/if}
  {/each}
  <hr>
  <button data-ir="exportar" title={T`Exportar`} onclick={() => exportar.abrir(vista === 'altas' ? 'altas' : vista === 'guardia' ? 'guardia' : 'internados')}><FileDown /><span class="letra">{T`Imprimir o exportar`}</span></button>
  <button data-ir="copias" class:pide={faltaCopia} title={faltaCopia ? T`Falta guardar copia` : T`Copias`} onclick={() => copias.abrir()}><Database /><span class="letra">{faltaCopia ? T`Falta guardar copia` : T`Copias`}</span></button>
  <button data-ir="ajustes" title={T`Ajustes`} onclick={() => ajustes.abrir()}><Settings /><span class="letra">{T`Ajustes`}</span></button>
  <button data-ir="ocultar" class="ultimo" title={(e.seguridad.cifrada ? T`Bloquear` : T`Ocultar pantalla`) + '   Ctrl Shift L'} onclick={ocultar}>{#if e.seguridad.cifrada}<Lock /><span class="letra">{T`Bloquear`}</span>{:else}<EyeOff /><span class="letra">{T`Ocultar pantalla`}</span>{/if}</button>
</nav>
<dialog class="cortina" bind:this={cortina} aria-label={T`Ocultar pantalla`}><p>{T`La pantalla está tapada, no bloqueada.`}</p><button class="sol" onclick={() => cortina.close()}>{T`Mostrar pantalla`}</button></dialog>

<style>
  .riel{flex:none;width:62px;display:flex;flex-direction:column;gap:3px;padding:8px;background:var(--fondo);border-right:1px solid var(--linea);overflow:hidden auto;transition:width .2s var(--curva)}
  .amplia{width:216px}
  button{position:relative;display:flex;gap:13px;align-items:center;border:0;background:transparent;color:var(--suave);padding:10px 12px;text-align:left;white-space:nowrap;font-size:14.5px;font-weight:500;border-radius:9px;flex:none}
  button :global(svg){width:21px;height:21px;flex:none;stroke-width:1.8}
  button:hover{background:color-mix(in srgb,var(--tinta) 6%,transparent);color:var(--tinta)}
  .activo{background:var(--hoja);color:var(--palma);font-weight:650;box-shadow:var(--sombra)}
  .activo::before{content:"";position:absolute;left:0;top:11px;bottom:11px;width:3px;border-radius:3px;background:var(--palma)}
  .riel:not(.amplia) .letra{position:absolute;clip-path:inset(50%);width:1px;overflow:hidden}
  .riel:not(.amplia) .marca :global(svg){display:none}
  .marca{color:var(--tinta);font-weight:700;font-size:16px;letter-spacing:-.02em;margin-bottom:8px;padding-block:7px}.marca :global(svg){margin-left:auto;width:18px;opacity:.55}
  .logo{display:flex;align-items:flex-end;gap:2.5px;width:22px;height:22px;flex:none}.logo i{flex:1;border-radius:2px;background:var(--barra);height:45%}.logo i:nth-child(2){height:70%;background:var(--barra-larga)}.logo i:nth-child(3){height:100%;background:var(--muy)}
  .cuenta{margin-left:auto;min-width:21px;text-align:center;border-radius:99px;padding:0 6px;font-size:12.5px;line-height:20px;background:var(--larga);color:var(--en-larga);font-weight:700}
  .riel:not(.amplia) .cuenta{position:absolute;right:3px;top:2px;line-height:16px;min-width:16px;font-size:11px;padding:0 4px}
  hr{border:0;border-top:1px solid var(--linea);margin:7px 6px;width:auto;align-self:stretch}
  .pide{color:var(--en-larga);background:var(--larga)}.ultimo{margin-top:auto}
  .cortina{width:100vw;height:100vh;max-width:none;max-height:none;border-radius:0;background:var(--banda);color:var(--banda-texto);text-align:center}.cortina[open]{display:grid;place-content:center;gap:16px;justify-items:center}.cortina button{color:var(--en-sol);background:var(--sol);padding:11px 22px}
  @media(max-width:760px){.riel,.amplia{width:auto;flex-direction:row;border:0;border-bottom:1px solid var(--linea);overflow:auto hidden}.letra{position:absolute;clip-path:inset(50%);width:1px;overflow:hidden}.marca,hr{display:none}.ultimo{margin:0}.activo::before{display:none}}
  @media print{.cortina{display:none}}
</style>
