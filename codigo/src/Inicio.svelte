<script>
  /* El panel: qué toca ahora, qué frena las altas y cómo va el servicio. Todo lo que se ve se puede pulsar. */
  import { e, tomar, cambiarLista } from './almacen.svelte.js';
  import { porDar, nombreTrat, citasDe, contar, pendientesDe, tramos, estancias, plano } from './clinica.ts';
  import { resumen } from './metricas.ts';
  import { diasDe, normal, plural, enDias, verCama } from './logica.js';
  import { T, LOC } from './idioma.js';
  let { dentro, abrir, buscar, ir } = $props();
  let meses = $state(6), tabla = $state(false), encima = $state(-1);
  const u = $derived(e.datos.umbral), r = $derived(resumen(e.datos.pacientes, e.hoy, meses)), est = $derived(estancias(e.datos.pacientes, e.hoy, meses));
  const max = $derived(Math.max(1, ...r.mensual.flatMap(m => [m.ingresos, m.altas])));
  const tomas = $derived(porDar(dentro, e.ahora)), citas = $derived(citasDe(e.datos.agenda ?? [], e.hoy)), quien = $derived(new Map(e.datos.pacientes.map(p => [p.id, p])));
  const frenos = $derived(contar(dentro.flatMap(pendientesDe), normal, 6)), dxs = $derived(contar(dentro.map(p => p.diagnostico), normal, 6));
  const bandas = $derived(tramos(dentro, e.hoy, u)), maxBanda = $derived(Math.max(1, ...bandas.map(b => b.n)));
  const camas = $derived(plano(e.datos.pacientes, e.datos.unidades ?? []));
  const largos = $derived(dentro.filter(p => diasDe(p, e.hoy) >= u).length);
  const nombreMes = (m, largo) => new Date(m + '-01T00:00:00Z').toLocaleDateString(LOC(), { month: largo ? 'long' : 'short', year: largo ? 'numeric' : undefined, timeZone: 'UTC' }).replace('.', '');
  const tono = b => b.a >= 2 * u ? 'muy' : b.a >= u ? 'largo' : '';
  const rango = b => b.b === Infinity ? T`${b.a} o más` : b.a === b.b ? String(b.a) : `${b.a}–${b.b}`;
  const hecha = (c, si) => cambiarLista('agenda', l => l.map(x => x.id === c.id ? { ...x, hecho: si } : x), si ? T`Hecho: ${c.titulo}.` : T`Vuelve a estar pendiente: ${c.titulo}.`);
</script>

