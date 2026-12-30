<script>
  /* El mapa de camas. Se arrastra, o se pulsa «Mover» y después la cama de destino: sirve igual con teclado. */
  import { flip } from 'svelte/animate';
  import { e, cambiarLista, intentar } from './almacen.svelte.js';
  import { plano, leerCamas, decirCamas, porDar } from './clinica.ts';
  import { diasDe, tono, enDias, plural, verCama } from './logica.js';
  import { T } from './idioma.js';
  let { abrir, abierto, anotarEn, MS } = $props();
  let moviendo = $state(''), sobre = $state(''), config, borrador = $state([]), falla = $state('');
  const mapa = $derived(plano(e.datos.pacientes, e.datos.unidades ?? [])), hay = $derived(!!mapa.total);
  const movido = $derived(e.datos.pacientes.find(p => p.id === moviendo && !p.alta));
  const conToma = $derived(new Set(porDar(e.datos.pacientes, e.ahora, 1).map(x => x.p.id)));
  const estado = { grave: T`Grave`, vigilar: T`Vigilar`, estable: T`Estable` };
  function llevar(id, plaza) {
    moviendo = ''; sobre = '';
    const p = e.datos.pacientes.find(x => x.id === id && !x.alta); if (!p || plaza.quienes.some(x => x.id === id)) return;
    const otro = plaza.quienes[0], de = p.cama, a = plaza.valor;
    const poner = (x, y) => d => { const q = d.pacientes.find(z => z.id === id), o = otro && d.pacientes.find(z => z.id === otro.id); if (!q || (otro && !o)) throw new Error(T`Este paciente se borró en otra ventana.`); q.cama = x; if (o) o.cama = y; };
    const eraOtro = otro?.cama;
    intentar(poner(a, de), otro ? T`${p.nombre} y ${otro.nombre} cambiaron de cama.` : T`${p.nombre} pasa a ${verCama(a)}.`, poner(de, eraOtro));
  }
  function configurar() {
    falla = '';
    borrador = (e.datos.unidades ?? []).map(z => ({ nombre: z.nombre, camas: decirCamas(z.camas) }));
    if (!borrador.length) { let n = 0; try { n = Math.min(200, Number(localStorage.getItem('capacidad')) || 0); } catch { /* nada */ } borrador = [{ nombre: '', camas: n > 1 ? `1-${n}` : '' }]; }
    config.showModal();
  }
  function guardar(x) {
    x.preventDefault();
    const l = borrador.map(z => ({ nombre: z.nombre.trim(), camas: leerCamas(z.camas) })).filter(z => z.nombre || z.camas.length);
    falla = l.some(z => !z.camas.length) ? T`Escribe las camas de cada sector, por ejemplo 1-12.` : l.length > 1 && l.some(z => !z.nombre) ? T`Pon nombre a cada sector.` : new Set(l.map(z => z.nombre.toLowerCase())).size < l.length ? T`Hay dos sectores con el mismo nombre.` : '';
    if (!falla && cambiarLista('unidades', () => l, T`Mapa de camas guardado.`)) config.close();
  }
  const zona = (clave, plaza) => ({ ondragover: x => { x.preventDefault(); sobre = clave; }, ondragleave: x => { if (!x.currentTarget.contains(x.relatedTarget)) sobre = ''; }, ondrop: x => { x.preventDefault(); llevar(x.dataTransfer.getData('text/plain'), plaza); } });
</script>

