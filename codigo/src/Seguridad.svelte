<script>
  /* Contraseña de la base de datos (solo en el programa). */
  import { e, programa, ponerEstado, bloquear } from './almacen.svelte.js';
  import { T } from './idioma.js';
  let { antes } = $props();
  let modo = $state(''), a = $state(''), b = $state(''), vieja = $state(''), sola = $state(true), entiendo = $state(false), ocupado = $state(false), falla = $state(''), hecho = $state('');
  const cerrar = () => { modo = ''; a = b = vieja = ''; entiendo = false; falla = ''; };
  const refrescar = () => { e.seguridad = programa.seguridad(); ponerEstado(programa.estado()); };
  async function enviar(x) {
    x.preventDefault(); falla = hecho = '';
    if (modo !== 'quitar' && (a.length < 12 || a !== b)) { falla = T`Repite la misma contraseña de 12 caracteres o más.`; return; }
    if (modo === 'poner' && !entiendo) { falla = T`Marca que la has apuntado: sin ella no hay forma de abrir la lista.`; return; }
    if (!antes()) return;
    ocupado = true;
    try {
      if (modo === 'poner') {
        const r = await programa.cifrar(a, sola);
        hecho = [T`La lista, su historial y las copias diarias ya están cifrados.`, r.mal.length && T`No se pudieron cifrar estas copias diarias: ${r.mal.join(', ')}.`, r.danadas && T`Quedan bases dañadas antiguas sin cifrar en la carpeta de datos.`, r.usbMal ? T`La copia de la USB no se pudo cifrar: configúrala en «Copias».` : e.archivo && T`Las copias que ya estaban en «${e.archivo}» siguen sin cifrar: bórralas si no las necesitas.`].filter(Boolean).join(' ');
      } else if (modo === 'cambiar') { if (!await programa.cambiarFrase(vieja, a)) { falla = T`La contraseña de ahora no es esa.`; ocupado = false; return; } hecho = T`Contraseña cambiada. Las copias de la USB hechas antes se abren con la anterior.`; }
      else { const mal = await programa.descifrar(vieja); if (!mal) { falla = T`Esa no es la contraseña.`; ocupado = false; return; } hecho = T`La base ya no está cifrada. La copia de la USB sigue cifrada.`; }
      refrescar(); cerrar();
    } catch { falla = T`No se pudo completar la operación.`; refrescar(); }
    ocupado = false;
  }
  const recordar = async si => { try { e.seguridad = { ...e.seguridad, ...await programa.recordar(si) }; } catch { falla = T`No se pudo completar la operación.`; } };
</script>

<section aria-labelledby="tSeg"><h3 id="tSeg">{T`Contraseña de la lista`}</h3>
  <p class="suave">{e.seguridad.cifrada ? T`Cifrada con AES-256. Sin la contraseña, nadie puede leer los nombres ni los datos, aunque copie los archivos.` : T`Ahora cualquiera que use esta laptop o copie la carpeta puede leer la lista. Con contraseña queda cifrada.`}</p>
  {#if hecho}<p class="nota" role="status">{hecho}</p>{/if}
  {#if !modo}
    {#if e.seguridad.cifrada}
      {#if e.seguridad.llavero}<label class="si"><input type="checkbox" checked={e.seguridad.sola} onchange={x => recordar(x.currentTarget.checked)}> {T`Abrir sin pedirla al entrar con mi cuenta de Windows`}</label>{/if}
      <div class="par"><button class="principal" onclick={() => { if (antes()) bloquear(); }}>{T`Bloquear ahora`}</button><button onclick={() => { modo = 'cambiar'; }}>{T`Cambiar contraseña`}</button><button onclick={() => { modo = 'quitar'; }}>{T`Quitar contraseña`}</button></div>
    {:else}<button class="principal" disabled={!!e.roto} onclick={() => { modo = 'poner'; }}>{T`Poner contraseña`}</button>{/if}
  {:else}
    <form onsubmit={enviar}>
      {#if modo !== 'poner'}<label>{T`Contraseña de ahora`}<input type="password" autocomplete="off" bind:value={vieja}></label>{/if}
      {#if modo !== 'quitar'}<label>{T`Contraseña nueva, 12 caracteres o más`}<input type="password" autocomplete="new-password" bind:value={a}></label><label>{T`Repítela`}<input type="password" autocomplete="new-password" bind:value={b}></label>{/if}
      {#if modo === 'poner'}
        <p class="nota">{T`Apúntala en un lugar seguro. Si se pierde, nadie puede recuperar la lista ni las copias cifradas.`}</p>
        <label class="si"><input type="checkbox" bind:checked={entiendo}> {T`La he apuntado`}</label>
        {#if e.seguridad.llavero}<label class="si"><input type="checkbox" bind:checked={sola}> {T`Abrir sin pedirla al entrar con mi cuenta de Windows`}</label>{/if}
      {/if}
      {#if falla}<p class="error" role="alert">{falla}</p>{/if}
      <div class="par"><button class="principal" disabled={ocupado}>{ocupado ? T`Un momento…` : modo === 'poner' ? T`Cifrar mi lista` : modo === 'cambiar' ? T`Cambiar contraseña` : T`Quitar contraseña`}</button><button type="button" disabled={ocupado} onclick={cerrar}>{T`Cancelar`}</button></div>
    </form>
  {/if}
</section>

<style>
  section{border-top:1px solid var(--linea);padding:14px 0 6px;display:grid;gap:10px;justify-items:start}h3{font-size:17px}.suave{font-size:14.5px}
  form{display:grid;gap:10px;width:100%}label{font-size:14.5px;font-weight:600}label input:not([type=checkbox]){margin-top:3px;font-weight:400}.si{display:flex;gap:9px;align-items:center;font-weight:400;cursor:pointer}
  .par{display:flex;flex-wrap:wrap;gap:8px}
</style>
