import test from 'node:test';
import assert from 'node:assert/strict';
import {proteger,abrirCopia} from './src/proteccion.js';
import {resumen} from './src/metricas.ts';
test('copia cifrada, contraseña incorrecta, alteración y compatibilidad',async()=>{
  const clave='clave de prueba', plano='{"nombre":"Ficción"}';
  const copia=await proteger(plano,clave);
  assert.ok(!copia.includes('Ficción'));
  assert.equal(await abrirCopia(copia,clave),plano);
  assert.equal(await abrirCopia(plano,''),plano);
  await assert.rejects(abrirCopia(copia,'otra'));
  const cambio=JSON.parse(copia);
  cambio.iv[0]^=1;
  await assert.rejects(abrirCopia(JSON.stringify(cambio),clave));
});
test('métricas entre años y semana inclusiva',()=>{
  const r=resumen([{ingreso:'2025-12-28',alta:'',listo:true},{ingreso:'2025-12-27',alta:'2026-01-03'}],'2026-01-03');
  assert.equal(r.entradas,1);
  assert.equal(r.salidas,1);
  assert.equal(r.media,'6,0');
  assert.equal(r.mensual.at(-2).ingresos,2);
  assert.equal(r.mensual.at(-1).altas,1);
});
import usb from './programa/usb.cjs';
test('USB de Windows compatible con restauración web y sin escritura si falla el almacén',async()=>{
  // Doble del almacén del sistema. No sustituye la prueba de DPAPI en Windows.
  const sistema={isEncryptionAvailable:()=>true,encryptString:s=>Buffer.from(s),decryptString:b=>b.toString()};
  const password='contraseña de prueba', texto=JSON.stringify({pacientes:[{nombre:'Ficción'}]});
  const clave=await usb.preparar(password,sistema);
  const a=usb.cifrar(texto,clave,sistema), b=usb.cifrar(texto,clave,sistema);
  assert.notEqual(a,b);
  assert.equal(await abrirCopia(a,password),texto);
  await assert.rejects(abrirCopia(b,'incorrecta'));
  assert.throws(()=>usb.cifrar(texto,clave,{isEncryptionAvailable:()=>false}));
  assert.throws(()=>usb.cifrar(texto,'',sistema));
  await assert.rejects(usb.preparar('breve',sistema));
});
