<script>
  /* Lo que hay que dar y a qué hora. El programa no revisa dosis ni interacciones: solo recuerda y apunta. */
  import { e, cambiar, tomar } from './almacen.svelte.js';
  import { horasCada, nombreTrat, activo, tomasEntre, nuevoId } from './clinica.ts';
  import { fechaCorta } from './logica.js';
  import { T } from './idioma.js';
  let { p } = $props();
  const VIAS = () => [T`oral`, T`intravenosa`, T`intramuscular`, T`subcutánea`, T`inhalada`, T`tópica`];
  const nuevo = () => ({ nombre: '', dosis: '', via: '', cada: '8', desde: '08:00' });
  let abierta = $state(false), n = $state(nuevo()), falla = $state(''), caja = $state();
  const horas = $derived(n.cada === '0' ? [] : horasCada(+n.cada, n.desde)), todos = $derived(p.tratamientos ?? []);
  const vivos = $derived(todos.filter(t => activo(t, e.ahora) && !p.alta)), pasados = $derived(todos.filter(t => !vivos.includes(t)));
  const deHoy = $derived.by(() => { const m = {}; for (const x of tomasEntre(p, e.hoy + ' 00:00', e.hoy + ' 23:59', e.ahora)) (m[x.t.id] ||= []).push(x); return m; });
  const poner = (fn, texto) => { const antes = $state.snapshot(p.tratamientos) ?? []; return cambiar(p.id, { tratamientos: fn(structuredClone(antes)) }, texto, { tratamientos: antes }); };
  function guardar(x) {
    x.preventDefault();
    if (!n.nombre.trim()) { falla = T`Escribe el medicamento.`; caja.focus(); return; }
    if (n.cada !== '0' && !horas.length) { falla = T`Falta la hora de la primera toma.`; return; }
    const t = { id: nuevoId(), nombre: n.nombre.trim(), dosis: n.dosis.trim(), via: n.via.trim(), horas, inicio: e.ahora, fin: '', tomas: [] };
    if (poner(l => [...l, t], T`${nombreTrat(t)}, puesto a ${p.nombre}.`)) { n = nuevo(); abierta = false; falla = ''; }
  }
  const terminar = t => poner(l => l.map(x => x.id === t.id ? { ...x, fin: e.ahora } : x), T`${nombreTrat(t)}, terminado.`);
  const seguir = t => poner(l => l.map(x => x.id === t.id ? { ...x, fin: '' } : x), T`${nombreTrat(t)}, en marcha otra vez.`);
  const quitar = t => poner(l => l.filter(x => x.id !== t.id), T`${nombreTrat(t)} se quitó. Lo ya dado sigue apuntado.`);
</script>

