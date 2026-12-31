<script>
  /* Paciente nuevo: una casilla por dato. El borrador vive en App, así cerrar a medias no pierde nada. */
  import { e } from './almacen.svelte.js';
  import { tick } from 'svelte';
  import { tono, diasEntre, restar, formatoCpf, cpfValido, digitos, normal, revisar, medDeEntrada, separarFecha, fechaCorta, fraseIngreso, cuando, camaBien, quienOcupa } from './logica.js';
  import { T } from './idioma.js';
  let { b, guardar, cerrar, primera, ultimo, nota } = $props();
  let errores = $state({}), caja;
  const bien = $derived(!revisar('ingreso', b.ingreso, {}, e.hoy));
  const n = $derived(bien ? diasEntre(b.ingreso, e.hoy) : 0);
  const med = $derived(medDeEntrada(b.medicamento, b.ingreso, e.hoy));
  const mismos = $derived(b.nombre.trim() ? e.datos.pacientes.filter(p => normal(p.nombre) === normal(b.nombre)) : []);
  const mismo = $derived(mismos.find(p => !p.alta)), antes = $derived(mismos.reduce((m, p) => p.alta > (m?.alta || '') ? p : m, null));
  const ocupa = $derived(quienOcupa(e.datos.pacientes, b.cama));
  const otroDia = $derived(b.dia !== e.hoy);
  /* El mismo CPF: primero quien siga internado; si no, su última alta. */
  const delCpf = $derived.by(() => {
    if (!cpfValido(b.cpf)) return null;
    const l = e.datos.pacientes.filter(p => digitos(p.cpf) === digitos(b.cpf));
    return l.find(p => !p.alta) || l.sort((x, y) => y.alta.localeCompare(x.alta))[0] || null;
  });
  const usar = p => { b.nombre = p.nombre; b.edad = String(p.edad); b.cpf = p.cpf; if (p.direccion) b.direccion = p.direccion; };
  $effect(() => { if (innerWidth > 760 || !primera) caja.focus({ preventScroll: true }); });
  const mira = c => { errores[c] = c === 'medicamento' ? (bien ? med.error : '') : revisar(c, String(b[c]).trim(), {}, e.hoy); return errores[c]; };
  function enviar(x) {
    x.preventDefault();
    const mal = ['nombre', 'edad', 'ingreso', 'medicamento'].filter(mira);
    if (mal.length) { const c = x.currentTarget.elements[mal[0]]; c.focus(); tick().then(() => c.closest('label').scrollIntoView({ block: 'center' })); return; }
    if (guardar({ ...b, medicamento: med.linea })) { errores = {}; caja.focus(); }
  }
  const atributos = c => ({ id: 'n-' + c, name: c, autocomplete: 'off', 'aria-invalid': !!errores[c], 'aria-describedby': errores[c] ? 'nerr-' + c : undefined, oninput: () => { errores[c] = ''; } });
</script>

