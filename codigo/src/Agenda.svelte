<script>
  import { e, cambiarLista } from './almacen.svelte.js';
  import { semanas, otroMes, citasDe, nuevoId } from './clinica.ts';
  import { diasEntre, verCama, paraLista } from './logica.js';
  import { T, LOC } from './idioma.js';
  let { abrir, inicial = '' } = $props();
  let dia = $state(e.hoy), mes = $state(e.hoy.slice(0, 7)), falla = $state(''), caja = $state();
  const TIPOS = [['examen', T`Examen`], ['consulta', T`Consulta`], ['procedimiento', T`Procedimiento`], ['familia', T`Familia`], ['alta', T`Alta prevista`], ['otro', T`Otro`]], tipo = Object.fromEntries(TIPOS);
  const vacia = () => ({ titulo: '', hora: '', tipo: 'examen', paciente: inicial });
  let n = $state(vacia());
  const agenda = $derived(e.datos.agenda ?? []), porDia = $derived.by(() => { const m = {}; for (const c of agenda) (m[c.fecha] ||= []).push(c); return m; });
  const filas = $derived(semanas(mes)), hoyDia = $derived(citasDe(agenda, dia)), quien = $derived(new Map(e.datos.pacientes.map(p => [p.id, p]))), dentro = $derived(paraLista(e.datos.pacientes, e.hoy).dentro);
  const atrasadas = $derived(agenda.filter(c => !c.hecho && c.fecha < e.hoy).sort((a, b) => b.fecha.localeCompare(a.fecha)));
  const decir = (f, o) => { const t = new Date(f + 'T00:00:00Z').toLocaleDateString(LOC(), { ...o, timeZone: 'UTC' }); return t[0].toUpperCase() + t.slice(1); };
  const nombres = $derived(filas[0].map(d => decir(d, { weekday: 'short' }).replace('.', '')));
  const ver = f => { dia = f; mes = f.slice(0, 7); falla = ''; };
  function anotar(x) {
    x.preventDefault();
    const titulo = n.titulo.trim() || (n.tipo !== 'otro' && n.paciente ? tipo[n.tipo] : '');
    if (!titulo) { falla = T`Escribe qué hay que hacer.`; caja.focus(); return; }
    if (cambiarLista('agenda', l => [...l, { id: nuevoId(), fecha: dia, hora: n.hora, tipo: n.tipo, titulo, paciente: n.paciente, hecho: false }], T`${titulo}, anotado para el ${decir(dia, { day: 'numeric', month: 'long' }).toLowerCase()}.`)) { n = { ...vacia(), tipo: n.tipo }; falla = ''; caja.focus(); }
  }
  const marcar = (c, hecho) => cambiarLista('agenda', l => l.map(y => y.id === c.id ? { ...y, hecho } : y), hecho ? T`Hecho: ${c.titulo}.` : T`Vuelve a estar pendiente: ${c.titulo}.`);
  const quitar = c => cambiarLista('agenda', l => l.filter(y => y.id !== c.id), T`${c.titulo} se quitó de la agenda.`);
  const pasar = c => { if (cambiarLista('agenda', l => l.map(y => y.id === c.id ? { ...y, fecha: e.hoy } : y), T`${c.titulo} pasa a hoy.`)) ver(e.hoy); };
  function mover(x) {
    const p = { ArrowLeft: 1, ArrowRight: -1, ArrowUp: 7, ArrowDown: -7 }[x.key]; if (!p) return; x.preventDefault();
    const d = new Date(Date.parse(dia + 'T00:00:00Z') - p * 864e5).toISOString().slice(0, 10); ver(d); setTimeout(() => document.querySelector(`[data-dia="${d}"]`)?.focus());
  }
</script>