<main class="pagina" aria-label={T`Inicio`}>
  <div class="cifras">
    <button class="caja" onclick={() => ir('pizarra')}><b>{dentro.length}</b><span>{dentro.length === 1 ? T`internado` : T`internados`}</span><small>{T`${r.entradas} entraron en 7 días`}</small></button>
    <button class="caja" onclick={() => ir('pizarra')}><b>{r.listos}</b><span>{r.listos === 1 ? T`puede salir` : T`pueden salir`}</span><small>{T`${r.salidas} salieron en 7 días`}</small></button>
    <button class="caja" onclick={() => ir('pizarra')}><b>{largos}</b><span>{T`con ${enDias(u)} o más`}</span><small>{T`${r.media} días en promedio`}</small></button>
    <button class="caja" onclick={() => ir('camas')}>{#if camas.total}<b>{Math.round(100 * camas.ocupadas / camas.total)}<i>%</i></b><span>{T`de ocupación`}</span><small>{plural(camas.total - camas.ocupadas, T`cama libre`, T`camas libres`)}</small>{:else}<b>—</b><span>{T`de ocupación`}</span><small>{T`Dibuja tus camas para verla`}</small>{/if}</button>
  </div>

  <div class="rejilla">
    <section class="caja ahora" aria-labelledby="iAhora">
      <header><h2 id="iAhora">{T`Ahora`}</h2><span class="suave">{T`Lo atrasado y las próximas 12 horas`}</span></header>
      {#if !tomas.length && !citas.length}<p class="vacio2">{T`Nada con hora para esta guardia. Los tratamientos se ponen en la ficha y las citas en la agenda.`}</p>{/if}
      <ul>
        {#each citas as c (c.id)}
          <li class:hecho={c.hecho}><input type="checkbox" checked={c.hecho} onchange={x => hecha(c, x.currentTarget.checked)} aria-label={T`Hecho: ` + c.titulo}><time>{c.hora || T`Hoy`}</time><button class="plano" onclick={() => quien.has(c.paciente) ? abrir(c.paciente) : ir('agenda')}><b>{c.titulo}</b>{#if quien.has(c.paciente)}<small>{quien.get(c.paciente).nombre}</small>{/if}</button></li>
        {/each}
        {#each tomas.slice(0, 12) as x (x.p.id + x.t.id + x.k)}
          <li class:tarde={x.tarde}><input type="checkbox" onchange={z => { if (!tomar(x.p, x.t, x.k)) z.currentTarget.checked = false; }} aria-label={T`Dar ${nombreTrat(x.t)} a ${x.p.nombre}`}><time>{x.k.slice(11)}</time><button class="plano" onclick={() => abrir(x.p.id)}><b>{nombreTrat(x.t)}</b><small>{[x.p.nombre, verCama(x.p.cama)].filter(Boolean).join(', ')}</small></button>{#if x.tarde}<span class="pastilla largo">{T`Atrasada`}</span>{/if}</li>
        {/each}
      </ul>
      {#if tomas.length > 12}<button class="plano" onclick={() => ir('guardia')}>{T`Ver ${tomas.length - 12} más en el pase de guardia`}</button>{/if}
    </section>

    <section class="caja" aria-labelledby="iFreno">
      <header><h2 id="iFreno">{T`Qué frena las altas`}</h2></header>
      {#if frenos.length}<ul class="barras">{#each frenos as f (f.texto)}<li><button class="plano" onclick={() => buscar(f.texto)} title={T`Ver en la pizarra`}><span>{f.texto}</span><i style:width={100 * f.n / frenos[0].n + '%'}></i><b>{f.n}</b></button></li>{/each}</ul>
      {:else}<p class="vacio2">{T`Escribe en cada ficha qué falta para que salga.`}</p>{/if}
    </section>

    <section class="caja" aria-labelledby="iDias">
      <header><h2 id="iDias">{T`Cuánto llevan internados`}</h2><span class="suave">{T`en días`}</span></header>
      <ul class="barras tramos">{#each bandas as b (b.a)}<li><span>{rango(b)}</span><i class={tono(b)} style:width={100 * b.n / maxBanda + '%'}></i><b>{b.n}</b></li>{/each}</ul>
    </section>

    <section class="caja ancha" aria-labelledby="iMeses">
      <header><h2 id="iMeses">{T`Ingresos y altas por mes`}</h2>
        <div class="segmento" role="group" aria-label={T`Meses`}>{#each [3, 6, 12] as n}<button aria-pressed={meses === n} onclick={() => { meses = n; }}>{T`${n} meses`}</button>{/each}</div>
        <button class="plano" aria-pressed={tabla} onclick={() => { tabla = !tabla; }}>{tabla ? T`Ver gráfica` : T`Ver tabla`}</button></header>
      {#if tabla}
        <table><thead><tr><th>{T`Mes`}</th><th>{T`Ingresos`}</th><th>{T`Altas`}</th></tr></thead><tbody>{#each r.mensual as m}<tr><td>{nombreMes(m.mes, true)}</td><td>{m.ingresos}</td><td>{m.altas}</td></tr>{/each}</tbody></table>
      {:else}
        <div class="leyenda"><span><i class="s1"></i>{T`Ingresos`}</span><span><i class="s2"></i>{T`Altas`}</span></div>
        <div class="columnas" style:--n={meses}>
          <div class="ejes" aria-hidden="true"><span>{max}</span><span>0</span></div>
          {#each r.mensual as m, i (m.mes)}
            <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
            <div class="mes" class:encima={encima === i} role="img" tabindex="0" aria-label={T`${nombreMes(m.mes, true)}: ${m.ingresos} ingresos y ${m.altas} altas`} onpointerenter={() => { encima = i; }} onpointerleave={() => { encima = -1; }} onfocus={() => { encima = i; }} onblur={() => { encima = -1; }}>
              <div class="par"><i class="s1" style:height={100 * m.ingresos / max + '%'}></i><i class="s2" style:height={100 * m.altas / max + '%'}></i></div><small>{nombreMes(m.mes)}</small>
              {#if encima === i}<div class="globo" class:izquierda={i > meses / 2}><strong>{nombreMes(m.mes, true)}</strong><span><i class="s1"></i><b>{m.ingresos}</b> {T`ingresos`}</span><span><i class="s2"></i><b>{m.altas}</b> {T`altas`}</span></div>{/if}
            </div>
          {/each}
        </div>
      {/if}
      <p class="suave pie">{est.media === null ? T`Todavía no hay altas en estos meses.` : T`${plural(est.n, T`alta`, T`altas`)}, con ${est.media.toFixed(1).replace('.', ',')} días de estancia media.`}</p>
    </section>

    <section class="caja" aria-labelledby="iDx">
      <header><h2 id="iDx">{T`Diagnósticos de ahora`}</h2></header>
      {#if dxs.length}<ul class="barras">{#each dxs as f (f.texto)}<li><button class="plano" onclick={() => buscar(f.texto)} title={T`Ver en la pizarra`}><span>{f.texto}</span><i style:width={100 * f.n / dxs[0].n + '%'}></i><b>{f.n}</b></button></li>{/each}</ul>
      {:else}<p class="vacio2">{T`Sin diagnósticos anotados.`}</p>{/if}
    </section>
  </div>
</main>

<style>
  .cifras{display:grid;grid-template-columns:repeat(4,1fr);gap:12px;margin-bottom:12px}
  .cifras button{display:grid;grid-template-columns:auto 1fr;gap:0 10px;align-items:baseline;text-align:left;padding:14px 18px;transition:box-shadow .16s,transform .16s var(--curva),border-color .16s}.cifras button:hover{box-shadow:var(--sombra2);transform:translateY(-2px)}
  .cifras b{font-size:34px;font-weight:650;letter-spacing:-.035em;line-height:1.1}.cifras b i{font-size:.55em;font-style:normal;margin-left:1px;color:var(--suave)}.cifras span{font-weight:550}.cifras small{grid-column:1/-1;color:var(--suave);font-size:13.5px}
  .rejilla{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;align-items:start}
  .ahora{grid-row:span 2}.ancha{grid-column:span 2}
  header{display:flex;flex-wrap:wrap;align-items:center;gap:4px 10px;margin-bottom:10px;min-height:30px}header h2{margin-right:auto}header .suave{font-size:13.5px}header .plano{padding:5px 9px;font-size:14px}
  ul{list-style:none;margin:0;padding:0}
  .ahora li{display:flex;align-items:center;gap:10px;border-top:1px solid var(--linea);padding:3px 0}.ahora li:first-child{border:0}.ahora time{font-variant-numeric:tabular-nums;font-weight:600;font-size:14px;min-width:42px}
  .ahora li button{flex:1;min-width:0;text-align:left;padding:6px 8px;color:var(--tinta)}.ahora b{display:block;font-weight:600;font-size:14.5px;overflow-wrap:anywhere}.ahora small{color:var(--suave);font-size:13.5px}
  .tarde time{color:var(--hibisco)}.hecho{opacity:.6}.hecho b{text-decoration:line-through}
  .barras li+li{margin-top:2px}.barras button,.tramos li{width:100%;display:grid;grid-template-columns:minmax(0,1.1fr) minmax(0,1fr) 24px;gap:10px;align-items:center;text-align:left;padding:6px 8px;color:var(--tinta);font-size:14px}
  .tramos li{grid-template-columns:64px minmax(0,1fr) 24px}.barras span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.barras b{text-align:right;font-weight:600;font-variant-numeric:tabular-nums}
  .barras i{height:10px;border-radius:0 4px 4px 0;background:var(--serie1);transition:width .35s var(--curva)}.barras i.largo{background:var(--barra-larga)}.barras i.muy{background:var(--muy)}
  .leyenda{display:flex;gap:18px;font-size:14px;color:var(--suave)}.leyenda i{display:inline-block;width:11px;height:11px;border-radius:3px;margin-right:6px}.s1{background:var(--serie1)}.s2{background:var(--serie2)}
  .columnas{position:relative;display:grid;grid-template-columns:repeat(var(--n),1fr);height:190px;margin:10px 0 4px 26px}
  .columnas::before,.columnas::after{content:"";position:absolute;left:0;right:0;border-top:1px solid var(--linea)}.columnas::before{top:0}.columnas::after{bottom:24px}
  .ejes{position:absolute;left:-26px;top:-9px;bottom:15px;display:flex;flex-direction:column;justify-content:space-between;font-size:12.5px;color:var(--suave);font-variant-numeric:tabular-nums}
  .mes{position:relative;display:flex;flex-direction:column;border-radius:8px;min-width:0}.mes.encima{background:color-mix(in srgb,var(--tinta) 5%,transparent)}
  .par{flex:1;min-height:0;display:flex;gap:2px;justify-content:center;align-items:flex-end}.par i{width:min(20px,32%);border-radius:4px 4px 0 0;transition:height .35s var(--curva)}
  .mes small{height:24px;line-height:26px;text-align:center;color:var(--suave);font-size:13px}
  .globo{position:absolute;z-index:3;left:calc(50% + 24px);top:4px;background:var(--hoja);border:1px solid var(--linea);box-shadow:var(--sombra2);border-radius:10px;padding:9px 13px;font-size:14px;white-space:nowrap;pointer-events:none;display:grid;gap:2px}.globo.izquierda{left:auto;right:calc(50% + 24px)}.globo span{color:var(--suave)}.globo b{color:var(--tinta)}.globo i{display:inline-block;width:14px;height:3px;border-radius:2px;margin-right:7px;vertical-align:4px}
  table{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums}th,td{text-align:right;padding:6px 8px;border-bottom:1px solid var(--linea)}th:first-child,td:first-child{text-align:left}th{font-weight:600;color:var(--suave);font-size:14px}
  .pie{font-size:14px;margin-top:6px}
  @media(max-width:1100px){.rejilla{grid-template-columns:1fr 1fr}.cifras{grid-template-columns:1fr 1fr}}
  @media(max-width:760px){.rejilla{grid-template-columns:1fr}.ancha{grid-column:auto}}
</style>