<section aria-labelledby="tTrat">
  <header><h3 id="tTrat">{T`Tratamiento`}</h3>{#if !abierta && !p.alta}<button onclick={() => { abierta = true; setTimeout(() => caja?.focus()); }}>{T`Poner tratamiento`}</button>{/if}</header>
  {#if p.alergias}<p class="alergia">{T`Alergias:`} {p.alergias}</p>{/if}
  {#if abierta}
    <form onsubmit={guardar}>
      <label class="t">{T`Medicamento`}<input bind:this={caja} bind:value={n.nombre} maxlength="120" autocomplete="off" aria-invalid={!!falla}></label>
      <label>{T`Dosis`}<input bind:value={n.dosis} maxlength="60" autocomplete="off" placeholder="500 mg"></label>
      <label>{T`Vía`}<input bind:value={n.via} maxlength="40" autocomplete="off" list="vias"></label><datalist id="vias">{#each VIAS() as x}<option value={x}></option>{/each}</datalist>
      <label>{T`Cada cuánto`}<select bind:value={n.cada}>{#each [4, 6, 8, 12, 24] as h}<option value={String(h)}>{T`Cada ${h} horas`}</option>{/each}<option value="0">{T`Si hace falta`}</option></select></label>
      {#if n.cada !== '0'}<label>{T`Desde las`}<input type="time" bind:value={n.desde}></label><p class="t suave">{T`Tomas: ${horas.join(', ')}`}</p>{/if}
      {#if falla}<p class="t error" role="alert">{falla}</p>{/if}
      <div class="t par"><button class="principal">{T`Guardar tratamiento`}</button><button type="button" onclick={() => { abierta = false; falla = ''; }}>{T`Cancelar`}</button></div>
    </form>
  {/if}
  {#each vivos as t (t.id)}
    <article><div><b>{nombreTrat(t)}</b><small>{t.horas.length ? t.horas.join(', ') : T`Si hace falta`}</small></div>
      {#if t.horas.length}<div class="horas" role="group" aria-label={T`Tomas de hoy de ` + t.nombre}>{#each deHoy[t.id] ?? [] as x (x.k)}<button class:dada={x.dada} class:tarde={x.tarde} aria-pressed={x.dada} onclick={() => tomar(p, x.t, x.k)} title={x.dada ? T`Dada` : x.tarde ? T`Atrasada` : T`Pendiente`}>{x.dada ? '✓ ' : ''}{x.k.slice(11)}</button>{:else}<small>{T`Hoy ya no queda ninguna toma.`}</small>{/each}</div>
      {:else}<div class="horas"><button disabled={t.tomas.some(x => x.k === e.ahora)} onclick={() => tomar(p, t, e.ahora)}>{T`Dar ahora`}</button></div>{/if}
      <button class="plano" onclick={() => terminar(t)} aria-label={T`Terminar ` + t.nombre}>{T`Terminar`}</button></article>
  {:else}{#if !abierta}<p class="suave">{p.alta ? T`Sin tratamiento en marcha.` : T`Pon aquí lo que lleva pautado y el programa te dirá qué toca en cada guardia.`}</p>{/if}{/each}
  {#if pasados.length}<details><summary>{T`Terminados (${pasados.length})`}</summary>{#each pasados as t (t.id)}<article><div><b>{nombreTrat(t)}</b><small>{fechaCorta(t.inicio.slice(0, 10))}{t.fin ? ' – ' + fechaCorta(t.fin.slice(0, 10)) : ''}</small></div>{#if !p.alta}<button class="plano" onclick={() => seguir(t)}>{T`Seguir`}</button>{/if}<button class="plano" onclick={() => quitar(t)} aria-label={T`Quitar ` + t.nombre}>{T`Quitar`}</button></article>{/each}</details>{/if}
</section>

<style>
  header{display:flex;justify-content:space-between;align-items:center;margin-bottom:6px}header button{padding:5px 12px;font-size:14px}h3{font-size:15.5px}
  form{display:grid;grid-template-columns:1fr 1fr;gap:9px;background:var(--alza);border:1px solid var(--linea);border-radius:11px;padding:12px;margin-bottom:8px}.t{grid-column:1/-1}label{font-size:14px;font-weight:600}label input,label select{margin-top:2px;font-weight:400}.par{display:flex;gap:8px}
  article{display:flex;flex-wrap:wrap;align-items:center;gap:6px 10px;border-top:1px solid var(--linea);padding:9px 0}article>div:first-child{flex:1 1 150px;min-width:0}article b{display:block;font-weight:600;overflow-wrap:anywhere}small{color:var(--suave);font-size:13.5px}article .plano{font-size:13.5px;padding:4px 8px}
  .horas{display:flex;flex-wrap:wrap;gap:5px}.horas button{padding:4px 10px;font-size:14px;font-variant-numeric:tabular-nums;border-radius:99px}.horas .dada{background:var(--nivel);border-color:transparent;font-weight:600}.horas .tarde{background:var(--larga);border-color:var(--barra-larga);color:var(--en-larga);font-weight:600}
  .alergia{color:var(--hibisco);font-weight:650;margin-bottom:6px}details{margin-top:6px}summary{cursor:pointer;color:var(--suave);font-size:14.5px}
</style>