<main class="pagina" aria-label={T`Agenda`}>
  <section class="caja calendario" aria-label={T`Calendario`}>
    <header><h2 aria-live="polite">{decir(mes + '-01', { month: 'long', year: 'numeric' })}</h2><button class="plano" aria-label={T`Mes anterior`} onclick={() => { mes = otroMes(mes, -1); }}>‹</button><button onclick={() => ver(e.hoy)}>{T`Hoy`}</button><button class="plano" aria-label={T`Mes siguiente`} onclick={() => { mes = otroMes(mes, 1); }}>›</button></header>
    <div class="semana" aria-hidden="true">{#each nombres as d}<span>{d}</span>{/each}</div>
    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <div class="dias" onkeydown={mover}>
      {#each filas as f}{#each f as d (d)}{@const l = porDia[d] ?? []}
        <button data-dia={d} class:otro={d.slice(0, 7) !== mes} class:hoy={d === e.hoy} aria-pressed={d === dia} tabindex={d === dia || (dia.slice(0, 7) !== mes && d === mes + '-01') ? 0 : -1} aria-label={decir(d, { weekday: 'long', day: 'numeric', month: 'long' }) + (l.length ? ', ' + T`${l.length} en la agenda` : '')} onclick={() => ver(d)}>
          <b>{+d.slice(8)}</b>{#each citasDe(l, d).slice(0, 2) as c (c.id)}<span class:hecho={c.hecho} class={c.tipo}>{c.hora} {c.titulo}</span>{/each}{#if l.length > 2}<small>{T`${l.length - 2} más`}</small>{/if}
        </button>{/each}{/each}
    </div>
  </section>
  <section class="caja dia" aria-label={T`Lo de este día`}>
    <header><h2>{decir(dia, { weekday: 'long', day: 'numeric', month: 'long' })}</h2><span class="suave">{({ 0: T`hoy`, 1: T`mañana`, '-1': T`ayer` })[diasEntre(e.hoy, dia)] ?? ''}</span></header>
    <form onsubmit={anotar}>
      <input class="todo2" bind:this={caja} bind:value={n.titulo} maxlength="120" autocomplete="off" placeholder={T`¿Qué hay que hacer?`} aria-label={T`¿Qué hay que hacer?`} aria-invalid={!!falla}>
      <select bind:value={n.tipo} aria-label={T`Tipo`}>{#each TIPOS as [v, t]}<option value={v}>{t}</option>{/each}</select>
      <input type="time" bind:value={n.hora} aria-label={T`Hora`}>
      <select class="todo2" bind:value={n.paciente} aria-label={T`Paciente`}><option value="">{T`Sin paciente`}</option>{#each dentro as p (p.id)}<option value={p.id}>{[p.nombre, verCama(p.cama)].filter(Boolean).join(', ')}</option>{/each}</select>
      <button class="principal todo2">{T`Anotar en este día`}</button>
      {#if falla}<p class="error todo2" role="alert">{falla}</p>{/if}
    </form>
    <ul>{#each hoyDia as c (c.id)}
      <li class:hecho={c.hecho}><input type="checkbox" checked={c.hecho} onchange={x => { const si = x.currentTarget.checked; if (!marcar(c, si)) x.currentTarget.checked = !si; }} aria-label={T`Hecho: ` + c.titulo}><time>{c.hora}</time>
        <div><b>{c.titulo}</b><small>{tipo[c.tipo] ?? ''}{#if quien.has(c.paciente)}, <button class="enlace" onclick={() => abrir(c.paciente)}>{quien.get(c.paciente).nombre}</button>{/if}</small></div><button class="plano" onclick={() => quitar(c)} aria-label={T`Quitar ` + c.titulo}>{T`Quitar`}</button></li>
    {:else}<li class="vacio2">{T`Nada anotado para este día.`}</li>{/each}</ul>
    {#if atrasadas.length}<h3>{T`Quedó sin hacer`}</h3><ul>{#each atrasadas.slice(0, 8) as c (c.id)}<li><input type="checkbox" onchange={x => { if (!marcar(c, true)) x.currentTarget.checked = false; }} aria-label={T`Hecho: ` + c.titulo}><time>{c.fecha.slice(8)}/{c.fecha.slice(5, 7)}</time><div><b>{c.titulo}</b><small>{quien.get(c.paciente)?.nombre ?? tipo[c.tipo] ?? ''}</small></div><button class="plano" onclick={() => pasar(c)}>{T`Pasar a hoy`}</button></li>{/each}</ul>{/if}
  </section>
</main>

<style>
  main{display:grid;grid-template-columns:minmax(0,1fr) 370px;gap:14px;align-items:start}
  header{display:flex;align-items:center;gap:6px;margin-bottom:10px}header h2{margin-right:auto;font-size:19px!important}header button{padding:5px 12px}
  .semana,.dias{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:4px}.semana span{font-size:13px;color:var(--suave);padding:2px 8px}
  .dias button{display:flex;flex-direction:column;align-items:stretch;gap:2px;height:clamp(70px,12.2vh,118px);padding:6px;border-color:var(--linea);text-align:left;overflow:hidden;font-size:12.5px}
  .dias b{font-size:14px;font-weight:600;line-height:24px;width:24px;text-align:center;border-radius:99px}.dias .hoy b{background:var(--palma);color:var(--en-palma)}.dias .otro{background:transparent;color:var(--suave)}
  .dias [aria-pressed=true]{border-color:var(--palma);box-shadow:inset 0 0 0 1px var(--palma)}
  .dias span{border-radius:5px;padding:0 5px;line-height:18px;background:var(--salen);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:none;color:var(--tinta)}.dias .alta{background:var(--nivel);font-weight:600}.dias small{color:var(--suave)}
  .hecho{opacity:.6}.hecho b{text-decoration:line-through}
  form{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:12px}.todo2{grid-column:1/-1}
  ul{list-style:none;margin:0;padding:0}li{display:flex;gap:10px;align-items:center;border-top:1px solid var(--linea);padding:8px 0}li.vacio2{display:block;padding:20px}time{font-variant-numeric:tabular-nums;font-size:14px;font-weight:600;min-width:40px}
  li div{flex:1;min-width:0}li b{display:block;font-weight:600;overflow-wrap:anywhere;line-height:1.3}li small{color:var(--suave);font-size:13.5px}li .plano{font-size:13.5px;padding:4px 8px}.enlace{border:0;background:none;padding:0;text-decoration:underline;color:inherit}
  h3{font-size:15px;margin:16px 0 6px}
  @media(max-width:1100px){main{grid-template-columns:1fr}}
</style>
