<script>
  /* La lista en papel: solo se ve al imprimir o al hacer el PDF. */
  import { e } from './almacen.svelte.js';
  import { diasDe, partirMed, fechaCorta, plural, paraLista, verCama } from './logica.js';
  import { T } from './idioma.js';
  const l = $derived(paraLista(e.datos.pacientes, e.hoy)), altas = $derived(e.hoja === 'altas'), lista = $derived(altas ? l.altas : l.dentro);
</script>

<div class="hoja">
  <h1>{altas ? T`Pacientes con alta` : T`Pacientes internados`}, {fechaCorta(e.hoy)}</h1>
  <p>{plural(lista.length, T`paciente`, T`pacientes`)}{altas ? T`, del alta más reciente a la más antigua` : T`, de más a menos días`}.</p>
  <table>
    <thead><tr><th>{T`Días`}</th>{#if !altas}<th>{T`Cama`}</th>{/if}<th>{T`Paciente`}</th><th>{T`Ingreso`}</th>{#if altas}<th>Alta</th>{/if}<th>{T`Diagnóstico`}</th><th>{T`Medicamentos`}</th></tr></thead>
    <tbody>{#each lista as p (p.id)}
      <tr><td class="n">{diasDe(p, e.hoy)}</td>{#if !altas}<td class="c">{verCama(p.cama)}</td>{/if}
        <td><b>{p.nombre}</b>{#if p.edad !== ''}, {plural(p.edad, T`año`, T`años`)}{/if}{#if p.cpf}<br>CPF {p.cpf}{/if}{#if p.listo && !altas}<br>{T`Puede salir`}{/if}{#if p.falta && !altas}<br>{T`Falta:`} {p.falta}{/if}</td>
        <td class="f">{fechaCorta(p.ingreso)}</td>{#if altas}<td class="f">{fechaCorta(p.alta)}</td>{/if}<td class="texto">{p.diagnostico}</td>
        <td>{#each partirMed(p.medicamento) as m (m.clave)}<div>{m.fecha ? fechaCorta(m.fecha).slice(0, 5) + ' ' : ''}{m.texto}</div>{/each}</td></tr>
    {/each}</tbody>
  </table>
</div>

<style>
  .hoja{display:none}
  @media print{
    .hoja{display:block;color:#000;background:#fff;font:10.5pt/1.35 "Segoe UI",sans-serif}
    h1{font-size:16pt}p{margin:2pt 0 8pt}
    table{width:100%;border-collapse:collapse}th{text-align:left;border-bottom:1.5pt solid #000;padding:3pt 5pt}
    td{vertical-align:top;border-bottom:.5pt solid #888;padding:4pt 5pt;overflow-wrap:anywhere}.n{font-weight:700;font-size:13pt}.texto{white-space:pre-wrap}.f{white-space:nowrap}.c{min-width:62pt}
    tr{break-inside:avoid}th:nth-last-child(1){width:30%}th:nth-last-child(2){width:20%}
  }
</style>
