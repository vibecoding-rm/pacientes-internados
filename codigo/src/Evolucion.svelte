<script>
  import { untrack } from 'svelte';
  import { e, cambiar, borradores, apuntar, avisar } from './almacen.svelte.js';
  import { nuevoId } from './clinica.ts';
  import { fechaCorta } from './logica.js';
  import { T } from './idioma.js';
  let { p } = $props();
  const vacia = () => ({ texto: '', ta: '', fc: '', temp: '', sat: '' });
  const SIGNOS = [['ta', T`Presión`, '120/80'], ['fc', T`Pulso`, '72'], ['temp', T`Temp.`, '36,5'], ['sat', T`Saturación`, '98']];
  let n = $state(untrack(() => ({ ...vacia(), ...borradores().evo?.[p.id] }))), editando = $state('');
  const lleno = $derived(Object.values(n).some(x => String(x).trim())), lista = $derived([...(p.evoluciones ?? [])].sort((a, b) => b.cuando.localeCompare(a.cuando)));
  const apunta = () => { const x = $state.snapshot(n), hay = lleno; apuntar(b => { b.evo ||= {}; if (hay) b.evo[p.id] = x; else delete b.evo[p.id]; }); };
  const poner = (fn, texto) => { const antes = $state.snapshot(p.evoluciones) ?? []; return cambiar(p.id, { evoluciones: fn(structuredClone(antes)) }, texto, { evoluciones: antes }); };
  function guardar() {
    if (!lleno) return true;
    const x = { id: nuevoId(), cuando: e.ahora, texto: n.texto.trim() }; for (const [c] of SIGNOS) if (n[c].trim()) x[c] = n[c].trim();
    if (!poner(l => [...l, x], T`Evolución de ${p.nombre} guardada.`)) return false;
    n = vacia(); apunta(); return true;
  }
  const quitar = x => poner(l => l.filter(y => y.id !== x.id), T`Se quitó la nota de las ${x.cuando.slice(11)}.`);
  function corregir(x, texto) { editando = ''; if (texto.trim() && texto.trim() !== x.texto) poner(l => l.map(y => y.id === x.id ? { ...y, texto: texto.trim() } : y), T`Nota corregida.`); }
  /* Al cambiar de paciente la nota se guarda; con Esc espera como borrador. */
  export function salir(modo) { if (!lleno) return true; if (modo === 'esc') { avisar(T`La evolución de ${p.nombre} quedó sin guardar. Sigue escrita en su ficha.`); return true; } return guardar(); }
  export const pendiente = () => lleno;
</script>

<section aria-labelledby="tEvo">
  <h3 id="tEvo">{T`Evolución`}</h3>
  <form onsubmit={x => { x.preventDefault(); guardar(); }}>
    <textarea rows="2" maxlength="5000" bind:value={n.texto} oninput={apunta} placeholder={T`Cómo está hoy, qué cambió`} aria-label={T`Nota de evolución`}></textarea>
    <div class="signos">{#each SIGNOS as [c, t, ej]}<label>{t}<input maxlength="12" autocomplete="off" placeholder={ej} bind:value={n[c]} oninput={apunta}></label>{/each}</div>
    <button class="principal" disabled={!lleno}>{T`Guardar evolución`}</button>
  </form>
  <ol>{#each lista as x (x.id)}
    <li><time>{x.cuando.slice(0, 10) === e.hoy ? T`Hoy` : fechaCorta(x.cuando.slice(0, 10))} {x.cuando.slice(11)}</time>
      {#if SIGNOS.some(([c]) => x[c])}<p class="medidas">{#each SIGNOS as [c, t]}{#if x[c]}<span><small>{t}</small> {x[c]}</span>{/if}{/each}</p>{/if}
      {#if editando === x.id}<!-- svelte-ignore a11y_autofocus --><textarea autofocus rows="3" maxlength="5000" value={x.texto} aria-label={T`Corregir la nota`} onblur={z => corregir(x, z.currentTarget.value)}></textarea>{:else if x.texto}<p class="texto">{x.texto}</p>{/if}
      <div class="mas"><button class="plano" onclick={() => { editando = x.id; }}>{T`Corregir`}</button><button class="plano" onclick={() => quitar(x)}>{T`Quitar`}</button></div></li>
  {:else}<li class="suave nada">{T`Todavía no hay notas.`}</li>{/each}</ol>
</section>

<style>
  h3{font-size:15.5px;margin-bottom:6px}form{display:grid;gap:8px}form textarea{field-sizing:content;max-height:220px}.signos{display:grid;grid-template-columns:repeat(4,1fr);gap:7px}label{font-size:13.5px;font-weight:600}label input{margin-top:2px;padding:6px 8px;font-weight:400}
  ol{list-style:none;margin:16px 0 0;padding:0 0 0 16px;border-left:2px solid var(--linea)}li{position:relative;padding-bottom:14px}li:not(.nada)::before{content:"";position:absolute;left:-22px;top:6px;width:10px;height:10px;border-radius:99px;background:var(--barra);box-shadow:0 0 0 3px var(--hoja)}
  time{font-size:13.5px;font-weight:600;color:var(--suave);font-variant-numeric:tabular-nums}.texto{white-space:pre-line;overflow-wrap:anywhere}.medidas{display:flex;flex-wrap:wrap;gap:4px 14px;font-weight:600}.medidas small{font-weight:400;color:var(--suave)}
  .mas{margin-left:-9px}.mas button{font-size:13.5px;padding:3px 9px}
</style>
