<script>
  /* Los informes en papel: solo se ven al imprimir o al hacer el PDF. e.hoja: internados, altas, guardia, guardia:<id> o paciente:<id>. */
  import { e } from './almacen.svelte.js';
  import { diasDe, partirMed, fechaCorta, plural, enDias, paraLista, verCama } from './logica.js';
  import { renglones, nombreTrat, activo, pendientesDe } from './clinica.ts';
  import { T, LOC } from './idioma.js';
  const [que, id] = $derived(e.hoja.split(':')), l = $derived(paraLista(e.datos.pacientes, e.hoy)), altas = $derived(que === 'altas'), lista = $derived(altas ? l.altas : l.dentro);
  const p = $derived(que === 'paciente' ? e.datos.pacientes.find(x => x.id === id) : null);
  const g = $derived(que !== 'guardia' ? null : id ? e.datos.guardias?.find(x => x.id === id) : { cuando: e.ahora, entrega: '', recibe: '', nota: '', pacientes: renglones(e.datos.pacientes, e.ahora) });
  const media = $derived(lista.length ? (lista.reduce((s, x) => s + diasDe(x, e.hoy), 0) / lista.length).toFixed(1).replace('.', ',') : '0');
  const estado = { grave: T`Grave`, vigilar: T`Vigilar`, estable: T`Estable` };
  const cuando = m => `${fechaCorta(m.slice(0, 10))} ${m.slice(11)}`, hoyLargo = $derived(new Date(e.hoy + 'T00:00:00Z').toLocaleDateString(LOC(), { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }));
  const signos = x => [x.ta && T`Presión ` + x.ta, x.fc && T`Pulso ` + x.fc, x.temp && T`Temp. ` + x.temp, x.sat && T`Saturación ` + x.sat].filter(Boolean).join(', ');
</script>

