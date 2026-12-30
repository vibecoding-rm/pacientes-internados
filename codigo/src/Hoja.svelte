<script>
  /* La lista en papel: solo se ve al imprimir o al hacer el PDF. */
  import { e } from './almacen.svelte.js';
  import { diasDe, partirMed, fechaCorta, plural, paraLista } from './logica.js';
  const l = $derived(paraLista(e.datos.pacientes, e.hoy)), altas = $derived(e.hoja === 'altas'), lista = $derived(altas ? l.altas : l.dentro);
</script>

<div class="hoja">
  <h1>{altas ? 'Pacientes con alta' : 'Pacientes internados'}, {fechaCorta(e.hoy)}</h1>
  <p>{plural(lista.length, 'paciente', 'pacientes')}{altas ? ', del alta más reciente a la más antigua' : ', de más a menos días'}.</p>
  <table>
    <thead><tr><th>Días</th>{#if !altas}<th>Cama</th>{/if}<th>Paciente</th><th>Ingreso</th>{#if altas}<th>Alta</th>{/if}<th>Diagnóstico</th><th>Medicamentos</th></tr></thead>
    <tbody>{#each lista as p (p.id)}
      <tr><td class="n">{diasDe(p, e.hoy)}</td>{#if !altas}<td class="c">{p.cama}</td>{/if}
        <td><b>{p.nombre}</b>{#if p.edad !== ''}, {plural(p.edad, 'año', 'años')}{/if}{#if p.cpf}<br>CPF {p.cpf}{/if}{#if p.listo && !altas}<br>Puede salir{/if}</td>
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
