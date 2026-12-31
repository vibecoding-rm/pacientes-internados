<script>
  import { untrack, flushSync } from 'svelte';
  import Tratamientos from './Tratamientos.svelte';
  import Evolucion from './Evolucion.svelte';
  import { pendientesDe } from './clinica.ts';
  import { e, programa, avisar, cambiar, cambiarMeds, borradores, apuntar } from './almacen.svelte.js';
  import { tono, diasDe, restar, fechaCorta, plural, formatoCpf, cpfValido, digitos, revisar, partirMed, lineaMed, leerMed, separarFecha, revisarMed, cambiarLinea, camaBien, quienOcupa, fraseIngreso, cuando, sugerirFalta, verCama } from './logica.js';
  import { T, LOC } from './idioma.js';
  let { p, cerrar, ir, lugar, total, alta, quitar, reingreso, borrar, imprimir } = $props();
  let pestana = $state('resumen'), evo = $state(), versiones = $state(null);
  const PESTANAS = [['resumen', T`Resumen`], ['medicacion', T`Medicación`], ['evolucion', T`Evolución`], ['datos', T`Datos`]];
  const irA = x => flushSync(() => { pestana = x; });
  const EN = { falta: 'resumen', diagnostico: 'resumen', alergias: 'resumen' };
  const pendientes=$derived(pendientesDe(p));
  function resolver(i) {
    const falta=pendientes.filter((_,j)=>i!==j).join('; ');
    if(cambiar(p.id,{falta},T`Cambio guardado en ${p.nombre}`,{falta:p.falta})) v.falta=falta;
  }
  const campos = ['nombre', 'edad', 'cpf', 'direccion', 'cama', 'ingreso', 'diagnostico', 'falta', 'alergias', 'alta'], FECHAS = ['ingreso', 'alta'];
  /* Se crea de nuevo con cada paciente ({#key} en App), así nada pasa de uno a otro. */
  let v = $state(untrack(() => Object.fromEntries(campos.map(c => [c, String(p[c] ?? '')]))));
  let errores = $state({}), seguro = $state(false), errMed = $state(''), titulo, cajaMed, hoja;
  let med = $state(untrack(() => borradores().med?.[p.id] || '')), editando = $state(''), errLinea = $state({ clave: '', texto: '' });
  /* Solo se guarda lo que ella tocó: una casilla abierta sin escribir nunca pisa un cambio más nuevo. */
  const tocado = {};
  const n = $derived(diasDe(p, e.hoy)), fin = $derived(p.alta || e.hoy);
  const meds = $derived(partirMed(p.medicamento));
  const conMed = $derived(new Set(meds.map(m => m.fecha)));
  const fuera = $derived(meds.filter(m => m.fecha && revisarMed(m.fecha, p, e.hoy)).length);
  /* Línea de días: del ingreso a hoy; si es larga, los últimos 14. */
  const cuantos = $derived(Math.max(1, Math.min(n + 1, 14)));
  const linea = $derived(Array.from({ length: cuantos }, (_, i) => restar(fin, cuantos - 1 - i)));
  const conocidos = $derived([...new Set(e.datos.pacientes.flatMap(x => partirMed(x.medicamento).map(m => m.texto)))].sort((a, b) => a.localeCompare(b, 'es')).slice(0, 300));
  const leido = $derived(leerMed(med, p, e.hoy)), hayMed = $derived(!!separarFecha(med, e.hoy).texto);
  const ocupa = $derived(!p.alta && quienOcupa(e.datos.pacientes, v.cama, p.id));
  const notaCpf = $derived.by(() => {
    if (!v.cpf) return '';
    if (!cpfValido(v.cpf)) return T`Revisa el CPF: los números no cuadran.`;
    const o = e.datos.pacientes.find(x => x.id !== p.id && digitos(x.cpf) === digitos(v.cpf));
    return o ? T`Este CPF también está en la ficha de ${o.nombre}${o.alta ? T`, con alta el ` + fechaCorta(o.alta) : ''}.` : '';
  });
  function guardarCampo(c) {
    if (!tocado[c]) return true;
    v[c] = c === 'cama' ? camaBien(v[c]) : v[c].trim();
    errores[c] = revisar(c, v[c], p, e.hoy);
    if (errores[c]) return false;
    const nuevo = c === 'edad' && v[c] !== '' ? +v[c] : v[c];
    if (nuevo !== (p[c] ?? '') && !cambiar(p.id, { [c]: nuevo }, T`Cambio guardado en ${p.nombre}.`, { [c]: p[c] ?? '' })) return false;
    tocado[c] = false; return true;
  }
  /* Las fechas se guardan al salir de la casilla o con Enter: a medio escribir no son una fecha. */
  const atributos = c => ({ name: c, 'aria-invalid': !!errores[c], 'aria-describedby': errores[c] ? 'err-' + c : undefined, oninput: () => { tocado[c] = true; },
    ...(FECHAS.includes(c) ? { onblur: () => guardarCampo(c), onkeydown: x => { if (x.key === 'Enter') guardarCampo(c); } } : { onchange: () => guardarCampo(c) }) });
  const dePase = (campo, texto) => { const pase = $state.snapshot(p.pase) ?? { estado: '', nota: '' }; cambiar(p.id, { pase: { ...pase, ...campo } }, texto, { pase }); };
  function deLado(x) { const d = { ArrowLeft: -1, ArrowRight: 1 }[x.key]; if (!d) return; x.preventDefault(); const i = (PESTANAS.findIndex(([v]) => v === pestana) + d + 4) % 4; pestana = PESTANAS[i][0]; x.currentTarget.children[i].focus(); }
  const ver = el => { el?.focus(); el?.closest('label, form')?.scrollIntoView({ block: 'nearest' }); };

  function ponerMed(t) { med = t; errMed = ''; apuntar(b => { b.med ||= {}; if (t.trim()) b.med[p.id] = t; else delete b.med[p.id]; }); }
  function anotarMed() {
    const m = leerMed(med, p, e.hoy);
    errMed = m.error;
    if (m.error) { ver(cajaMed); return false; }
    const bien = cambiarMeds(p.id, t => [t, lineaMed(m.fecha, m.texto)].filter(Boolean).join('\n'), T`${m.texto} anotado a ${p.nombre}, ${cuando(m.fecha, e.hoy)}.`);
    if (bien) ponerMed('');
    return bien;
  }
  const poner = (m, fecha, texto) => cambiarMeds(p.id, t => cambiarLinea(t, m.linea, lineaMed(fecha, texto)), T`Medicamento corregido.`);
  function corregir(m, caja) {
    const x = separarFecha(caja.value, e.hoy), fecha = x.explicita ? x.fecha : m.fecha;
    const error = x.explicita && x.texto ? x.error || revisarMed(fecha, p, e.hoy) : '';
    errLinea = { clave: m.clave, texto: error };
    if (error) return;
    if (!x.texto || (x.texto === m.texto && fecha === m.fecha)) { caja.value = m.texto; return; }
    if (!poner(m, fecha, x.texto)) caja.value = m.texto;
  }
  function corregirFecha(m, f) {
    const error = f ? revisarMed(f, p, e.hoy) : '';
    errLinea = { clave: m.clave, texto: error };
    if (error) return;
    editando = '';
    if (f !== m.fecha) poner(m, f, m.texto);
  }
  const quitarMed = m => cambiarMeds(p.id, t => cambiarLinea(t, m.linea, null), T`${m.texto} se quitó de ${p.nombre}.`);
  function elegirDia(d) { irA('medicacion'); ponerMed((d === e.hoy ? '' : fechaCorta(d) + ' ') + separarFecha(med, e.hoy).texto); cajaMed.focus(); }
  function moverDia(x) {
    const paso = { ArrowLeft: -1, ArrowRight: 1 }[x.key]; if (!paso) return;
    x.preventDefault(); const b = [...x.currentTarget.children]; b[b.indexOf(document.activeElement) + paso]?.focus();
  }

  /* Guarda lo que quede a medias. Con Esc el medicamento sin anotar espera como borrador; si algo no es válido no se cierra.
     Devuelve false, o { anotado } con el medicamento que se anotó al salir. */
  export function salir(modo) { const r = guardarTodo(modo); if (r) cerrar(); return r; }
  function guardarTodo(modo) {
    const mal = campos.filter(c => (c !== 'alta' || p.alta) && !guardarCampo(c));
    if (mal.length) { irA(EN[mal[0]] ?? 'datos'); ver(hoja.querySelector(`[name="${mal[0]}"]`)); return false; }
    let anotado = '';
    if (!hayMed) { if (med) ponerMed(''); }
    else if (modo === 'esc') avisar(T`Quedó sin anotar: «${med.trim()}». Sigue escrito en la ficha de ${p.nombre}.`);
    else { const { texto } = leido; if (leido.error) irA('medicacion'); if (!anotarMed()) return false; anotado = texto; }
    if (!evo.salir(modo)) { irA('evolucion'); return false; }
    return { anotado };
  }
  function alCerrarPagina() { for (const c of campos) if (tocado[c] && !FECHAS.includes(c) && !revisar(c, v[c].trim(), p, e.hoy)) guardarCampo(c); }
  $effect(() => { titulo.focus(); });
  /* Tras «Deshacer» u otra ventana, la ficha muestra lo que quedó guardado. */
  $effect(() => { for (const c of campos) { const s = String(p[c] ?? ''); untrack(() => { if (!tocado[c]) { v[c] = s; errores[c] = ''; } }); } });
