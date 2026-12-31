<script>
  import Panel from './Panel.svelte';
  import Inicio from './Inicio.svelte';
  import Camas from './Camas.svelte';
  import Agenda from './Agenda.svelte';
  import Guardia from './Guardia.svelte';
  import Cerradura from './Cerradura.svelte';
  import { porDar, renglones } from './clinica.ts';
  import { tick, untrack, flushSync } from 'svelte';
  import { flip } from 'svelte/animate';
  import { crossfade, fly, fade } from 'svelte/transition';
  import { e, programa, iniciar, intentar, avisar, cambiar, crear, borrarPaciente, borradores, apuntar, pausar, contar, reconectar } from './almacen.svelte.js';
  import { tono, diasDe, diasEntre, enDias, plural, normal, buscador, camaBien, verCama, fechaCorta } from './logica.js';
  import Ficha from './Ficha.svelte';
  import Bienvenida from './Bienvenida.svelte';
  import Altas from './Altas.svelte';
  import Exportar from './Exportar.svelte';
  import Hoja from './Hoja.svelte';
  import Copias from './Copias.svelte';
  import Ajustes from './Ajustes.svelte';
  import { T, elegirIdioma } from './idioma.js';
  import Nuevo from './Nuevo.svelte';
  iniciar();
  const MS = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 260;
  const [enviar, recibir] = crossfade({ duration: MS, fallback: n => fade(n, { duration: MS }) });
  function leerBorrador() { const b = limpio(), g = borradores().nuevo; if (g) for (const c in b) if (typeof g[c] === 'string') b[c] = g[c]; return b; }
  const limpio = () => ({ dia: e.hoy, nombre: '', edad: '', ingreso: e.hoy, cama: '', cpf: '', direccion: '', diagnostico: '', medicamento: '' });
  let borrador = $state(leerBorrador()), nota = $state(''), fija = $state.raw(null), anotando = $state(false), ultimo = $state(''), busca = $state(''), vistaDe = $state('pizarra'), abierto = $state(null), encima = $state(''), nuevo = $state('');
  const verAltas = $derived(vistaDe === 'altas');
  let compacta = $state(false);
  try { compacta = localStorage.getItem('pacientes-compacta') === '1'; const v = localStorage.getItem('pacientes-vista'); if (['inicio', 'camas', 'agenda', 'guardia'].includes(v)) vistaDe = v; } catch { /* sin preferencia */ }
  const densidad = c => { compacta = c; try { localStorage.setItem('pacientes-compacta', c ? '1' : '0'); } catch { /* solo esta vez */ } };
  let exportar = $state(), ajustes = $state();
  /* Cambiar de idioma vuelve a cargar la página: antes se guarda la ficha abierta. */
  function hablar(i) { if (actual && !ficha.salir()) return false; elegirIdioma(i); return true; }
  const conVentana = () => document.querySelector("dialog[open]") || copias.abierta() || exportar.abierta() || ajustes.abierta();
  let hora = $state(new Date().getHours()), ficha = $state(), boton = $state(), copias = $state(), tema = $state('dia');
  try { tema = localStorage.getItem('pacientes-tema') || 'dia'; } catch { /* sin preferencia */ }
  $effect(() => { document.documentElement.dataset.tema = tema; if (programa) programa.tema(tema); try { localStorage.setItem('pacientes-tema', tema); } catch { /* solo esta visita */ } });
  $effect(() => { const t = setInterval(() => { hora = new Date().getHours(); }, 60000); return () => clearInterval(t); });

  const saludo = $derived((hora >= 5 && hora < 12 ? T`Buenos días` : hora >= 12 && hora < 19 ? T`Buenas tardes` : T`Buenas noches`) + ', Yaydeling');
  const noche = $derived(hora >= 19 || hora < 5);
  const u = $derived(e.datos.umbral);
  const dentro = $derived(e.datos.pacientes.filter(p => !p.alta));
  const largos = $derived(dentro.filter(p => diasDe(p, e.hoy) >= u).length);
  const vacia = $derived(!dentro.length && vistaDe === 'pizarra' && !e.roto);
  const cuentas = $derived({ guardia: porDar(dentro, e.ahora, 0).length, agenda: (e.datos.agenda ?? []).filter(c => c.fecha === e.hoy && !c.hecho).length });
  const TITULOS = { camas: T`Mapa de camas`, agenda: T`Agenda`, guardia: T`Pase de guardia`, altas: T`Altas` };
  const orden = (a, b) => diasDe(b, e.hoy) - diasDe(a, e.hoy) || a.nombre.localeCompare(b.nombre, 'es');
  const coincide = $derived(buscador(busca));
  const visibles = $derived(dentro.filter(coincide).sort(orden));
  const salen = $derived(visibles.filter(p => p.listo)), siguen = $derived(visibles.filter(p => !p.listo));
  /* La pizarra en franjas de tiempo, según el límite que ella pone. */
  const franjas = $derived([
    ['muy', T`${enDias(2 * u)} o más`], ['largo', u === 1 ? T`1 día` : T`De ${u} a ${2 * u - 1} días`], ['', T`Menos de ${enDias(u)}`]
  ].map(([t, titulo]) => ({ t, titulo, lista: siguen.filter(p => tono(diasDe(p, e.hoy), u) === t) })).filter(f => f.lista.length));
  const maximo = $derived(Math.max(2 * u, ...dentro.map(p => diasDe(p, e.hoy))));
  const porDias = $derived([...dentro].sort((a, b) => orden(b, a)));
  const altas = $derived(e.datos.pacientes.filter(p => p.alta && coincide(p)).sort((a, b) => b.alta.localeCompare(a.alta) || a.nombre.localeCompare(b.nombre, 'es')));
  const conAlta = $derived(e.datos.pacientes.length - dentro.length);
  const altasSemana = $derived(e.datos.pacientes.filter(p => p.alta && diasEntre(p.alta, e.hoy) < 7).length);
  const actual = $derived(e.datos.pacientes.find(p => p.id === abierto));
  const aMedias = $derived(['nombre', 'edad', 'cama', 'cpf', 'direccion', 'diagnostico', 'medicamento'].some(c => borrador[c].trim()));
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
    const p = { id, nombre: t('nombre'), edad: t('edad') === '' ? '' : +d.edad, cpf: t('cpf'), direccion: t('direccion'), ingreso: d.ingreso, cama: camaBien(d.cama), diagnostico: t('diagnostico'), medicamento: t('medicamento'), alta: '', listo: false, falta: '' };
    if (!crear(p, T`${p.nombre} está en la pizarra.`, () => { ultimo = ''; })) return false;
    ultimo = T`${p.nombre} ya está en la pizarra, con ingreso ${p.ingreso === e.hoy ? T`hoy` : T`el ` + fechaCorta(p.ingreso)}.`;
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
    const d = { nombre: p.nombre, edad: String(p.edad), cpf: p.cpf, direccion: p.direccion ?? '' };
    if (actual && !ficha.salir()) return;
    ultimo = ''; if (verAltas) vistaDe = 'pizarra'; busca = ''; anotando = true;
    if (aMedias) nota = T`Termina primero el paciente que estás anotando.`;
    else { borrador = { ...limpio(), ...d }; nota = T`${d.nombre} vuelve a internarse. Revisa la fecha y pon su cama.`; }
  }
  function cerrarNuevo() { anotando = false; ultimo = ''; nota = ''; tick().then(() => boton?.focus()); }
  /* Lleva el foco a la primera ficha que siga en pantalla. */
  function enfocar(...ids) {
    tick().then(() => { const id = ids.find(i => ronda.some(p => p.id === i)); ((id && document.querySelector(`[data-id="${id}"]`)) || boton || document.querySelector('.busca'))?.focus({ preventScroll: true }); });
  }
  const vecinos = id => { const l = ronda.map(p => p.id), i = l.indexOf(id); return [...l.slice(i + 1), ...l.slice(0, Math.max(i, 0)).reverse()]; };
  function deshacer() { e.aviso.deshacer(); tick().then(() => { if (document.activeElement === document.body) boton?.focus(); }); }
  /* Cambia de vista cerrando antes la ficha, que es de la otra lista. */
  function vista(v) {
    if (v === vistaDe) return; if (actual && !ficha.salir()) return;
    anotando = false; busca = ''; vistaDe = v; try { localStorage.setItem('pacientes-vista', v); } catch { /* solo esta vez */ }
  }
  /* La búsqueda cruza de la pizarra a las altas y al revés sin perderse. */
  const cruzar = v => { const b = busca; vista(v); if (vistaDe === v) busca = b; };
  const buscarEn = t => { vista('pizarra'); if (vistaDe === 'pizarra') busca = t; };
  const antes = () => !actual || !!ficha.salir('esc');
  function anotarEn(cama) { if (actual && !ficha.salir()) return; ultimo = ''; if (aMedias) nota = T`Termina primero el paciente que estás anotando.`; else { borrador = { ...limpio(), cama }; nota = ''; } anotando = true; }
  async function imprimir(que) { if (programa) { exportar.abrir(que); return; } e.hoja = que; await tick(); window.print(); }
  function quitarAlta(p) {
    const { id, nombre, alta, ingreso } = p, otros = vecinos(id);
    if (abierto === id && !ficha.salir()) return;
    if (cambiar(id, { alta: '' }, T`${nombre} vuelve a la pizarra, con días contados desde el ${fechaCorta(ingreso)}.`, { alta })) enfocar(...otros);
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
    if (e.hoy < p.ingreso) { avisar(T`La fecha de la laptop es anterior al ingreso. Revísala.`); return; }
    let anotado = ''; ultimo = '';
    if (abierto === id) { const r = ficha.salir(); if (!r) return; anotado = r.anotado; }
    const falta = e.datos.pacientes.find(q => q.id === id)?.falta ?? '', c = document.querySelector(`.carta[data-id="${id}"]`), s = c && getComputedStyle(c);
    const desde = c && [c.getBoundingClientRect(), c.innerHTML, { background: s.background, color: s.color, fontSize: s.fontSize, padding: s.padding }];
    if (cambiar(id, { alta: e.hoy, listo: false, falta: '' }, T`Alta de ${nombre}, con fecha de hoy.${anotado ? T` También se anotó: ${anotado}.` : ''}`, { alta: '', listo, falta })) { enfocar(...otros); if (desde) volar(...desde); }
  }
  /* Al dar el alta la tarjeta vuela hasta «Ver altas»: se ve adónde fue. */
  let botonAltas = $state();
  function volar(caja, html, fondo) {
    if (!MS || !caja || !botonAltas) return;
    const fin = botonAltas.getBoundingClientRect(), v = document.createElement('div');
    v.className = 'vuelo'; v.setAttribute('aria-hidden', 'true'); v.innerHTML = html;
    Object.assign(v.style, { left: caja.left + 'px', top: caja.top + 'px', width: caja.width + 'px', height: caja.height + 'px', ...fondo });
    document.body.append(v);
    const x = fin.left + fin.width / 2 - caja.left - caja.width / 2, y = fin.top + fin.height / 2 - caja.top - caja.height / 2;
    v.animate([{ transform: 'none' }, { transform: `translate(${x * .45}px,${y * .45 + 46}px) scale(.8) rotate(2deg)`, opacity: 1, offset: .45 }, { transform: `translate(${x}px,${y}px) scale(.12)`, opacity: .3 }], { duration: 620, easing: 'cubic-bezier(.45,.05,.35,1)' })
      .finished.catch(() => {}).then(() => { v.remove(); botonAltas?.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.1)', background: '#f7c04a', color: '#2b2003' }, { transform: 'scale(1)' }], { duration: 380 }); });
  }
  function cerrar() { const id = abierto; abierto = null; enfocar(id); }
  const umbral = n => { if (n >= 1 && n <= 99) intentar(d => { d.umbral = n; }); };
  function soltar(x, listo) {
    x.preventDefault(); encima = '';
    const p = e.datos.pacientes.find(q => q.id === x.dataTransfer.getData('text/plain'));
    if (p && !!p.listo !== listo) cambiar(p.id, { listo }, listo ? T`${p.nombre} puede salir.` : T`${p.nombre} vuelve a la pizarra.`, { listo: !listo });
  }
  const zona = (nombre, listo) => ({
    ondragover: x => { x.preventDefault(); encima = nombre; }, ondragleave: x => { if (!x.currentTarget.contains(x.relatedTarget)) encima = ''; }, ondrop: x => soltar(x, listo)
  });
  function tecla(x) {
    if (x.ctrlKey && x.key.toLowerCase()==='k' && !conVentana()) {
      x.preventDefault(); if (!document.querySelector('.busca')) vista('pizarra'); tick().then(() => document.querySelector('.busca')?.select());
    }
    if (x.key === 'Escape' && actual && !conVentana()) { document.activeElement?.blur(); ficha.salir('esc'); }
    else if (x.key === 'Escape' && anotando && !vacia && !conVentana()) cerrarNuevo();
  }
</script>

<svelte:window onbeforeprint={() => flushSync(() => { e.hoja ||= e.cerrada ? '' : verAltas ? 'altas' : vistaDe === 'guardia' ? 'guardia' : 'internados'; })} onafterprint={() => { if (!programa) e.hoja = ''; }} onkeydown={tecla} ondragover={x => { if (x.dataTransfer?.types.includes('Files')) x.preventDefault(); }} ondrop={x => { if (x.dataTransfer?.types.includes('Files')) x.preventDefault(); }} />

{#snippet carta(p)}
  {@const n = diasDe(p, e.hoy)}
  <button class={['carta', tono(n, u)]} class:abierta={abierto === p.id} class:nueva={nuevo === p.id} data-id={p.id} draggable="true"
    ondragstart={x => { x.dataTransfer.setData('text/plain', p.id); x.dataTransfer.effectAllowed = 'move'; }} onclick={() => abrir(p.id)} title={[p.nombre, verCama(p.cama), p.diagnostico, p.falta && T`Falta: ` + p.falta].filter(Boolean).join('\n')}
    style:--lleno={Math.min(100, Math.round(n / u * 100)) + '%'}
    aria-label={`${p.nombre}, ${enDias(n)}${p.cama ? ', ' + verCama(p.cama) : ''}${p.diagnostico ? ', ' + p.diagnostico : ''}${p.falta ? T`, falta: ` + p.falta : ''}`}>
    <span class="arriba"><b>{n}</b><small>{n === 1 ? T`día` : T`días`}</small><i>{verCama(p.cama)}</i></span>
    <span class="nombre">{p.nombre}{#if p.edad !== '' && repetidos.has(normal(p.nombre))}<small>, {plural(p.edad, T`año`, T`años`)}</small>{/if}</span>
    <span class="dx">{p.diagnostico}</span>
    {#if p.alergias || p.pase?.estado === 'grave' || p.pase?.estado === 'vigilar'}<span class="senas">{#if p.pase?.estado === 'grave'}<i>{T`Grave`}</i>{:else if p.pase?.estado === 'vigilar'}<i>{T`Vigilar`}</i>{/if}{#if p.alergias}<i title={p.alergias}>{T`Alergias`}</i>{/if}</span>{/if}
    {#if p.falta}<span class="falta"><span><b>{T`Falta:`}</b> {p.falta}</span></span>{/if}
  </button>
{/snippet}

{#snippet nuevoPaciente(primera)}<Nuevo b={borrador} guardar={anotar} cerrar={cerrarNuevo} {primera} {ultimo} {nota} />{/snippet}

{#if e.cerrada}<Cerradura />{:else}
<div class="todo" class:compacta class:programa={!!programa} class:pocas={dentro.length <= 12}>
  <Panel bind:botonAltas vista={vistaDe} ir={vista} {ajustes} {copias} {exportar} {faltaCopia} {cuentas} {antes} />
  <div class="columna">
  <header class="banda">
    {#if vacia}<div class="quien solo"></div>{:else}
    <div class="quien"><h1>{TITULOS[vistaDe] ?? saludo}</h1>
      <p>{#if e.roto}{e.roto}{:else if verAltas}{T`${plural(conAlta, T`paciente`, T`pacientes`)} con alta, ${altasSemana} en los últimos 7 días`}{:else if dentro.length}{T`${plural(dentro.length, T`internado`, T`internados`)}, ${largos} con ${enDias(u)} o más`}{:else}{T`No hay nadie internado`}{/if}</p></div>
    {#if vistaDe === 'pizarra'}<div class="horizonte" aria-hidden="true">{#each porDias as p (p.id)}{@const n = diasDe(p, e.hoy)}<button class={tono(n, u)} class:apagada={!coincide(p)} tabindex="-1" title={`${p.nombre}, ${enDias(n)}`} style:height={12 + n / maximo * 88 + '%'} onclick={() => abrir(p.id)}></button>{/each}</div>{/if}
    {#if verAltas || vistaDe === 'pizarra'}<input class="busca" type="search" bind:value={busca} placeholder={verAltas ? T`Buscar entre las altas` : T`Buscar paciente` + '   Ctrl K'} aria-label={T`Buscar por nombre, cama, diagnóstico o CPF`}>{/if}
    {#if !verAltas}<button class="principal anota" bind:this={boton} disabled={!!e.roto} aria-expanded={anotando} onclick={abrirNuevo}>{aMedias && !anotando ? T`Seguir anotando` : T`Anotar paciente`}</button>{/if}
    {/if}
  </header>

  {#if relojMal}<div class="fallo" role="alert">{T`Hay fechas posteriores a hoy. Revisa la fecha de la laptop: los días pueden salir mal.`}</div>{/if}
  {#if e.recuperada}<div class="fallo" role="alert">{e.recuperada} <button onclick={() => { e.recuperada = ''; }}>{T`Entendido`}</button></div>{/if}
  {#if e.archivoError}<div class="fallo" role="alert">{e.archivoError} <button onclick={reconectar}>{T`Volver a conectar`}</button></div>{/if}


  {#if vacia}
    <div class="cuerpo inicio">
      <Bienvenida {saludo} {noche} {borrador} hoy={e.hoy} umbral={u} huboPacientes={e.datos.pacientes.length > 0} quieto={!MS} restaurar={() => copias.abrir()} {hablar} />
      {@render nuevoPaciente(true)}
    </div>
  {:else}
  <div class="cuerpo">
    {#if verAltas}
      <Altas {altas} total={conAlta} {busca} {abierto} {abrir} {reingreso} {MS} enPizarra={visibles.length} volver={() => cruzar('pizarra')} />
    {:else if vistaDe === 'inicio'}<Inicio {dentro} {abrir} buscar={buscarEn} ir={vista} />
    {:else if vistaDe === 'camas'}<Camas {abrir} {abierto} {anotarEn} {MS} />
    {:else if vistaDe === 'agenda'}<Agenda {abrir} />
    {:else if vistaDe === 'guardia'}<Guardia {abrir} {abierto} {imprimir} {MS} />
    {:else}
      <div class="lado">
      <section class="salen" class:encima={encima === 'salen'} aria-label={T`Pueden salir`} {...zona('salen', true)}>
        <h2>{T`Pueden salir`} <span>{salen.length}</span></h2>
        {#each salen as p (p.id)}
          <div class="sitio" animate:flip={{ duration: MS }} in:recibir={{ key: p.id }} out:enviar={{ key: p.id }}>{@render carta(p)}<button class="irse" onclick={() => darAlta(p)} aria-label={T`Dar alta a ` + p.nombre}>{T`Dar alta`}</button></div>
        {:else}<p class="hueco">{T`Arrastra aquí a quien ya puede irse, o abre su ficha y pulsa «Puede salir».`}</p>{/each}
      </section>
      </div>
      <main class="pizarra" class:encima={encima === 'siguen'} aria-label={T`Siguen internados`} {...zona('siguen', false)}>
        <div class="titulo">
          <div class="segmento" role="group" aria-label={T`Tamaño`}><button aria-pressed={!compacta} onclick={() => densidad(false)}>{T`Tarjetas`}</button><button aria-pressed={compacta} onclick={() => densidad(true)}>{T`Lista compacta`}</button></div>
          <div class="umbral" role="group" aria-label={T`Desde cuántos días cambia de color`}>{T`Avisar desde`}
            <button aria-label={T`Un día menos`} onclick={() => umbral(u - 1)}>−</button><b aria-live="polite">{enDias(u)}</b><button aria-label={T`Un día más`} onclick={() => umbral(u + 1)}>+</button></div></div>
        {#each franjas as f (f.t)}
          <section class="franja" aria-label={f.titulo}>
            <h3><i class={f.t}></i>{f.titulo}<span>{plural(f.lista.length, T`paciente`, T`pacientes`)}</span></h3>
            <div class="cartas">
              {#each f.lista as p (p.id)}
                <div class="sitio" animate:flip={{ duration: MS }} in:recibir={{ key: p.id }} out:enviar={{ key: p.id }}>{@render carta(p)}</div>
              {/each}
            </div>
          </section>
        {/each}
        {#if !siguen.length}<div class="vacio"><p>{busca ? (salen.length ? T`Solo coincide en «Pueden salir».` : T`Nadie coincide en la pizarra.`) : dentro.length ? T`Todos pueden salir.` : T`Abre «Copias» y restaura la última.`}</p></div>{/if}
        {#if busca && altas.length}<p class="tambien"><button onclick={() => cruzar('altas')}>{T`${plural(altas.length, T`coincide`, T`coinciden`)} en las altas`}</button></p>{/if}
      </main>
    {/if}
    {#if actual}{#key actual.id}<Ficha p={actual} {cerrar} {ir} {lugar} total={ronda.length} alta={darAlta} quitar={quitarAlta} {reingreso} {borrar} {imprimir} bind:this={ficha} />{/key}{:else if anotando && !verAltas}{@render nuevoPaciente(false)}{/if}
  </div>
  {/if}
  </div>
</div>

{#if e.hoja}<Hoja />{/if}
<Copias bind:this={copias} falta={faltaCopia} alRestaurar={() => { abierto = null; }} />
<Exportar bind:this={exportar} />
<Ajustes bind:this={ajustes} bind:tema {hablar} {antes} />

<p class="oculto" role="status">{e.aviso ? e.aviso.texto + (e.aviso.deshacer ? T` Puedes deshacerlo.` : '') : ''}</p>
{#if e.aviso}
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div class="aviso" class:conpanel={!!actual || anotando || vacia} transition:fly={{ y: 20, duration: MS }} onmouseenter={pausar} onmouseleave={contar}><span>{e.aviso.texto}</span>{#if e.aviso.deshacer}<button onclick={deshacer} onfocus={pausar} onblur={contar}>{T`Deshacer`}</button>{/if}</div>
{/if}
{/if}

<style>
  .todo{height:100vh;display:flex}.columna{flex:1;min-width:0;display:flex;flex-direction:column}
  .banda{display:flex;flex-wrap:wrap;gap:10px 12px;align-items:center;padding:14px 24px 12px;border-bottom:1px solid var(--linea)}
  /* En el programa: se arrastra la ventana por la banda y se deja sitio a minimizar, ampliar y cerrar. */
  .programa .banda{-webkit-app-region:drag;padding-right:calc(100vw - env(titlebar-area-width,100vw) + 14px)}.programa :global(.riel){-webkit-app-region:drag}.programa :global(.riel button){-webkit-app-region:no-drag}
  .quien{margin-right:14px}.quien.solo{margin-right:auto}
  .horizonte{flex:1 1 112px;min-width:0;height:46px;display:flex;gap:min(2px,1%);align-items:flex-end;justify-content:flex-end;margin-right:12px}
  .horizonte button{flex:0 1 13px;min-width:0;padding:0;border:0;border-radius:3px 3px 0 0;background:var(--barra);transition:height .3s,opacity .2s}
  .horizonte button.largo{background:var(--barra-larga)}.horizonte button.muy{background:var(--muy)}.horizonte button:hover{background:var(--palma)}.horizonte button.apagada{opacity:.2}
  h1{font-size:23px;letter-spacing:-.025em}.quien p{color:var(--suave)}
  .busca{flex:0 1 270px;width:auto;min-width:150px}
  .fallo{background:var(--sol);color:var(--en-sol);padding:8px 22px}.fallo button{color:var(--tinta)}
  .cuerpo{flex:1;min-height:0;display:flex}
  .cuerpo h2{font-size:19px}.cuerpo h2 span{font-weight:400;color:var(--suave);margin-left:4px}
  .lado{width:clamp(204px,11vw,300px);flex:none;margin:12px 0 12px 12px;display:flex;flex-direction:column;min-height:0}
  .anota{flex:none;padding:9px 16px;margin-left:auto}
  .salen{flex:1;min-height:0;overflow:auto;background:var(--salen);border-radius:14px;padding:12px 12px 24px;display:flex;flex-direction:column;gap:10px}
  .hueco{border:2px dashed var(--borde);border-radius:8px;padding:26px 14px;text-align:center;color:var(--suave)}
  .encima{box-shadow:inset 0 0 0 3px var(--palma)}
  .pizarra{position:relative;flex:1;min-width:0;overflow:auto;padding:14px 22px 80px}
  .titulo{display:flex;justify-content:space-between;align-items:center;gap:12px;margin-bottom:12px}
  .umbral{display:flex;align-items:center;gap:7px;font-size:15px}
  .umbral button{padding:0;width:30px;height:30px;font-size:18px;line-height:1}.umbral b{min-width:54px;text-align:center}
  .franja+.franja{margin-top:16px}
  h3{margin:0 0 7px;font-size:16px;font-weight:600;display:flex;align-items:center;gap:8px}h3 span{font-weight:400;color:var(--suave)}
  h3 i{width:13px;height:13px;border-radius:3px;background:var(--nivel);box-shadow:inset 0 0 0 1px var(--borde)}h3 i.largo{background:var(--larga);box-shadow:none}h3 i.muy{background:var(--muy);box-shadow:none}
  .irse{padding:6px;border-radius:0 0 13px 13px;border-color:transparent;background:var(--palma);color:var(--en-palma);font-weight:600;font-size:15px}
  .salen .carta{border-radius:13px 13px 0 0}
  /* Todo en la tarjeta va en em: en una pantalla grande crece entera, y más si hay pocos pacientes. */
  .todo{--talla:clamp(16px,13.8px + .16vw,19px)}.todo.pocas{--talla:clamp(16px,11.4px + .335vw,23px)}
  .cartas,.sitio{font-size:var(--talla)}
  .cartas{display:grid;grid-template-columns:repeat(auto-fill,minmax(9.125em,1fr));gap:.56em}
  .pocas .cartas{grid-template-columns:repeat(auto-fill,minmax(12.5em,1fr))}
  .sitio{display:grid;flex:none;grid-template-rows:1fr auto}
  .carta{position:relative;width:100%;min-height:6.7em;padding:.7em .8em;text-align:left;display:flex;flex-direction:column;border:1px solid var(--linea);border-radius:13px;overflow:hidden;cursor:grab;line-height:1.24;background:var(--hoja);box-shadow:var(--sombra);transition:transform .18s var(--curva),box-shadow .18s,border-color .18s}
  /* La barra de arriba se llena con los días, hasta el límite que ella pone. */
  .carta::before{content:"";position:absolute;inset:0 auto auto 0;height:4px;width:var(--lleno);border-radius:0 4px 4px 0;background:var(--barra);transition:width .5s var(--curva)}.carta.largo::before{background:var(--barra-larga)}.carta.muy::before{background:var(--muy)}
  .carta:hover{transform:translateY(-3px);box-shadow:var(--sombra2);border-color:color-mix(in srgb,var(--palma) 45%,var(--linea))}.carta:active{cursor:grabbing}
  .carta.abierta{border-color:var(--palma);box-shadow:0 0 0 2px var(--palma)}
  .arriba{display:flex;align-items:baseline;gap:4px;font-family:var(--cifra)}.arriba b{font-size:1.75em;line-height:1;font-weight:680;letter-spacing:-.04em}.largo .arriba b{color:var(--en-larga)}.muy .arriba b{color:var(--hibisco)}.arriba small{font-size:.875em}
  .arriba i{margin-left:auto;font-style:normal;font-size:.94em;font-weight:600;text-align:right;overflow-wrap:anywhere;line-height:1.1;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;max-width:6.1em}
  .nombre{font-weight:600;font-size:.97em;margin-top:.2em;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden;overflow-wrap:anywhere;flex:none}
  .nombre small{font-size:.9em}
  .dx{color:var(--suave);font-size:.875em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;flex:none}
  .falta{font-size:.875em;line-height:1.3;margin-top:auto;padding-top:.55em;flex:none}.falta span{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;overflow-wrap:anywhere}.falta b{font-weight:600}
  .senas{display:flex;flex-wrap:wrap;gap:4px;margin-top:.35em}.senas i{font-style:normal;font-size:.8em;font-weight:600;border-radius:99px;padding:0 .65em;line-height:1.6;background:color-mix(in srgb,var(--hibisco) 14%,transparent);color:var(--hibisco)}
  .compacta .cartas{grid-template-columns:1fr;gap:4px}.compacta .pizarra .carta{display:grid;grid-template-columns:190px minmax(0,1.2fr) minmax(0,1.2fr) 146px minmax(0,1.5fr);align-items:center;gap:14px;min-height:0;padding:7px 14px;font-size:14.5px;border-radius:9px}.compacta .pizarra .carta>*{margin:0;padding:0}.compacta .pizarra .falta{grid-column:5}.compacta .pizarra .arriba b{font-size:1.25em}.compacta .pizarra .carta:hover{transform:none}
  :global(.vuelo){position:fixed;z-index:6;pointer-events:none;display:flex;flex-direction:column;border-radius:10px;overflow:hidden;line-height:1.22;box-shadow:0 14px 30px #0b2f2655}
  .vacio{text-align:center;padding:60px 20px 0;font-size:20px;color:var(--suave)}
  @media(prefers-reduced-motion:no-preference){.nueva{animation:llega .7s ease-out}@keyframes llega{0%{transform:scale(.7)}60%{transform:scale(1.06)}}}
  .tambien{text-align:center;margin-top:18px}
  .aviso{position:fixed;left:50%;translate:-50% 0;bottom:18px;z-index:5;display:flex;gap:16px;align-items:center;min-height:50px;max-width:92vw;background:var(--banda);color:var(--banda-texto);border-radius:12px;box-shadow:var(--sombra2);padding:8px 10px 8px 18px}
  .aviso button{background:transparent;border-color:var(--sol);color:var(--sol);font-weight:600}
  .aviso.conpanel{left:calc((100vw - 430px) / 2);max-width:calc(100vw - 460px)}
  @media(max-width:1180px){.horizonte{display:none}.quien{margin-right:auto}.busca{flex:1 1 110px;width:auto;min-width:0;max-width:270px}}
  @media(max-width:760px){.aviso.conpanel{left:50%;max-width:92vw}.lado{margin:12px}.todo{flex-direction:column;height:auto;min-height:100vh}.inicio{flex:none}.cuerpo{flex-direction:column}.lado{width:auto}.salen{padding-bottom:14px}.pizarra{overflow:visible}.busca{flex:1 0 100%;max-width:none}}
</style>