{#snippet cabeza(titulo, sub, cifras)}
  <header><div class="logo" aria-hidden="true"><i></i><i></i><i></i></div><div class="t"><h1>{titulo}</h1><p>{sub}</p></div>{#each cifras as [n, t]}<div class="cifra"><b>{n}</b>{t}</div>{/each}</header>
{/snippet}

<div class="hoja" class:vertical={!!p || !!g}>
  {#if p}
    {@render cabeza(p.nombre, T`Resumen de internación, ${hoyLargo}`, [[diasDe(p, e.hoy), T`días`]])}
    <dl>
      <div><dt>{T`Edad`}</dt><dd>{p.edad === '' ? '—' : plural(p.edad, T`año`, T`años`)}</dd></div><div><dt>CPF</dt><dd>{p.cpf || '—'}</dd></div><div><dt>{T`Cama`}</dt><dd>{verCama(p.cama) || '—'}</dd></div>
      <div><dt>{T`Ingreso`}</dt><dd>{fechaCorta(p.ingreso)}</dd></div><div><dt>{T`Alta`}</dt><dd>{p.alta ? fechaCorta(p.alta) : '—'}</dd></div>{#if p.pase?.estado}<div><dt>{T`Estado`}</dt><dd>{estado[p.pase.estado]}</dd></div>{/if}
    </dl>
    {#if p.direccion}<p style="margin-bottom:8px"><b>{T`Dirección`}:</b> {p.direccion}</p>{/if}
    {#if p.alergias}<p class="alergia"><b>{T`Alergias:`}</b> {p.alergias}</p>{/if}
    <h2>{T`Diagnóstico`}</h2><p class="texto">{p.diagnostico || '—'}</p>
    {#if pendientesDe(p).length && !p.alta}<h2>{T`Qué falta para salir`}</h2><p>{pendientesDe(p).join(', ')}</p>{/if}
    {#if p.tratamientos?.length}<h2>{T`Tratamientos`}</h2><table><thead><tr><th>{T`Tratamiento`}</th><th>{T`Horario`}</th><th>{T`Desde`}</th><th>{T`Hasta`}</th><th>{T`Tomas dadas`}</th></tr></thead><tbody>{#each p.tratamientos as t}<tr><td><b>{nombreTrat(t)}</b></td><td>{t.horas.join(', ') || T`Si hace falta`}</td><td class="f">{cuando(t.inicio)}</td><td class="f">{activo(t, e.ahora) ? T`Sigue` : cuando(t.fin)}</td><td>{t.tomas.length}</td></tr>{/each}</tbody></table>{/if}
    {#if p.evoluciones?.length}<h2>{T`Evolución`}</h2><table><tbody>{#each [...p.evoluciones].sort((a, b) => b.cuando.localeCompare(a.cuando)) as x}<tr><td class="f">{cuando(x.cuando)}</td><td class="texto">{#if signos(x)}<b>{signos(x)}</b><br>{/if}{x.texto}</td></tr>{/each}</tbody></table>{/if}
    <h2>{T`Medicamentos dados`}</h2>{#if p.medicamento.trim()}<table><tbody>{#each partirMed(p.medicamento) as m (m.clave)}<tr><td class="f">{m.fecha ? fechaCorta(m.fecha) : T`Sin fecha`}</td><td>{m.texto}</td></tr>{/each}</tbody></table>{:else}<p>—</p>{/if}
    <div class="firma"><span>{T`Nombre y firma`}</span><span>{T`Fecha y hora`}</span></div>
  {:else if g}
    {@render cabeza(T`Pase de guardia`, cuando(g.cuando), [[g.pacientes.length, T`internados`], [g.pacientes.filter(r => r.estado === 'grave').length, T`graves`], [g.pacientes.filter(r => r.estado === 'vigilar').length, T`a vigilar`]])}
    {#if g.nota}<p class="texto general">{g.nota}</p>{/if}
    {#each g.pacientes as r}<article><div><b>{verCama(r.cama) || T`Sin cama`}</b><br>{enDias(r.dias)}{#if r.estado}<br><span class={['e', r.estado]}>{estado[r.estado]}</span>{/if}</div>
      <div><b class="n2">{r.nombre}</b>{#if r.diagnostico}<br>{r.diagnostico}{/if}{#if r.alergias}<br><b>{T`Alergias:`} {r.alergias}</b>{/if}</div>
      <div class="texto">{r.nota}{#if r.falta}<p><b>{T`Falta:`}</b> {r.falta}</p>{/if}{#if r.tomas.length}<p><b>{T`Tomas pendientes:`}</b> {r.tomas.join('; ')}</p>{/if}</div></article>{/each}
    <div class="firma"><span>{T`Entrega`}{g.entrega ? ': ' + g.entrega : ''}</span><span>{T`Recibe`}{g.recibe ? ': ' + g.recibe : ''}</span></div>
  {:else}
    {@render cabeza(altas ? T`Pacientes con alta` : T`Pacientes internados`, hoyLargo + (altas ? T`, del alta más reciente a la más antigua` : T`, de más a menos días`), altas ? [[lista.length, T`altas`], [media, T`días de media`]] : [[lista.length, T`internados`], [lista.filter(x => x.listo).length, T`pueden salir`], [media, T`días de media`]])}
    <table class="lista">
      <thead><tr><th>{T`Días`}</th>{#if !altas}<th>{T`Cama`}</th>{/if}<th>{T`Paciente`}</th><th>{T`Ingreso`}</th>{#if altas}<th>{T`Alta`}</th>{/if}<th>{T`Diagnóstico`}</th><th>{T`Medicamentos`}</th></tr></thead>
      <tbody>{#each lista as x (x.id)}
        <tr><td class="n">{diasDe(x, e.hoy)}</td>{#if !altas}<td class="c">{verCama(x.cama)}</td>{/if}
          <td><b>{x.nombre}</b>{#if x.edad !== ''}, {plural(x.edad, T`año`, T`años`)}{/if}{#if x.cpf}<br>CPF {x.cpf}{/if}{#if x.alergias}<br><b>{T`Alergias:`} {x.alergias}</b>{/if}{#if x.listo && !altas}<br>{T`Puede salir`}{/if}{#if x.falta && !altas}<br>{T`Falta:`} {x.falta}{/if}</td>
          <td class="f">{fechaCorta(x.ingreso)}</td>{#if altas}<td class="f">{fechaCorta(x.alta)}</td>{/if}<td class="texto">{x.diagnostico}</td>
          <td>{#each partirMed(x.medicamento) as m (m.clave)}<div>{m.fecha ? fechaCorta(m.fecha).slice(0, 5) + ' ' : ''}{m.texto}</div>{/each}</td></tr>
      {/each}</tbody>
    </table>
  {/if}
</div>

<style>
  .hoja{display:none}
  @media print{
    .hoja{display:block;color:#14202a;background:#fff;font-size:9.5pt;line-height:1.4;-webkit-print-color-adjust:exact;print-color-adjust:exact}.vertical{page:vertical}
    header{display:flex;align-items:center;gap:12pt;border-bottom:1.5pt solid #00706a;padding-bottom:8pt;margin-bottom:10pt}.t{flex:1}header p{color:#4b5c69}
    .logo{display:flex;align-items:flex-end;gap:2pt;width:20pt;height:22pt}.logo i{flex:1;border-radius:1.5pt;background:#4fae9f;height:45%}.logo i:nth-child(2){height:70%;background:#efb04a}.logo i:nth-child(3){height:100%;background:#a52948}
    h1{font-size:17pt}h2{font-size:11pt;margin:11pt 0 3pt;break-after:avoid;color:#00706a}
    .cifra{text-align:center;font-size:8pt;color:#4b5c69;min-width:46pt}.cifra b{display:block;font-size:16pt;color:#14202a;line-height:1.1}
    table{width:100%;border-collapse:collapse}th{text-align:left;font-size:8.5pt;color:#4b5c69;background:#eef3f4;padding:4pt 6pt}thead{display:table-header-group}
    td{vertical-align:top;border-bottom:.5pt solid #cfd8de;padding:4.5pt 6pt;overflow-wrap:anywhere}.n{font-weight:700;font-size:12.5pt}.texto{white-space:pre-wrap}.f{white-space:nowrap;width:1%}.c{min-width:56pt}
    tr,article,.firma{break-inside:avoid}.lista th:nth-last-child(1){width:30%}.lista th:nth-last-child(2){width:20%}
    dl{display:grid;grid-template-columns:repeat(3,1fr);gap:6pt;margin:0 0 8pt}dt{font-size:8pt;color:#4b5c69}dd{margin:0;font-weight:600}
    .alergia{border:1pt solid #a52948;border-radius:4pt;padding:4pt 8pt;color:#7d1733}
    article{display:grid;grid-template-columns:64pt 150pt 1fr;gap:10pt;border-bottom:.5pt solid #cfd8de;padding:6pt 0}article p{margin-top:2pt}.n2{font-size:11pt}.general{background:#eef3f4;padding:6pt 9pt;border-radius:4pt}
    .e{font-weight:700}.e.grave{color:#a52948}.e.vigilar{color:#8a5200}
    .firma{display:flex;gap:30pt;margin-top:44pt}.firma span{flex:1;border-top:.75pt solid #14202a;padding-top:3pt;font-size:8.5pt}
  }
</style>
