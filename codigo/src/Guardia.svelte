<script>
  /* Pase de guardia: un renglón por paciente. Al cerrarlo queda guardado como estaba, aunque después cambien las fichas. */
  import { flip } from 'svelte/animate';
  import { e, programa, cambiar, cambiarLista, tomar } from './almacen.svelte.js';
  import { ordenPase, renglones, porDar, nombreTrat, nuevoId, pendientesDe, GUARDIAS } from './clinica.ts';
  import { diasDe, tono, enDias, verCama, plural, fechaCorta } from './logica.js';
  import { T } from './idioma.js';
  let { abrir, abierto, imprimir, MS } = $props();
  const ESTADOS = [['estable', T`Estable`], ['vigilar', T`Vigilar`], ['grave', T`Grave`]], decir = Object.fromEntries(ESTADOS);
  let cierre, entrega = $state(''), recibe = $state(''), nota = $state(''), antes = $state('');
  try { entrega = localStorage.getItem('pacientes-entrega') || ''; } catch { /* nada */ }
  const lista = $derived(ordenPase(e.datos.pacientes)), guardias = $derived(e.datos.guardias ?? []), vieja = $derived(guardias.find(g => g.id === antes));
  const tomas = $derived.by(() => { const m = {}; for (const x of porDar(lista, e.ahora)) (m[x.p.id] ||= []).push(x); return m; });
  const vistos = $derived(lista.filter(p => p.pase?.estado).length);
  const cuando = m => `${fechaCorta(m.slice(0, 10))} ${m.slice(11)}`;
  const poner = (p, campo, texto) => { const pase = $state.snapshot(p.pase) ?? { estado: '', nota: '' }; return cambiar(p.id, { pase: { ...pase, ...campo } }, texto, { pase }); };
  function cerrar(x) {
    x.preventDefault();
    const g = { id: nuevoId(), cuando: e.ahora, entrega: entrega.trim(), recibe: recibe.trim(), nota: nota.trim(), pacientes: renglones($state.snapshot(e.datos.pacientes), e.ahora) };
    if (!cambiarLista('guardias', l => [g, ...l].slice(0, GUARDIAS), T`Pase de guardia guardado.`)) return;
    try { localStorage.setItem('pacientes-entrega', g.entrega); } catch { /* nada */ }
    cierre.close(); recibe = ''; nota = ''; antes = g.id;
  }
</script>

