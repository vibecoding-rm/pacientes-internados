<script>
  import { tick, untrack, flushSync } from 'svelte';
  import { flip } from 'svelte/animate';
  import { crossfade, fly, fade } from 'svelte/transition';
  import { e, programa, iniciar, intentar, avisar, cambiar, crear, borrarPaciente, borradores, apuntar, pausar, contar, reconectar } from './almacen.svelte.js';
  import { tono, diasDe, diasEntre, enDias, plural, normal, buscador, camaBien, fechaCorta } from './logica.js';
  import Ficha from './Ficha.svelte';
  import Bienvenida from './Bienvenida.svelte';
  import Altas from './Altas.svelte';
  import Exportar from './Exportar.svelte';
  import Hoja from './Hoja.svelte';
  import Copias from './Copias.svelte';
  import Nuevo from './Nuevo.svelte';
  iniciar();
  const MS = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 260;
  const [enviar, recibir] = crossfade({ duration: MS, fallback: n => fade(n, { duration: MS }) });
  function leerBorrador() { const b = limpio(), g = borradores().nuevo; if (g) for (const c in b) if (typeof g[c] === 'string') b[c] = g[c]; return b; }
  const limpio = () => ({ dia: e.hoy, nombre: '', edad: '', ingreso: e.hoy, cama: '', cpf: '', diagnostico: '', medicamento: '' });
  let borrador = $state(leerBorrador()), nota = $state(''), fija = $state.raw(null), anotando = $state(false), ultimo = $state(''), busca = $state(''), verAltas = $state(false), abierto = $state(null), encima = $state(''), nuevo = $state('');
  let exportar = $state();
  let hora = $state(new Date().getHours()), ficha = $state(), boton = $state(), copias = $state(), tema = $state('dia');
  try { tema = localStorage.getItem('pacientes-tema') || 'dia'; } catch { /* sin preferencia */ }
  $effect(() => { document.documentElement.dataset.tema = tema; try { localStorage.setItem('pacientes-tema', tema); } catch { /* solo esta visita */ } });
  $effect(() => { const t = setInterval(() => { hora = new Date().getHours(); }, 60000); return () => clearInterval(t); });

  const saludo = $derived((hora >= 5 && hora < 12 ? 'Buenos días' : hora >= 12 && hora < 19 ? 'Buenas tardes' : 'Buenas noches') + ', Yaydeling');
  const noche = $derived(hora >= 19 || hora < 5);
  const u = $derived(e.datos.umbral);
  const dentro = $derived(e.datos.pacientes.filter(p => !p.alta));
  const largos = $derived(dentro.filter(p => diasDe(p, e.hoy) >= u).length);
  const vacia = $derived(!dentro.length && !verAltas && !e.roto);
  const orden = (a, b) => diasDe(b, e.hoy) - diasDe(a, e.hoy) || a.nombre.localeCompare(b.nombre, 'es');
  const coincide = $derived(buscador(busca));
  const visibles = $derived(dentro.filter(coincide).sort(orden));
  const salen = $derived(visibles.filter(p => p.listo)), siguen = $derived(visibles.filter(p => !p.listo));
  /* La pizarra en franjas de tiempo, según el límite que ella pone. */
  const franjas = $derived([
    ['muy', `${enDias(2 * u)} o más`], ['largo', u === 1 ? '1 día' : `De ${u} a ${2 * u - 1} días`], ['', `Menos de ${enDias(u)}`]
  ].map(([t, titulo]) => ({ t, titulo, lista: siguen.filter(p => tono(diasDe(p, e.hoy), u) === t) })).filter(f => f.lista.length));
  const maximo = $derived(Math.max(2 * u, ...dentro.map(p => diasDe(p, e.hoy))));
  const porDias = $derived([...dentro].sort((a, b) => orden(b, a)));
  const altas = $derived(e.datos.pacientes.filter(p => p.alta && coincide(p)).sort((a, b) => b.alta.localeCompare(a.alta) || a.nombre.localeCompare(b.nombre, 'es')));
  const conAlta = $derived(e.datos.pacientes.length - dentro.length);
  const altasSemana = $derived(e.datos.pacientes.filter(p => p.alta && diasEntre(p.alta, e.hoy) < 7).length);
  const actual = $derived(e.datos.pacientes.find(p => p.id === abierto));
  const aMedias = $derived(['nombre', 'edad', 'cama', 'cpf', 'diagnostico', 'medicamento'].some(c => borrador[c].trim()));
  /* El borrador se apunta con cada letra: ni un corte de luz lo pierde. Vacío, sigue la fecha de hoy. */
  let apuntado = false;
  $effect(() => {
    const b = $state.snapshot(borrador), lleno = aMedias;
    if (lleno) { apuntar(x => { x.nuevo = b; }); apuntado = true; }
    else if (apuntado) { apuntar(x => { delete x.nuevo; }); apuntado = false; }
  });
  $effect(() => { if (!aMedias && borrador.dia !== e.hoy) untrack(() => { borrador.dia = e.hoy; borrador.ingreso = e.hoy; }); });
  const relojMal = $derived(e.datos.pacientes.some(p => p.ingreso > e.hoy || p.alta > e.hoy));
  const repetidos = $derived.by(() => { const v = new Set(), r = new Set(); for (const p of dentro) { const k = normal(p.nombre); if (v.has(k)) r.add(k); v.add(k); } return r; });
  const faltaCopia = $derived(!(programa && e.archivo && !e.archivoError) && e.datos.pacientes.length > 0 && (e.datos.ultimaCopia === null || diasEntre(e.datos.ultimaCopia, e.hoy) >= 7));

  function anotar(d) {
    const t = c => d[c].trim(), id = Date.now().toString(36) + Math.random().toString(36).slice(2);
    const p = { id, nombre: t('nombre'), edad: t('edad') === '' ? '' : +d.edad, cpf: t('cpf'), ingreso: d.ingreso, cama: camaBien(d.cama), diagnostico: t('diagnostico'), medicamento: t('medicamento'), alta: '', listo: false };
    if (!crear(p, `${p.nombre} está en la pizarra.`, () => { ultimo = ''; })) return false;
    ultimo = `${p.nombre} ya está en la pizarra, con ingreso ${p.ingreso === e.hoy ? 'hoy' : 'el ' + fechaCorta(p.ingreso)}.`;
    borrador = limpio(); busca = ''; nota = ''; anotando = true; nuevo = id;
    setTimeout(() => document.querySelector(`[data-id="${id}"]`)?.scrollIntoView({ block: 'nearest', behavior: MS ? 'smooth' : 'auto' }), 60);
    return true;
  }
  function abrirNuevo() {
    if (actual && !ficha.salir()) return;
    ultimo = ''; nota = ''; anotando = true;
  }
  /* Vuelve a internarse: ficha nueva con sus datos; la estancia anterior no se toca. */
  function reingreso(p) {
    const d = { nombre: p.nombre, edad: String(p.edad), cpf: p.cpf };
    if (actual && !ficha.salir()) return;
    ultimo = ''; verAltas = false; busca = ''; anotando = true;
    if (aMedias) nota = 'Termina primero el paciente que estás anotando.';
    else { borrador = { ...limpio(), ...d }; nota = `${d.nombre} vuelve a internarse. Revisa la fecha y pon su cama.`; }
  }
  function cerrarNuevo() { anotando = false; ultimo = ''; nota = ''; tick().then(() => boton?.focus()); }
  /* Lleva el foco a la primera ficha que siga en pantalla. */
  function enfocar(...ids) {
    tick().then(() => { const id = ids.find(i => ronda.some(p => p.id === i)); ((id && document.querySelector(`[data-id="${id}"]`)) || boton || document.querySelector('.busca'))?.focus({ preventScroll: true }); });
  }
  const vecinos = id => { const l = ronda.map(p => p.id), i = l.indexOf(id); return [...l.slice(i + 1), ...l.slice(0, Math.max(i, 0)).reverse()]; };
  function deshacer() { e.aviso.deshacer(); tick().then(() => { if (document.activeElement === document.body) boton?.focus(); }); }
  /* Cambia de vista cerrando antes la ficha, que es de la otra lista. */
  function vista(v) { if (actual && !ficha.salir()) return; anotando = false; verAltas = v; }
  function quitarAlta(p) {
    const { id, nombre, alta, ingreso } = p, otros = vecinos(id);
    if (abierto === id && !ficha.salir()) return;
    if (cambiar(id, { alta: '' }, `${nombre} vuelve a la pizarra, con días contados desde el ${fechaCorta(ingreso)}.`, { alta })) enfocar(...otros);
  }
  function borrar(p) {
    const otros = vecinos(p.id);
    if (borrarPaciente(p)) { ultimo = ''; abierto = null; enfocar(...otros); }
  }
  function abrir(id) { if (abierto === id) return; if (actual && !ficha.salir()) return; anotando = false; abierto = id; }
  /* Orden de la ronda: el mismo que se ve en pantalla. */
  const enPantalla = $derived(verAltas ? altas : [...salen, ...siguen]);
  /* Con una ficha abierta el orden no cambia, aunque marque «Puede salir»: así no pierde su lugar. */
  const ronda = $derived(fija && abierto ? fija.map(id => e.datos.pacientes.find(p => p.id === id)).filter(p => p && !!p.alta === verAltas) : enPantalla);
  $effect(() => { abierto; busca; untrack(() => { if (!abierto) fija = null; else if (!fija || !fija.includes(abierto) || busca !== buscada) fija = enPantalla.map(p => p.id); buscada = busca; }); });
  let buscada = '';
  const lugar = $derived(ronda.findIndex(p => p.id === abierto) + 1);
  function ir(paso) {
    const sig = ronda[(lugar - 1 + paso + ronda.length) % ronda.length];
    if (!sig || !ficha.salir()) return;
    abierto = sig.id;
    tick().then(() => document.querySelector(`[data-id="${sig.id}"]`)?.scrollIntoView({ block: 'nearest' }));
  }
  function darAlta(p) {
    const { id, nombre } = p, listo = !!p.listo, otros = vecinos(id);
    if (e.hoy < p.ingreso) { avisar('La fecha de la laptop es anterior al ingreso. Revísala.'); return; }
    let anotado = ''; ultimo = '';
    if (abierto === id) { const r = ficha.salir(); if (!r) return; anotado = r.anotado; }
    if (cambiar(id, { alta: e.hoy, listo: false }, `Alta de ${nombre}, con fecha de hoy.${anotado ? ` También se anotó: ${anotado}.` : ''}`, { alta: '', listo })) enfocar(...otros);
  }
  function cerrar() { const id = abierto; abierto = null; enfocar(id); }
  const umbral = n => { if (n >= 1 && n <= 99) intentar(d => { d.umbral = n; }); };
  function soltar(x, listo) {
    x.preventDefault(); encima = '';
    const p = e.datos.pacientes.find(q => q.id === x.dataTransfer.getData('text/plain'));
    if (p && !!p.listo !== listo) cambiar(p.id, { listo }, listo ? `${p.nombre} puede salir.` : `${p.nombre} vuelve a la pizarra.`, { listo: !listo });
  }
  const zona = (nombre, listo) => ({
    ondragover: x => { x.preventDefault(); encima = nombre; }, ondragleave: x => { if (!x.currentTarget.contains(x.relatedTarget)) encima = ''; }, ondrop: x => soltar(x, listo)
  });
  function tecla(x) {
    if (x.key === 'Escape' && actual && !copias.abierta() && !exportar.abierta()) { document.activeElement?.blur(); ficha.salir('esc'); }
    else if (x.key === 'Escape' && anotando && !vacia && !copias.abierta() && !exportar.abierta()) cerrarNuevo();
  }