<svelte:window onkeydown={x => { if (x.key === 'Escape' && moviendo) { x.stopPropagation(); moviendo = ''; } }} />
{#snippet ficha(p, plaza)}
  {@const n = diasDe(p, e.hoy)}
  <div class={['ocupada', tono(n, e.datos.umbral)]} class:abierta={abierto === p.id} class:elegida={moviendo === p.id}>
    <button class="quien" data-id={p.id} draggable="true" ondragstart={x => { x.dataTransfer.setData('text/plain', p.id); x.dataTransfer.effectAllowed = 'move'; }} onclick={() => movido && plaza ? llevar(moviendo, plaza) : abrir(p.id)} aria-label={[p.nombre, enDias(n), p.diagnostico, p.pase?.estado && estado[p.pase.estado], p.listo && T`puede salir`].filter(Boolean).join(', ')}>
      <b>{p.nombre}</b><small>{p.diagnostico || ' '}</small>
      <span class="fichas"><span class={['pastilla', tono(n, e.datos.umbral)]}>{enDias(n)}</span>{#if p.listo}<span class="pastilla bien">{T`Puede salir`}</span>{/if}{#if p.pase?.estado === 'grave' || p.pase?.estado === 'vigilar'}<span class="pastilla">{estado[p.pase.estado]}</span>{/if}{#if conToma.has(p.id)}<span class="pastilla" title={T`Tiene una toma pendiente`}>{T`Toma`}</span>{/if}</span>
    </button>
    <button class="plano mover" onclick={() => { moviendo = moviendo === p.id ? '' : p.id; }} aria-label={T`Mover a ` + p.nombre}>{moviendo === p.id ? T`Cancelar` : T`Mover`}</button>
  </div>
{/snippet}

<main class="pagina" class:moviendo={!!movido} aria-label={T`Mapa de camas`}>
  <div class="arriba"><p class="suave" role="status">{movido ? T`Elige la cama para ${movido.nombre}. Si está ocupada, se cambian entre sí.` : hay ? T`${mapa.ocupadas} de ${mapa.total} camas ocupadas` : ''}</p>{#if hay}<button onclick={configurar}>{T`Cambiar camas`}</button>{/if}</div>
  {#if !hay}
    <div class="caja vacio2"><h2>{T`Dibuja tus camas una vez`}</h2><p>{T`Escribe qué sectores y camas tienes, y verás de un vistazo quién está en cada una y cuáles están libres.`}</p><button class="principal" onclick={configurar}>{T`Poner mis camas`}</button></div>
  {/if}
  {#each mapa.zonas as z (z.nombre)}
    <section aria-label={z.nombre || T`Camas`}>
      <h2>{z.nombre || T`Camas`}<span>{T`${z.plazas.filter(x => !x.quienes.length).length} libres`}</span></h2>
      <div class="planta">
        {#each z.plazas as c (c.cama)}
          {@const clave = z.nombre + '/' + c.cama}
          <div class="plaza" class:sobre={sobre === clave} class:doble={c.quienes.length > 1} role="group" aria-label={T`Cama ` + c.cama} {...zona(clave, c)}>
            <span class="numero">{c.cama}{#if c.quienes.length > 1}<em>{T`${c.quienes.length} en la misma cama`}</em>{/if}</span>
            {#each c.quienes as p (p.id)}<div animate:flip={{ duration: MS }}>{@render ficha(p, c)}</div>
            {:else}<button class="libre" onclick={() => movido ? llevar(moviendo, c) : anotarEn(c.valor)}>{movido ? T`Poner aquí` : T`Libre`}<small>{movido ? '' : T`Anotar paciente`}</small></button>{/each}
          </div>
        {/each}
      </div>
    </section>
  {/each}
  {#if mapa.fuera.length}
    <section aria-label={T`Sin cama en el mapa`}><h2>{hay ? T`Sin cama en el mapa` : T`Internados`}<span>{plural(mapa.fuera.length, T`paciente`, T`pacientes`)}</span></h2>
      <div class="planta">{#each mapa.fuera as p (p.id)}<div class="plaza"><span class="numero">{verCama(p.cama) || T`Sin cama`}</span>{@render ficha(p, null)}</div>{/each}</div></section>
  {/if}
</main>

<dialog bind:this={config} aria-labelledby="tCamas">
  <header><h2 id="tCamas">{T`Tus camas`}</h2><button onclick={() => config.close()}>{T`Cerrar`}</button></header>
  <form onsubmit={guardar}>
    <p class="suave">{T`Un renglón por sector. Las camas se escriben como 1-12, o una por una separadas por comas: 1, 2, 5A.`}</p>
    {#each borrador as z, i}<div class="renglon"><label>{T`Sector`}<input maxlength="40" bind:value={z.nombre} placeholder={T`Por ejemplo, Clínica`}></label><label>{T`Camas`}<input bind:value={z.camas} placeholder="1-12"></label><button type="button" class="plano" onclick={() => { borrador.splice(i, 1); }} aria-label={T`Quitar sector ` + (z.nombre || i + 1)}>{T`Quitar`}</button></div>{/each}
    <button type="button" onclick={() => { borrador.push({ nombre: '', camas: '' }); }}>{T`Otro sector`}</button>
    {#if falla}<p class="error" role="alert">{falla}</p>{/if}
    <p class="suave">{T`Quitar una cama del mapa no borra a nadie: su paciente queda en «Sin cama en el mapa».`}</p>
    <button class="principal grande">{T`Guardar camas`}</button>
  </form>
</dialog>

<style>
  .arriba{display:flex;align-items:center;gap:12px;min-height:38px;margin-bottom:8px}.arriba p{flex:1}.arriba:has(button):empty{display:none}
  .moviendo .arriba{position:sticky;top:-18px;z-index:2;background:var(--sol);border-radius:10px;padding:4px 14px}.moviendo .arriba p{color:var(--en-sol);font-weight:600}
  section{margin-bottom:22px}h2{font-size:17px;margin-bottom:9px}section h2 span{font-weight:400;font-size:14px;color:var(--suave);margin-left:9px}
  .planta{display:grid;grid-template-columns:repeat(auto-fill,minmax(178px,1fr));gap:10px}
  .plaza{display:flex;flex-direction:column;gap:5px;border:1px solid var(--linea);border-radius:13px;background:var(--hoja);padding:8px;min-height:138px;transition:border-color .14s,box-shadow .14s}
  .plaza.sobre{border-color:var(--palma);box-shadow:0 0 0 3px color-mix(in srgb,var(--palma) 25%,transparent)}
  .numero{font-size:13px;font-weight:650;color:var(--suave);padding:0 5px;overflow-wrap:anywhere}.numero em{font-style:normal;color:var(--hibisco);margin-left:8px}
  .ocupada{position:relative;border-radius:9px;background:var(--alza);border-left:4px solid var(--barra)}.ocupada.largo{border-color:var(--barra-larga)}.ocupada.muy{border-color:var(--muy)}
  .quien{display:grid;width:100%;text-align:left;border:0;background:transparent;padding:8px 9px;cursor:grab;gap:1px}.quien b{font-weight:650;line-height:1.25;overflow-wrap:anywhere}.quien small{color:var(--suave);font-size:13.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .fichas{display:flex;flex-wrap:wrap;gap:4px;margin-top:6px}.fichas .pastilla{font-size:12.5px;padding:1px 8px}
  .mover{width:100%;font-size:13px;padding:4px;opacity:.75}.ocupada:hover .mover,.mover:focus-visible{opacity:1}.abierta,.elegida{box-shadow:0 0 0 2px var(--palma)}
  .libre{flex:1;border:1.5px dashed var(--linea);background:transparent;color:var(--suave);border-radius:9px;display:grid;place-content:center;gap:2px;text-align:center;font-weight:600}.libre small{font-weight:400;font-size:13px}.libre:hover{border-color:var(--palma);color:var(--palma);background:var(--salen)}
  .moviendo .libre{border-color:var(--palma);color:var(--palma);background:var(--salen)}
  .vacio2 h2{font-size:21px;color:var(--tinta)}.vacio2 p{max-width:52ch;margin:0 auto}.vacio2{margin-bottom:20px}
  form{display:grid;gap:12px;justify-items:start}.renglon{display:grid;grid-template-columns:1fr 1.3fr auto;gap:10px;align-items:end;width:100%}label{font-size:14px;font-weight:600}label input{margin-top:3px;font-weight:400}.grande{width:100%;padding:11px}
</style>
