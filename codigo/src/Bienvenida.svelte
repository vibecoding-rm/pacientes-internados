<script>
  /* Primera pantalla: la ficha de muestra se llena sola y, al escribir en la barra, pasa a ser la del paciente. */
  import { diasEntre, enDias, tono, revisar, camaBien } from './logica.js';
  import { T, idioma } from './idioma.js';
  let { hablar, saludo, noche, borrador, hoy, umbral, huboPacientes, restaurar, quieto } = $props();
  const META = 9;
  let cuenta = $state(0);
  $effect(() => {
    if (quieto) { cuenta = META; return; }
    let t; const paso = () => { if (cuenta < META) { cuenta++; t = setTimeout(paso, 190); } };
    t = setTimeout(paso, 900); return () => clearTimeout(t);
  });
  const suya = $derived(!!borrador.nombre.trim());
  const n = $derived(suya ? (revisar('ingreso', borrador.ingreso, {}, hoy) ? 0 : diasEntre(borrador.ingreso, hoy)) : cuenta);
  const f = $derived(suya ? { ...borrador, cama: camaBien(borrador.cama) } : { nombre: T`María Silva`, cama: T`Cama 12`, diagnostico: T`Neumonía` });
  /* Horizonte de fichas: [alto en %, tono] */
  const torres = [[34,1],[52,2],[41,1],[66,3],[30,2],[48,1],[74,4],[38,2],[57,1],[28,3],[45,2],[63,1],[36,2],[80,4],[50,1],[32,2],[60,3],[43,1],[70,2],[35,1],[54,4],[40,2]];
</script>

<main class="bienvenida">
  <div class="astro" class:luna={noche} aria-hidden="true"></div>
  <div class="horizonte" aria-hidden="true">{#each torres as [h, tono], i}<i class={'t' + tono} style:height={h + '%'} style:animation-delay={i * 28 + 'ms'}></i>{/each}</div>
  <div class="centro">
    <div class="texto">
      <h1>{saludo}</h1>
      <p class="lema">{huboPacientes ? T`No queda nadie internado. Anota al próximo cuando llegue.` : T`Anota a tu primer paciente: cada dato en su casilla.`}</p>
      </div>
    <div class="muestra">
      <div class={['ficha', tono(n, umbral)]} style:--lleno={Math.min(100, n / umbral * 100) + '%'}>
        <div class="arriba"><b>{n}</b><span>{n === 1 ? T`día` : T`días`}</span><i>{f.cama}</i></div>
        <strong>{f.nombre}</strong><p>{f.diagnostico}</p>
      </div>
      <p class="pie">{suya ? T`Así quedará en la pizarra.` : T`Ejemplo: se llena con cada día y a los ${enDias(umbral)} cambia de color.`}</p>
      {#if !huboPacientes}<button class="enlace" onclick={restaurar}>{T`Ya tengo una copia de mi lista`}</button>{/if}
      <button class="enlace" lang={idioma === 'pt' ? 'es' : 'pt-BR'} onclick={() => hablar(idioma === 'pt' ? 'es' : 'pt')}>{idioma === 'pt' ? 'Usar en español' : 'Usar em português'}</button>
    </div>
  </div>
</main>

<style>
  .bienvenida{position:relative;isolation:isolate;flex:1;min-width:0;min-height:0;overflow:hidden auto;display:grid;background:var(--banda);color:var(--banda-texto)}
  .centro{align-self:center;justify-self:center;width:min(760px,100%);padding:20px 34px 21vh;display:grid;gap:26px}
  h1{font-size:clamp(36px,4.4vw,58px);text-wrap:balance}
  .lema{font-size:20px;color:var(--banda-suave);margin:10px 0 0;text-wrap:balance}
  .enlace+.enlace{margin-left:26px}
  .enlace{background:none;border:0;padding:6px 0;color:var(--banda-texto);text-decoration:underline;text-underline-offset:4px}
  .ficha{height:180px;max-width:300px;border-radius:14px;padding:16px 20px;color:var(--tinta);display:flex;flex-direction:column;position:relative;overflow:hidden;background:var(--hoja);transition:background-color .35s,color .35s}
  .ficha::before{content:"";position:absolute;inset:auto 0 0;height:var(--lleno);background:linear-gradient(to top,var(--nivel) calc(100% - 34px),transparent);transition:height .25s ease-out,background-color .35s}
  :global(.ficha.largo){color:var(--en-larga);background:var(--larga)}:global(.ficha.largo)::before{background:var(--larga)}:global(.ficha.muy){color:#fff;background:var(--muy)}:global(.ficha.muy)::before{background:var(--muy)}
  .ficha>*{position:relative}
  .arriba{display:flex;align-items:baseline;gap:7px;font-family:var(--cifra)}.arriba b{font-size:64px;line-height:1;font-weight:600;font-variant-numeric:tabular-nums}.arriba span{font-size:20px}
  .arriba i{font-style:normal;font-weight:600;font-size:20px;margin-left:auto;max-width:100px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .ficha strong{font-size:22px;line-height:1.2;margin-top:12px;overflow-wrap:anywhere;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;flex:none}
  .ficha p{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-size:17px}
  .pie{margin-top:12px;color:var(--banda-texto);font-size:15px;min-height:44px}
  .horizonte{position:absolute;z-index:-1;inset:auto 0 0;height:27vh;display:flex;gap:6px;align-items:flex-end;padding:0 6px}
  .horizonte i{flex:1;border-radius:7px 7px 0 0;transform-origin:bottom}
  .t1{background:#1c6453}.t2{background:#26755f}.t3{background:#5aa78a}.t4{background:#a52a4d}
  .astro{position:absolute;z-index:-2;left:53%;bottom:8vh;width:min(24vh,230px);aspect-ratio:1;border-radius:50%;background:var(--sol)}
  .astro.luna{background:#dcebe4;box-shadow:inset 16px -9px 0 #bcd5ca}
  @media(prefers-reduced-motion:no-preference){
    .horizonte i{animation:sube .7s cubic-bezier(.2,.8,.3,1) backwards}.astro{animation:sale 1.1s cubic-bezier(.2,.8,.3,1)}
    @keyframes sube{from{transform:scaleY(0)}}@keyframes sale{from{transform:translateY(60%)}}
  }
  @media(max-width:860px){.centro{padding-inline:20px}.astro{left:auto;right:8%;width:14vh}}
  @media(max-width:760px){.bienvenida{flex:none}.horizonte,.astro{display:none}.lema{margin-top:6px}.centro{padding-block:16px 24px}.muestra .ficha,.pie{display:none}}
  @media(max-width:560px){.horizonte i:nth-child(even){display:none}}
</style>