<main class="pagina" aria-label={T`Pase de guardia`}>
  <div class="arriba">
    {#if vieja}<button onclick={() => { antes = ''; }}>{T`Volver al de ahora`}</button><p class="suave">{T`Cerrado el ${cuando(vieja.cuando)}`}</p>
    {:else}<p class="suave">{lista.length ? T`${vistos} de ${plural(lista.length, T`paciente`, T`pacientes`)} con estado puesto` : ''}</p>{/if}
    {#if guardias.length}<select bind:value={antes} aria-label={T`Pases anteriores`}><option value="">{T`Pase de ahora`}</option>{#each guardias as g (g.id)}<option value={g.id}>{cuando(g.cuando)}{g.entrega ? `, ${g.entrega}` : ''}</option>{/each}</select>{/if}
    {#if lista.length || vieja}<button onclick={() => imprimir(vieja ? 'guardia:' + vieja.id : 'guardia')}>{programa ? T`PDF o imprimir` : T`Imprimir`}</button>{/if}
    {#if lista.length && !vieja}<button class="principal" onclick={() => cierre.showModal()}>{T`Cerrar pase`}</button>{/if}
  </div>
  {#if vieja}
    <div class="caja cabecera"><p><b>{T`Entrega`}</b> {vieja.entrega || '—'}</p><p><b>{T`Recibe`}</b> {vieja.recibe || '—'}</p>{#if vieja.nota}<p class="nota2">{vieja.nota}</p>{/if}</div>
    {#each vieja.pacientes as r}<article class="caja"><div class="quien"><b>{r.nombre}</b><small>{[verCama(r.cama), enDias(r.dias), r.diagnostico].filter(Boolean).join(', ')}</small></div>{#if r.estado}<span class={['estado', r.estado]}>{decir[r.estado]}</span>{/if}<div class="cuerpo2">{#if r.alergias}<p class="alergia">{T`Alergias:`} {r.alergias}</p>{/if}{#if r.nota}<p>{r.nota}</p>{/if}{#if r.falta}<p><b>{T`Falta:`}</b> {r.falta}</p>{/if}{#if r.tomas.length}<p><b>{T`Tomas pendientes:`}</b> {r.tomas.join('; ')}</p>{/if}</div></article>{/each}
  {:else}
    {#each lista as p (p.id)}
      {@const n = diasDe(p, e.hoy)}
      <article class="caja" class:abierta={abierto === p.id} data-guardia={p.id} animate:flip={{ duration: MS }}>
        <button class="quien plano" onclick={() => abrir(p.id)}><b>{p.nombre}</b><small>{[verCama(p.cama) || T`Sin cama anotada`, p.diagnostico].filter(Boolean).join(', ')}</small><span class={['pastilla', tono(n, e.datos.umbral)]}>{enDias(n)}</span></button>
        <div class="segmento" role="group" aria-label={T`Estado de ` + p.nombre}>{#each ESTADOS as [v, t]}<button class={v} aria-pressed={p.pase?.estado === v} onclick={() => poner(p, { estado: p.pase?.estado === v ? '' : v }, p.pase?.estado === v ? T`${p.nombre} queda sin estado.` : T`${p.nombre}: ${t.toLowerCase()}.`)}>{t}</button>{/each}</div>
        <div class="cuerpo2">
          {#if p.alergias}<p class="alergia">{T`Alergias:`} {p.alergias}</p>{/if}
          <textarea rows="1" maxlength="1500" value={p.pase?.nota ?? ''} placeholder={T`Qué debe saber quien recibe`} aria-label={T`Nota para el pase de ` + p.nombre} onchange={x => poner(p, { nota: x.currentTarget.value.trim() }, T`Nota del pase guardada.`)}></textarea>
          {#if pendientesDe(p).length}<p><b>{T`Falta:`}</b> {pendientesDe(p).join(', ')}</p>{/if}
          {#if tomas[p.id]}<div class="tomas">{#each tomas[p.id] as x (x.t.id + x.k)}<label class:tarde={x.tarde}><input type="checkbox" onchange={z => { if (!tomar(x.p, x.t, x.k)) z.currentTarget.checked = false; }}><b>{x.k.slice(11)}</b> {nombreTrat(x.t)}{#if x.tarde}<span class="pastilla largo">{T`Atrasada`}</span>{/if}</label>{/each}</div>{/if}
        </div>
      </article>
    {:else}<div class="caja vacio2">{T`No hay nadie internado que pasar.`}</div>{/each}
  {/if}
</main>

<dialog bind:this={cierre} aria-labelledby="tCierre">
  <header><h2 id="tCierre">{T`Cerrar el pase`}</h2><button onclick={() => cierre.close()}>{T`Cerrar`}</button></header>
  <form onsubmit={cerrar}>
    {#if vistos < lista.length}<p class="nota">{T`${plural(lista.length - vistos, T`paciente no tiene`, T`pacientes no tienen`)} estado puesto. Puedes cerrarlo igual.`}</p>{/if}
    <label>{T`Entrega`}<input bind:value={entrega} maxlength="80" autocomplete="off"></label><label>{T`Recibe`}<input bind:value={recibe} maxlength="80" autocomplete="off"></label>
    <label>{T`Nota general`}<textarea rows="3" maxlength="2000" bind:value={nota}></textarea></label>
    <p class="suave">{T`Se guarda como está ahora, con ${plural(lista.length, T`paciente`, T`pacientes`)}. Se conservan los últimos ${GUARDIAS} pases.`}</p>
    <button class="principal">{T`Guardar pase`}</button>
  </form>
</dialog>

<style>
  .arriba{display:flex;flex-wrap:wrap;gap:10px;align-items:center;margin-bottom:12px}.arriba p{flex:1}.arriba select{width:auto}
  article{display:grid;grid-template-columns:minmax(190px,1fr) auto minmax(0,2.4fr);gap:8px 18px;align-items:start;padding:12px 16px;margin-bottom:8px}article.abierta{border-color:var(--palma)}
  .quien{display:grid;gap:1px;justify-items:start;text-align:left;padding:4px 8px;margin-left:-8px;color:var(--tinta)}.quien b{font-weight:650;overflow-wrap:anywhere}.quien small{color:var(--suave);font-size:13.5px}.quien .pastilla{margin-top:5px;font-size:12.5px}
  .segmento .grave[aria-pressed=true]{background:var(--muy);color:#fff}.segmento .vigilar[aria-pressed=true]{background:var(--larga);color:var(--en-larga)}.segmento .estable[aria-pressed=true]{background:var(--nivel)}
  .cuerpo2{display:grid;gap:7px;font-size:14.5px}.cuerpo2 textarea{min-height:38px;field-sizing:content}.cuerpo2 p{overflow-wrap:anywhere;white-space:pre-line}
  .alergia{color:var(--hibisco);font-weight:650}
  .tomas{display:flex;flex-wrap:wrap;gap:4px 18px}.tomas label{display:flex;gap:7px;align-items:center;cursor:pointer}.tomas b{font-variant-numeric:tabular-nums}
  .estado{border-radius:99px;padding:3px 13px;font-weight:600;font-size:14px;background:var(--nivel)}.estado.vigilar{background:var(--larga);color:var(--en-larga)}.estado.grave{background:var(--muy);color:#fff}
  .cabecera{display:flex;flex-wrap:wrap;gap:6px 28px;margin-bottom:8px}.nota2{flex-basis:100%;white-space:pre-line}
  form{display:grid;gap:12px}label{font-size:14px;font-weight:600}form input,form textarea{margin-top:3px;font-weight:400}form button{padding:11px}
  @media(max-width:1000px){article{grid-template-columns:1fr auto}.cuerpo2{grid-column:1/-1}}
</style>
