import { diasEntre, diasDe } from './logica.js';

type Episodio = { ingreso: string; alta: string; listo: boolean };
export function resumen(lista: Episodio[], hoy: string, meses = 6) {
  const activos = lista.filter(p => !p.alta);
  const media = activos.reduce((s,p) => s + diasDe(p,hoy),0) / activos.length;
  const inicio = new Date(hoy+'T00:00:00Z');
  const mensual = Array.from({length:meses}, (_,i) => {
    const mes = new Date(Date.UTC(inicio.getUTCFullYear(),inicio.getUTCMonth()+i+1-meses,1)).toISOString().slice(0,7);
    return {mes, ingresos: lista.filter(p=>p.ingreso.startsWith(mes)).length,
      altas: lista.filter(p=>p.alta?.startsWith(mes)).length};
  });
  const reciente = (f:string) => !!f && diasEntre(f,hoy)>=0 && diasEntre(f,hoy)<7;
  return {mensual, media: activos.length ? media.toFixed(1).replace('.', ',') : '—',
    entradas: lista.filter(p=>reciente(p.ingreso)).length,
    salidas: lista.filter(p=>reciente(p.alta)).length,
    listos: activos.filter(p=>p.listo).length};
}