</script>

<svelte:window onpagehide={alCerrarPagina} />
{#snippet err(c)}{#if errores[c]}<span class="error" id={'err-' + c}>{errores[c]}</span>{/if}{/snippet}

<aside aria-label={T`Ficha de ` + p.nombre} bind:this={hoja}>
  <header class={p.alta ? '' : tono(n, e.datos.umbral)}>
    <div class="barra">
      {#if total > 1 && lugar}<button aria-label={T`Paciente anterior`} onclick={() => ir(-1)}>‹</button><span>{T`${lugar} de ${total}`}</span><button aria-label={T`Paciente siguiente`} onclick={() => ir(1)}>›</button>{/if}
      <button class="cerrar" onclick={() => { if (guardarTodo()) imprimir('paciente:' + p.id); }}>{T`Informe`}</button>
      <button onclick={() => salir()}>{T`Cerrar`}</button>
    </div>
    <div class="quien">
      <div class="dias"><b>{n}</b>{n === 1 ? T`día` : T`días`}</div>
      <div><h2 tabindex="-1" bind:this={titulo}>{p.nombre}</h2>
        <p>{[verCama(p.cama), p.edad === '' ? '' : plural(p.edad, T`año`, T`años`)].filter(Boolean).join(', ') || T`Sin cama anotada`}</p></div>
    </div>
    <!-- svelte-ignore a11y_interactive_supports_focus -->
    <div class="linea" role="toolbar" aria-label={T`Días de internación: elige uno para anotar un medicamento de ese día`} onkeydown={moverDia}>
      {#each linea as d, i (d)}<button class:con={conMed.has(d)} class:hoy={d === e.hoy} tabindex={i === linea.length - 1 ? 0 : -1} title={fechaCorta(d) + (conMed.has(d) ? T`, con medicamento` : '')} aria-label={fechaCorta(d) + (conMed.has(d) ? T`, con medicamento anotado` : '')} onclick={() => elegirDia(d)}></button>{/each}
    </div>
    <div class="extremos"><span>{n > 13 ? T`Últimos 14 días` : T`Ingresó el ` + fechaCorta(p.ingreso)}</span><span>{p.alta ? T`Alta el ` + fechaCorta(p.alta) : T`Hoy`}</span></div>
  </header>

  <div class="pestanas" role="tablist" tabindex="-1" aria-label={T`Partes de la ficha`} onkeydown={deLado}>{#each PESTANAS as [x, t]}<button role="tab" id={'p-' + x} aria-controls={'c-' + x} aria-selected={pestana === x} tabindex={pestana === x ? 0 : -1} onclick={() => { pestana = x; }}>{t}</button>{/each}</div>
  <div class="cuerpo" role="tabpanel" id="c-resumen" aria-labelledby="p-resumen" hidden={pestana !== 'resumen'}>
    {#if !p.alta}<section class="falta" aria-label={T`Para darle el alta`}>
      <div class="campos"><label class="c6">{T`¿Qué falta para que salga?`}<input maxlength="120" autocomplete="off" list="ideas" placeholder={T`Por ejemplo, resultado de análisis`} bind:value={v.falta} {...atributos('falta')}></label></div>
      {#if p.falta}<button onclick={() => cambiar(p.id, { falta: '' }, T`Ya no falta: ${p.falta}.`, { falta: p.falta })}>{T`Ya está`}</button>{/if}
      <datalist id="ideas">{#each sugerirFalta(e.datos.pacientes) as c}<option value={c}></option>{/each}</datalist>
    </section>{/if}
    {#if !p.alta}
      <small class="suave">{T`Separa los pendientes con punto y coma.`}</small>
      {#each pendientes as texto,i (i+texto)}
        <label class="pendiente"><input type="checkbox" onchange={()=>resolver(i)}/> {texto}</label>
      {/each}
    {/if}
    <section class="campos">
      <label class="c6">{T`Diagnóstico`}<textarea rows="1" maxlength="3000" bind:value={v.diagnostico} {...atributos('diagnostico')}></textarea></label>
      <label class="c6">{T`Alergias`}<input maxlength="300" autocomplete="off" placeholder={T`Ninguna anotada`} class:hay={!!p.alergias} bind:value={v.alergias} {...atributos('alergias')}></label>
    </section>

    {#if !p.alta}<section aria-labelledby="tPase"><h3 id="tPase">{T`Para el pase de guardia`}</h3>
      <div class="segmento" role="group" aria-label={T`Estado de ` + p.nombre}>{#each [['estable', T`Estable`], ['vigilar', T`Vigilar`], ['grave', T`Grave`]] as [x, t]}<button aria-pressed={p.pase?.estado === x} onclick={() => dePase({ estado: p.pase?.estado === x ? '' : x }, p.pase?.estado === x ? T`${p.nombre} queda sin estado.` : T`${p.nombre}: ${t.toLowerCase()}.`)}>{t}</button>{/each}</div>
      <textarea class="notaPase" rows="1" maxlength="1500" value={p.pase?.nota ?? ''} placeholder={T`Qué debe saber quien recibe`} aria-label={T`Nota para el pase de ` + p.nombre} onchange={x => dePase({ nota: x.currentTarget.value.trim() }, T`Nota del pase guardada.`)}></textarea></section>{/if}
    {#if cpfValido(p.cpf) && digitos(p.cpf).length===11}
      <details><summary>{T`Internaciones con el mismo CPF`}</summary>
        {#each e.datos.pacientes.filter(q=>digitos(q.cpf)===digitos(p.cpf)).sort((a,b)=>b.ingreso.localeCompare(a.ingreso)) as q}
          <p>{fechaCorta(q.ingreso)} – {q.alta ? fechaCorta(q.alta) : T`Hoy`}{q.diagnostico ? ', ' + q.diagnostico : ''}</p>
        {/each}
      </details>
    {/if}
  </div>
  <div class="cuerpo" role="tabpanel" id="c-medicacion" aria-labelledby="p-medicacion" hidden={pestana !== 'medicacion'}>
    <Tratamientos {p} />
    <section aria-labelledby="tMed">
      <h3 id="tMed">{T`Medicamentos dados`}</h3>
      <form onsubmit={x => { x.preventDefault(); anotarMed(); }}>
        <input id="med" list="conocidos" bind:this={cajaMed} value={med} oninput={x => ponerMed(x.currentTarget.value)} maxlength="300" autocomplete="off" placeholder={T`¿Qué se le dio?`} aria-label={T`Medicamento que se le dio`} aria-invalid={!!errMed} aria-describedby="ayudaMed">
        <button class="principal">{T`Anotar`}</button>
        <datalist id="conocidos">{#each conocidos as c}<option value={c}></option>{/each}</datalist>
      </form>
      <p id="ayudaMed" class={errMed ? 'error' : 'suave'}>{errMed || (hayMed ? leido.error || T`Se anotará con fecha de ${cuando(leido.fecha, e.hoy)}.` : p.alta ? T`Empieza por la fecha: ${fechaCorta(p.alta)} dipirona.` : T`Se anota con fecha de hoy. Para otro día: ayer, 28/12, o pulsa ese día arriba.`)}</p>
      {#if fuera}<p class="nota">{T`${plural(fuera, T`medicamento queda`, T`medicamentos quedan`)} fuera de la internación. Revisa ${fuera === 1 ? T`su fecha` : T`sus fechas`}.`}</p>{/if}
      {#if meds.length}<ul>
        {#each meds as m, k (m.clave)}
          <li>
            {#if editando === m.clave}
              <!-- svelte-ignore a11y_autofocus -->
              <input class="fecha" type="date" autofocus value={m.fecha} max={fin} aria-label={T`Fecha de ` + m.texto} onblur={x => corregirFecha(m, x.currentTarget.value)} onkeydown={x => { if (x.key === 'Enter') x.currentTarget.blur(); }}>
            {:else}<button class="dia" class:repe={k > 0 && meds[k - 1].fecha === m.fecha} title={T`Cambiar la fecha`} aria-label={T`Cambiar la fecha de ${m.texto}: ${m.fecha ? fechaCorta(m.fecha) : T`sin fecha`}`} onclick={() => { editando = m.clave; }}>{m.fecha === e.hoy ? T`Hoy` : m.fecha ? fechaCorta(m.fecha).slice(0, 5) : T`Sin fecha`}</button>{/if}
            <input value={m.texto} maxlength="300" aria-label={T`Medicamento, ${m.fecha ? fechaCorta(m.fecha) : T`sin fecha`}`} onchange={x => corregir(m, x.currentTarget)}>
            <button aria-label={T`Quitar ` + m.texto} onclick={() => quitarMed(m)}>{T`Quitar`}</button>
            {#if errLinea.clave === m.clave && errLinea.texto}<p class="error" role="alert">{errLinea.texto}</p>{/if}
          </li>
        {/each}
      </ul>{/if}
    </section>

  </div>
  <div class="cuerpo" role="tabpanel" id="c-evolucion" aria-labelledby="p-evolucion" hidden={pestana !== 'evolucion'}><Evolucion {p} bind:this={evo} /></div>
  <div class="cuerpo" role="tabpanel" id="c-datos" aria-labelledby="p-datos" hidden={pestana !== 'datos'}>
    <section class="campos" aria-label={T`Datos del paciente`}>
      <label class="c4">{T`Nombre`}<input maxlength="150" autocomplete="off" bind:value={v.nombre} {...atributos('nombre')}>{@render err('nombre')}</label>
      <label class="c2">{T`Edad`}<input inputmode="numeric" maxlength="3" autocomplete="off" bind:value={v.edad} {...atributos('edad')}>{@render err('edad')}</label>
      <label class={p.alta ? 'c3' : 'c6'}>{T`Fecha de internación`}<input type="date" max={e.hoy} bind:value={v.ingreso} {...atributos('ingreso')}>{@render err('ingreso')}</label>
      {#if p.alta}<label class="c3">{T`Fecha de alta`}<input type="date" max={e.hoy} bind:value={v.alta} {...atributos('alta')}>{@render err('alta')}</label>
      {:else if !revisar('ingreso', v.ingreso, p, e.hoy)}<p class="c6 frase">{fraseIngreso(v.ingreso, e.hoy)}</p>{/if}
      <label class="c3">{T`Cama o sector`}<input maxlength="60" autocomplete="off" bind:value={v.cama} {...atributos('cama')}></label>
      <label class="c3">CPF<input inputmode="numeric" maxlength="14" autocomplete="off" bind:value={v.cpf} {...atributos('cpf')} oninput={() => { tocado.cpf = true; v.cpf = formatoCpf(v.cpf); }}></label>
      {#if ocupa}<p class="c6 nota">{T`«${camaBien(v.cama)}» ya la tiene ${ocupa.nombre}.`}</p>{/if}
      {#if notaCpf}<p class="c6 nota">{notaCpf}</p>{/if}
      <label class="c6">{T`Dirección`}<input maxlength="300" autocomplete="off" bind:value={v.direccion} {...atributos('direccion')}></label>
    </section>
    {#if programa}
      <details ontoggle={x => { if (x.currentTarget.open) versiones = programa.historial(p.id); }}><summary>{T`Versiones anteriores (últimas 30)`}</summary>
        {#each versiones ?? [] as h}
          <details><summary>{new Date(h.cuando).toLocaleString(LOC(), { dateStyle: 'short', timeStyle: 'short' })}</summary>
            <p>{[h.previa.nombre, verCama(h.previa.cama), fechaCorta(h.previa.ingreso) + (h.previa.alta ? ' – ' + fechaCorta(h.previa.alta) : '')].filter(Boolean).join(', ')}</p>
            {#each [h.previa.direccion && T`Dirección` + ': ' + h.previa.direccion, h.previa.diagnostico, h.previa.falta && T`Falta: ` + h.previa.falta, h.previa.medicamento].filter(Boolean) as x}<p class="previa">{x}</p>{/each}
          </details>
        {:else}<p>{T`Todavía no se ha cambiado nada.`}</p>{/each}
      </details>
    {/if}
    <div class="final"><span class="suave">{T`Se guarda al salir de cada casilla.`}</span>
      {#if seguro}<button onclick={() => { seguro = false; }}>{T`No`}</button><button class="borrar si" onclick={() => borrar(p)}>{T`Sí, borrar`}</button>
      {:else}<button class="borrar" onclick={() => { seguro = true; }}>{T`Borrar paciente`}</button>{/if}</div>
  </div>

  <footer>
    {#if p.alta}<button class="principal" onclick={() => reingreso(p)}>{T`Anotar reingreso`}</button><button onclick={() => quitar(p)}>{T`Quitar alta`}</button><p class="suave">{T`Quitar alta es solo si fue un error.`}</p>
    {:else}
      <button class:principal={!p.listo} onclick={() => cambiar(p.id, { listo: !p.listo }, p.listo ? T`${p.nombre} vuelve a la pizarra.` : T`${p.nombre} puede salir.`, { listo: !!p.listo })}>{p.listo ? T`Todavía no puede salir` : T`Puede salir`}</button>
      <button class:principal={p.listo} onclick={() => alta(p)}>{T`Dar alta hoy`}</button>
    {/if}
  </footer>
</aside>

<style>
  aside{width:430px;flex:none;background:var(--hoja);display:flex;flex-direction:column;min-height:0;border-left:1px solid var(--linea)}
  header{background:var(--nivel);padding:11px 18px 10px;flex:none}
  header.largo{background:var(--larga);color:var(--en-larga)}header.muy{background:var(--muy);color:#fff}
  .barra{display:flex;align-items:center;gap:8px;font-size:14.5px}
  .barra button{background:transparent;color:inherit;border-color:currentColor;padding:2px 11px}.barra button:hover{background:#ffffff2e}.barra .cerrar{margin-left:auto}
  .quien{display:flex;gap:16px;align-items:center;margin:6px 0 8px}.quien>div:last-child{min-width:0}
  .dias{text-align:center;line-height:1;font-size:16px}.dias b{display:block;font-size:48px;font-weight:600;line-height:.95}
  h2{font-size:24px;overflow-wrap:anywhere;outline:none;box-shadow:none}
  .linea{display:flex;gap:2px}
  .linea button{flex:1;max-width:44px;height:28px;padding:0;border:1px solid currentColor;border-radius:4px;background:color-mix(in srgb,currentColor 12%,transparent);position:relative}
  .linea button:hover{background:color-mix(in srgb,currentColor 40%,transparent)}
  .linea .hoy{box-shadow:inset 0 0 0 2px currentColor}
  .linea .con::after{content:"";position:absolute;left:50%;top:50%;width:10px;height:10px;margin:-5px;border-radius:50%;background:currentColor}
  .extremos{display:flex;justify-content:space-between;font-size:14px;margin-top:4px}
  .pestanas{flex:none;display:flex;gap:2px;padding:6px 14px 0;border-bottom:1px solid var(--linea)}.pestanas button{position:relative;border:0;background:transparent;color:var(--suave);border-radius:8px 8px 0 0;padding:8px 11px 10px;font-size:14.5px;font-weight:550}.pestanas button:hover{color:var(--tinta)}.pestanas [aria-selected=true]{color:var(--tinta);font-weight:650}.pestanas [aria-selected=true]::after{content:"";position:absolute;left:9px;right:9px;bottom:-1px;height:3px;border-radius:3px 3px 0 0;background:var(--palma)}
  .pendiente{display:flex;align-items:center;gap:9px;cursor:pointer}details{color:var(--suave)}summary{cursor:pointer;font-weight:600;font-size:14.5px}.previa{white-space:pre-line;font-size:14.5px}.hay{border-color:var(--hibisco);color:var(--hibisco);font-weight:650!important}.notaPase{margin-top:8px;min-height:38px;field-sizing:content}
  .cuerpo{flex:1;min-height:0;overflow:auto;padding:10px 18px 14px;display:grid;gap:13px;align-content:start}
  .falta{display:flex;gap:8px;align-items:flex-end}.falta .campos{flex:1}.falta button{padding:6px 12px;font-weight:600}
  h3{margin:0 0 2px;font-size:15px;font-weight:600}
  form{display:flex;gap:8px}form input{flex:1;min-width:0;font-size:17px;padding-block:5px}
  #ayudaMed{font-size:14px;margin-top:4px}
  ul{list-style:none;margin:6px 0 0;padding:0}
  li{display:grid;grid-template-columns:auto 1fr auto;align-items:baseline;gap:4px;border-top:1px solid var(--linea)}li .error{grid-column:1/-1;font-size:14px;padding-bottom:5px}
  li .dia{min-width:74px;text-align:left;font-weight:600;font-size:15px;color:var(--tinta);padding:4px 6px}li .dia.repe{color:var(--suave);font-weight:400}
  li .fecha{width:148px;padding:4px 6px}
  li input{border-color:transparent;background:transparent;padding:6px 8px;min-width:0}li input:hover,li .fecha{border-color:var(--borde)}
  li button{border-color:transparent;background:transparent;color:var(--suave);font-size:14px;padding:4px 8px}li button:hover{color:var(--hibisco);border-color:var(--hibisco)}li .dia:hover{color:var(--tinta);border-color:var(--borde)}
  .final{display:flex;align-items:center;gap:8px;font-size:14.5px}.final span{margin-right:auto}
  .borrar{color:var(--hibisco);border-color:transparent;padding:5px 9px}.borrar:hover,.borrar.si{border-color:var(--hibisco)}
  footer{flex:none;display:flex;flex-wrap:wrap;gap:4px 8px;padding:11px 18px;border-top:1px solid var(--linea)}footer button{flex:1}footer p{flex-basis:100%;text-align:center;font-size:14px}
  @media(prefers-reduced-motion:no-preference){aside{animation:llega .24s var(--curva)}@keyframes llega{from{opacity:0;transform:translateX(26px)}}}
  @media(max-width:760px){aside{position:fixed;inset:env(titlebar-area-height,0) 0 0;width:auto;z-index:4}}
  @media(max-height:480px){aside{overflow:auto}.cuerpo{flex:none;overflow:visible}}
</style>
