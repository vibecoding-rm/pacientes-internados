<script>
  import { flip } from 'svelte/animate';
  import { e } from './almacen.svelte.js';
  import { tono, diasDe, enDias, fechaCorta, restar, plural, porMes, verCama } from './logica.js';
  import { T } from './idioma.js';
  let { altas, total, busca, abierto, abrir, reingreso, MS, enPizarra, volver } = $props();
  const meses = $derived(porMes(altas));
  const maximo = $derived(Math.max(1, ...altas.map(p => diasDe(p))));
  const ayer = $derived(restar(e.hoy, 1));
  const dia = f => f === e.hoy ? T`Hoy` : f === ayer ? T`Ayer` : fechaCorta(f).slice(0, 5);
</script>

<main aria-label={T`Pacientes con alta`}>
  {#each meses as m (m.mes)}
    <section aria-label={m.titulo}>
      <h2>{m.titulo}<span>{plural(m.lista.length, T`alta`, T`altas`)}{#if !busca && m.lista.length > 1}{T`, ${enDias(m.media)} de media`}{/if}</span></h2>
      <ul>
        {#each m.lista as p, i (p.id)}
          {@const n = diasDe(p)}
          <li animate:flip={{ duration: MS }} class:abierta={abierto === p.id}>
            <button class="fila" data-id={p.id} onclick={() => abrir(p.id)} aria-label={T`${p.nombre}, alta el ${fechaCorta(p.alta)}, ${enDias(n)} de internación`}>
              <span class="dia" class:repe={i > 0 && m.lista[i - 1].alta === p.alta}>{dia(p.alta)}</span>
              <span class="quien"><b>{p.nombre}</b><small>{[p.diagnostico, verCama(p.cama)].filter(Boolean).join(', ') || T`Sin diagnóstico anotado`}</small></span>
              <span class="estancia"><span class="pista"><i class={tono(n, e.datos.umbral)} style:width={n / maximo * 100 + '%'}></i></span><small><b>{enDias(n)}</b> {T`desde el`} {fechaCorta(p.ingreso).slice(0, p.ingreso.slice(0, 4) === p.alta.slice(0, 4) ? 5 : 10)}</small></span>
            </button>
            <button class="quitar" onclick={() => reingreso(p)} aria-label={T`Anotar reingreso de ` + p.nombre}>{T`Reingreso`}</button>
          </li>
        {/each}
      </ul>
    </section>
  {:else}
    <div class="nada">
      {#if total}<p>{T`Nadie coincide entre las altas.`}</p>{#if enPizarra}<button onclick={volver}>{T`${plural(enPizarra, T`coincide`, T`coinciden`)} en la pizarra`}</button>{/if}
      {:else}<p>{T`Todavía no hay altas.`}</p><p class="suave">{T`Cuando des un alta, el paciente pasa aquí con sus datos.`}</p>{/if}
    </div>
  {/each}
</main>

<style>
  main{flex:1;min-width:0;overflow:auto;padding:18px 22px 80px}
  section{max-width:1120px;margin:0 auto}section+section{margin-top:26px}
  h2{font-size:21px;margin-bottom:8px}h2 span{font:400 15px "Segoe UI",system-ui,sans-serif;color:var(--suave);margin-left:12px}
  ul{list-style:none;margin:0;padding:0;background:var(--hoja);border-radius:10px;overflow:hidden}
  li{display:flex;align-items:center;padding-right:10px}li+li{border-top:1px solid var(--linea)}
  li:hover{background:color-mix(in srgb,var(--nivel) 30%,var(--hoja))}
  li.abierta{box-shadow:inset 5px 0 0 var(--sol)}
  .fila{flex:1;min-width:0;display:grid;grid-template-columns:52px minmax(0,1fr) minmax(0,1fr);gap:16px;align-items:center;text-align:left;border:0;background:transparent;border-radius:0;padding:9px 14px 9px 18px}
  .fila:focus-visible,.quitar:focus-visible{outline:3px solid var(--palma);outline-offset:-3px;box-shadow:none}
  .dia{font-family:var(--cifra);font-weight:600;font-size:17px}.dia.repe{color:var(--suave);font-weight:400}
  .quien b{display:block;font-weight:600;overflow-wrap:anywhere;line-height:1.25}
  small{font-size:14px;color:var(--suave);display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  small b{color:var(--tinta);font-weight:600}
  .pista{display:block;height:12px;margin-bottom:3px}
  .pista i{display:block;height:100%;min-width:4px;border-radius:3px;background:#5aa78a}.pista .largo{background:#e58ca1}.pista .muy{background:var(--muy)}
  .quitar{flex:none;border-color:transparent;background:transparent;color:var(--suave);font-size:14.5px;padding:6px 10px}.quitar:hover{border-color:var(--borde);color:var(--tinta)}
  .nada{text-align:center;padding:70px 20px;font-size:20px}.nada button{margin-top:16px;font-size:16px}.nada .suave{font-size:16px;margin-top:6px}
  @media(max-width:760px){main{overflow:visible;padding-inline:12px}.fila{grid-template-columns:46px minmax(0,1fr);gap:4px 10px;padding-left:12px}.estancia{grid-column:2}li{padding-right:4px}h2 span{display:block;margin:2px 0 0}}
</style>