</script>

<svelte:window onbeforeprint={() => flushSync(() => { e.hoja ||= verAltas ? 'altas' : 'internados'; })} onkeydown={tecla} ondragover={x => { if (x.dataTransfer?.types.includes('Files')) x.preventDefault(); }} ondrop={x => { if (x.dataTransfer?.types.includes('Files')) x.preventDefault(); }} />

{#snippet carta(p)}
  {@const n = diasDe(p, e.hoy)}
  <button class={['carta', tono(n, u)]} class:abierta={abierto === p.id} class:nueva={nuevo === p.id} data-id={p.id} draggable="true"
    ondragstart={x => { x.dataTransfer.setData('text/plain', p.id); x.dataTransfer.effectAllowed = 'move'; }} onclick={() => abrir(p.id)} title={[p.nombre, p.cama, p.diagnostico].filter(Boolean).join('\n')}
    style:--lleno={(n ? Math.min(100, Math.round(n / u * 100)) : -16) + '%'}
    aria-label={`${p.nombre}, ${enDias(n)}${p.cama ? ', ' + p.cama : ''}${p.diagnostico ? ', ' + p.diagnostico : ''}`}>
    <span class="arriba"><b>{n}</b><small>{n === 1 ? 'día' : 'días'}</small><i>{p.cama}</i></span>
    <span class="nombre">{p.nombre}{#if p.edad !== '' && repetidos.has(normal(p.nombre))}<small>, {plural(p.edad, 'año', 'años')}</small>{/if}</span>
    <span class="dx">{p.diagnostico}</span>
  </button>
{/snippet}

{#snippet nuevoPaciente(primera)}<Nuevo b={borrador} guardar={anotar} cerrar={cerrarNuevo} {primera} {ultimo} {nota} />{/snippet}

<div class="todo" class:pocas={dentro.length <= 12}>
  <div class="cabeza">
  <header class="banda">
    {#if vacia}<div class="quien solo"></div>{:else}
    <div class="quien"><h1>{verAltas ? 'Altas' : saludo}</h1>
      <p>{#if e.roto}{e.roto}{:else if verAltas}{plural(conAlta, 'paciente', 'pacientes')} con alta, {altasSemana} en los últimos 7 días{:else if dentro.length}{plural(dentro.length, 'internado', 'internados')}, {largos} con {enDias(u)} o más{:else}La pizarra está vacía{/if}</p></div>
    <div class="horizonte" class:nadie={verAltas} aria-hidden="true">{#each verAltas ? [] : porDias as p (p.id)}{@const n = diasDe(p, e.hoy)}<button class={tono(n, u)} class:apagada={!coincide(p)} tabindex="-1" title={`${p.nombre}, ${enDias(n)}`} style:height={12 + n / maximo * 88 + '%'} onclick={() => abrir(p.id)}></button>{/each}</div>
    <input class="busca" type="search" bind:value={busca} placeholder={verAltas ? 'Buscar entre las altas' : 'Buscar paciente'} aria-label="Buscar por nombre, cama, diagnóstico o CPF">
    {/if}
    {#if verAltas || e.datos.pacientes.length}<button class="fino" onclick={() => vista(!verAltas)}>{verAltas ? 'Volver a la pizarra' : 'Ver altas' + (conAlta ? ` (${conAlta})` : '')}</button>{/if}
    <button class="fino" onclick={() => { tema = tema === 'noche' ? 'dia' : 'noche'; }}>{tema === 'noche' ? 'Modo día' : 'Modo noche'}</button>
    <button class="fino" onclick={() => exportar.abrir(verAltas)}>Exportar</button>
    <button class={['fino', faltaCopia && 'pide']} onclick={() => { copias.abrir(); }}>{faltaCopia ? 'Falta guardar copia' : 'Copias'}</button>
  </header>
  </div>

  {#if relojMal}<div class="fallo" role="alert">Hay fechas posteriores a hoy. Revisa la fecha de la laptop: los días pueden salir mal.</div>{/if}
  {#if e.recuperada}<div class="fallo" role="alert">{e.recuperada} <button onclick={() => { e.recuperada = ''; }}>Entendido</button></div>{/if}
  {#if e.archivoError}<div class="fallo" role="alert">{e.archivoError} <button onclick={reconectar}>Volver a conectar</button></div>{/if}


  {#if vacia}
    <div class="cuerpo inicio">
      <Bienvenida {saludo} {noche} {borrador} hoy={e.hoy} umbral={u} huboPacientes={e.datos.pacientes.length > 0} quieto={!MS} restaurar={() => copias.abrir()} />
      {@render nuevoPaciente(true)}
    </div>
  {:else}
  <div class="cuerpo">
    {#if verAltas}
      <Altas {altas} total={conAlta} {busca} {abierto} {abrir} {reingreso} {MS} enPizarra={visibles.length} volver={() => vista(false)} />
    {:else}
      <div class="lado">
      <button class="sol anota" bind:this={boton} disabled={!!e.roto} aria-expanded={anotando} onclick={abrirNuevo}>{aMedias && !anotando ? 'Seguir anotando' : 'Anotar paciente'}</button>
      <section class="salen" class:encima={encima === 'salen'} aria-label="Pueden salir" {...zona('salen', true)}>
        <h2>Pueden salir <span>{salen.length}</span></h2>
        {#each salen as p (p.id)}
          <div class="sitio" animate:flip={{ duration: MS }} in:recibir={{ key: p.id }} out:enviar={{ key: p.id }}>{@render carta(p)}<button class="irse" onclick={() => darAlta(p)} aria-label={'Dar alta a ' + p.nombre}>Dar alta</button></div>
        {:else}<p class="hueco">Arrastra aquí a quien ya puede irse, o abre su ficha y pulsa «Puede salir».</p>{/each}
      </section>
      </div>
      <main class="pizarra" class:encima={encima === 'siguen'} aria-label="Siguen internados" {...zona('siguen', false)}>
        <div class="titulo">
          <div class="umbral" role="group" aria-label="Desde cuántos días cambia de color">Avisar desde
            <button aria-label="Un día menos" onclick={() => umbral(u - 1)}>−</button><b aria-live="polite">{enDias(u)}</b><button aria-label="Un día más" onclick={() => umbral(u + 1)}>+</button></div></div>
        {#each franjas as f (f.t)}
          <section class="franja" aria-label={f.titulo}>
            <h3><i class={f.t}></i>{f.titulo}<span>{plural(f.lista.length, 'paciente', 'pacientes')}</span></h3>
            <div class="cartas">
              {#each f.lista as p (p.id)}
                <div class="sitio" animate:flip={{ duration: MS }} in:recibir={{ key: p.id }} out:enviar={{ key: p.id }}>{@render carta(p)}</div>
              {/each}
            </div>
          </section>
        {/each}
        {#if !siguen.length}<div class="vacio"><p>{busca ? (salen.length ? 'Solo coincide en «Pueden salir».' : 'Nadie coincide en la pizarra.') : dentro.length ? 'Todos pueden salir.' : 'Abre «Copias» y restaura la última.'}</p></div>{/if}
        {#if busca && altas.length}<p class="tambien"><button onclick={() => vista(true)}>{plural(altas.length, 'coincide', 'coinciden')} en las altas</button></p>{/if}
      </main>
    {/if}
    {#if actual}{#key actual.id}<Ficha p={actual} {cerrar} {ir} {lugar} total={ronda.length} alta={darAlta} quitar={quitarAlta} {reingreso} {borrar} bind:this={ficha} />{/key}{:else if anotando && !verAltas}{@render nuevoPaciente(false)}{/if}
  </div>
  {/if}
</div>

{#if e.hoja}<Hoja />{/if}
<Copias bind:this={copias} falta={faltaCopia} alRestaurar={() => { abierto = null; }} />
<Exportar bind:this={exportar} />

<p class="oculto" role="status">{e.aviso ? e.aviso.texto + (e.aviso.deshacer ? ' Puedes deshacerlo.' : '') : ''}</p>
{#if e.aviso}
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div class="aviso" class:conpanel={!!actual || anotando || vacia} transition:fly={{ y: 20, duration: MS }} onmouseenter={pausar} onmouseleave={contar}><span>{e.aviso.texto}</span>{#if e.aviso.deshacer}<button onclick={deshacer} onfocus={pausar} onblur={contar}>Deshacer</button>{/if}</div>
{/if}

<style>
  .todo{height:100vh;display:flex;flex-direction:column}
  .cabeza{background:var(--banda)}
  .banda{color:var(--banda-texto);display:flex;flex-wrap:wrap;gap:10px;align-items:center;padding:12px 22px}
  .quien{margin-right:14px}.quien.solo{margin-right:auto}
  .horizonte{flex:1 1 120px;min-width:0;height:46px;display:flex;gap:2px;align-items:flex-end;justify-content:flex-end;margin-right:12px}
  .horizonte button{flex:0 1 13px;min-width:2px;padding:0;border:0;border-radius:3px 3px 0 0;background:#5aa78a;transition:height .3s,opacity .2s}
  .horizonte button.largo{background:var(--barra-larga)}.horizonte button.muy{background:#e0466f}.horizonte button:hover{background:var(--sol)}.horizonte button.apagada{opacity:.2}
  h1{font-size:26px}.quien p{color:var(--banda-suave)}
  .busca{width:270px}
  .fino{background:transparent;color:var(--banda-texto);border-color:var(--banda-suave)}.fino:hover{background:#ffffff1f;border-color:#fff}.pide{border-color:var(--sol);color:var(--sol);font-weight:600}
  .fallo{background:var(--sol);color:var(--en-sol);padding:8px 22px}.fallo button{color:var(--tinta)}
  .cuerpo{flex:1;min-height:0;display:flex}
  .cuerpo h2{font-size:19px}.cuerpo h2 span{font-weight:400;color:var(--suave);margin-left:4px}
  .lado{width:204px;flex:none;margin:12px 0 12px 12px;display:flex;flex-direction:column;gap:10px;min-height:0}
  .anota{flex:none;font-size:18px;padding:12px 8px;border-radius:12px}.anota:hover{border-color:var(--tinta)}
  .salen{flex:1;min-height:0;overflow:auto;background:var(--salen);border-radius:12px;padding:12px 12px 24px;display:flex;flex-direction:column;gap:10px}
  .hueco{border:2px dashed var(--borde);border-radius:8px;padding:26px 14px;text-align:center;color:var(--suave)}
  .encima{box-shadow:inset 0 0 0 4px var(--sol)}
  .pizarra{position:relative;flex:1;min-width:0;overflow:auto;padding:14px 22px 80px}
  .titulo{position:absolute;top:9px;right:22px}
  .umbral{display:flex;align-items:center;gap:7px;font-size:15px}
  .umbral button{padding:0;width:30px;height:30px;font-size:18px;line-height:1}.umbral b{min-width:54px;text-align:center}
  .franja+.franja{margin-top:16px}
  h3{margin:0 0 7px;font-size:16px;font-weight:600;display:flex;align-items:center;gap:8px}h3 span{font-weight:400;color:var(--suave)}
  h3 i{width:13px;height:13px;border-radius:3px;background:var(--nivel);box-shadow:inset 0 0 0 1px var(--borde)}h3 i.largo{background:var(--larga);box-shadow:none}h3 i.muy{background:var(--muy);box-shadow:none}
  .irse{padding:5px;border-radius:0 0 10px 10px;border-color:transparent;background:var(--palma);color:var(--en-palma);font-weight:600;font-size:15px}
  .salen .carta{border-radius:10px 10px 0 0}
  .cartas{display:grid;grid-template-columns:repeat(auto-fill,minmax(146px,1fr));gap:9px}
  .pocas .cartas{grid-template-columns:repeat(auto-fill,minmax(200px,1fr))}
  .sitio{display:grid;flex:none;grid-template-rows:1fr auto}
  /* La ficha se llena de abajo arriba con los días, hasta el límite que ella pone. */
  .carta{position:relative;width:100%;min-height:103px;padding:7px 10px 8px;text-align:left;display:flex;flex-direction:column;border:0;border-radius:10px;overflow:hidden;cursor:grab;line-height:1.22;
    background:linear-gradient(to top,var(--nivel) calc(var(--lleno) - 16%),var(--hoja) calc(var(--lleno) + 16%));transition:transform .12s}
  .carta:hover{transform:translateY(-2px)}.carta:active{cursor:grabbing}
  .carta.largo{background:var(--larga);color:var(--en-larga)}.carta.muy{background:var(--muy);color:#fff}
  .carta.abierta{box-shadow:0 0 0 3px var(--sol),0 0 0 5px var(--tinta)}
  .arriba{display:flex;align-items:baseline;gap:4px;font-family:var(--cifra)}.arriba b{font-size:30px;line-height:1;font-weight:600}.arriba small{font-size:14px}
  .arriba i{margin-left:auto;font-style:normal;font-size:15px;font-weight:600;text-align:right;overflow-wrap:anywhere;line-height:1.1;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;max-width:92px}
  .nombre{font-weight:600;font-size:15.5px;margin-top:3px;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden;overflow-wrap:anywhere;flex:none}
  .dx{font-size:14px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;flex:none}
  .vacio{text-align:center;padding:60px 20px 0;font-size:20px;color:var(--suave)}
  @media(prefers-reduced-motion:no-preference){.nueva{animation:llega .7s ease-out}@keyframes llega{0%{transform:scale(.7)}60%{transform:scale(1.06)}}}
  .tambien{text-align:center;margin-top:18px}
  .aviso{position:fixed;left:50%;translate:-50% 0;bottom:18px;z-index:5;display:flex;gap:16px;align-items:center;min-height:50px;max-width:92vw;background:var(--banda);color:var(--banda-texto);border:1px solid var(--banda-suave);border-radius:8px;padding:8px 10px 8px 18px}
  .aviso button{background:transparent;border-color:var(--sol);color:var(--sol);font-weight:600}
  .aviso.conpanel{left:calc((100vw - 410px) / 2);max-width:calc(100vw - 440px)}
  @media(max-width:1180px){.horizonte{display:none}.quien{margin-right:auto}.busca{flex:1 1 110px;width:auto;min-width:0;max-width:270px}}
  @media(max-width:1180px){.titulo{position:static;margin-bottom:10px}}
  @media(max-width:760px){.aviso.conpanel{left:50%;max-width:92vw}.lado{margin:12px}.todo{height:auto;min-height:100vh}.inicio{flex:none}.cuerpo{flex-direction:column}.lado{width:auto}.salen{padding-bottom:14px}.pizarra{overflow:visible}.busca{flex:1 0 100%;max-width:none}}
</style>