{#snippet err(c)}{#if errores[c]}<span class="error" id={'nerr-' + c}>{errores[c]}</span>{/if}{/snippet}

<aside class="nuevo" class:primera aria-label={T`Paciente nuevo`}>
  <header class={tono(n, e.datos.umbral)}>
    <div class="dias"><b>{n}</b>{n === 1 ? T`día` : T`días`}</div>
    <h2>{b.nombre.trim() || T`Paciente nuevo`}</h2>
    {#if !primera}<button type="button" onclick={cerrar}>{T`Cerrar`}</button>{/if}
  </header>
  <form onsubmit={enviar} novalidate>
    <div class="cuerpo campos">
      {#if ultimo}<p class="c6 nota hecho">{T`${ultimo} Puedes anotar a otro.`}</p>{/if}
      {#if nota}<p class="c6 nota">{nota}</p>{:else if otroDia}<p class="c6 nota">{T`Empezaste esta ficha otro día. Revisa la fecha de internación.`}</p>{/if}
      <label class="c4">{T`Nombre`}<input bind:this={caja} maxlength="150" bind:value={b.nombre} {...atributos('nombre')}>{@render err('nombre')}</label>
      <label class="c2">{T`Edad`}<input inputmode="numeric" maxlength="3" bind:value={b.edad} {...atributos('edad')}>{@render err('edad')}</label>
      {#if mismo}<p class="c6 nota">{T`Ya hay alguien internado con ese nombre.`}</p>{:else if antes && antes !== delCpf}<p class="c6 nota">{T`Ya hubo alguien con ese nombre, con alta el ${fechaCorta(antes.alta)}.`}</p>{/if}
      <div class="c6 ingreso">
        <label>{T`Fecha de internación`}<input type="date" max={e.hoy} bind:value={b.ingreso} {...atributos('ingreso')} oninput={() => { errores.ingreso = ''; b.dia = e.hoy; }}></label>
        <button type="button" aria-pressed={b.ingreso === e.hoy} onclick={() => { b.ingreso = e.hoy; b.dia = e.hoy; errores.ingreso = ''; }}>{T`Hoy`}</button>
        <button type="button" aria-pressed={b.ingreso === restar(e.hoy, 1)} onclick={() => { b.ingreso = restar(e.hoy, 1); b.dia = e.hoy; errores.ingreso = ''; }}>{T`Ayer`}</button>
        {@render err('ingreso')}
      </div>
      {#if bien}<p class="c6 frase">{fraseIngreso(b.ingreso, e.hoy)}</p>{/if}
      <label class="c3">{T`Cama o sector`}<input maxlength="60" bind:value={b.cama} {...atributos('cama')}></label>
      <label class="c3">CPF<input inputmode="numeric" maxlength="14" bind:value={b.cpf} {...atributos('cpf')} oninput={() => { b.cpf = formatoCpf(b.cpf); }}></label>
      {#if ocupa}<p class="c6 nota">{T`«${camaBien(b.cama)}» ya la tiene ${ocupa.nombre}.`}</p>{/if}
      {#if digitos(b.cpf).length === 11 && !cpfValido(b.cpf)}<p class="c6 nota">{T`Revisa el CPF: los números no cuadran.`}</p>
      {:else if delCpf && !delCpf.alta}<p class="c6 nota">{T`Este CPF ya está en la ficha de ${delCpf.nombre}, que sigue internado.`}</p>
      {:else if delCpf}<div class="c6 nota volvio"><span>{T`${delCpf.nombre} ya estuvo aquí, con alta el ${fechaCorta(delCpf.alta)}.`}</span>{#if normal(b.nombre) !== normal(delCpf.nombre)}<button type="button" onclick={() => usar(delCpf)}>{T`Usar sus datos`}</button>{/if}</div>{/if}
      <label class="c6">{T`Dirección`}<input maxlength="300" bind:value={b.direccion} {...atributos('direccion')}></label>
      <label class="c6">{T`Diagnóstico`}<textarea rows="1" maxlength="3000" bind:value={b.diagnostico} {...atributos('diagnostico')}></textarea></label>
      <label class="c6">{T`Medicamento que se le dio`}<input maxlength="300" bind:value={b.medicamento} {...atributos('medicamento')}>{@render err('medicamento')}</label>
      {#if separarFecha(b.medicamento, e.hoy).texto && !errores.medicamento && bien}<p class="c6 frase">{med.error || (med.fecha ? T`Se anotará con fecha de ${cuando(med.fecha, e.hoy)}.` : T`Quedará sin fecha. Si la sabes, ponla delante: 28/12 dipirona.`)}</p>{/if}
    </div>
    <footer><button class="principal" disabled={!!e.roto}>{T`Guardar paciente`}</button><p class="suave">{T`Solo el nombre es obligatorio.`}</p></footer>
  </form>
</aside>

<style>
  aside{width:430px;flex:none;background:var(--hoja);color:var(--tinta);display:flex;flex-direction:column;min-height:0;border-left:1px solid var(--linea)}
  header{flex:none;display:flex;align-items:center;gap:16px;background:var(--nivel);padding:7px 18px 8px;transition:background-color .3s}
  header.largo{background:var(--larga);color:var(--en-larga)}header.muy{background:var(--muy);color:#fff}
  header button{align-self:flex-start;background:transparent;color:inherit;border-color:currentColor;padding:2px 11px;font-size:14.5px}
  .dias{text-align:center;line-height:1;font-size:16px;min-width:44px}  .dias b{display:block;font-size:44px;font-weight:600;line-height:.95;font-variant-numeric:tabular-nums}
  h2{flex:1;min-width:0;font-size:24px;overflow-wrap:anywhere;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
  form{flex:1;min-height:0;display:flex;flex-direction:column}
  .cuerpo{flex:1;min-height:0;overflow:auto;padding:10px 18px}
  .volvio{display:flex;gap:10px;align-items:center;justify-content:space-between}.volvio button{flex:none;padding:4px 10px}
  .ingreso{display:flex;flex-wrap:wrap;gap:8px;align-items:flex-end}.ingreso label{flex:1}.ingreso .error{flex-basis:100%;font-size:14px}
  .ingreso button{padding-block:6px}.ingreso button[aria-pressed=true]{background:var(--nivel);border-color:var(--palma);font-weight:600}
  p.suave{font-size:14px}
  footer{flex:none;padding:9px 18px 8px;border-top:1px solid var(--linea)}footer button{width:100%;font-size:18px;padding-block:10px}footer p{margin-top:3px;text-align:center}
  @media(max-width:760px){aside{position:fixed;inset:env(titlebar-area-height,0) 0 0;width:auto;z-index:4}aside.primera{position:static}}
  @media(max-height:480px){aside{overflow:auto}form{flex:none}.cuerpo{flex:none;overflow:visible}}
</style>
