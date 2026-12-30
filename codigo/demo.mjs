import {readFile,writeFile} from 'node:fs/promises';
function iniciarDemo(ejemplos){
  const datos=new Map();
  if(sessionStorage.getItem('demo-lang')) datos.set('pacientes-idioma',sessionStorage.getItem('demo-lang'));
  Object.defineProperty(window,'localStorage',{value:{
    getItem:k=>datos.get(k)??null,setItem:(k,v)=>{ datos.set(k,String(v)); if(k==='pacientes-idioma') sessionStorage.setItem('demo-lang',v); },removeItem:k=>datos.delete(k)
  }});
  localStorage.setItem('pacientes-internados-v2',JSON.stringify(ejemplos()));
  document.title='DEMO · Datos ficticios';
}
function ejemplos(){
  const fecha=n=>new Date(Date.now()-n*86400000).toLocaleDateString('sv-SE');
  const nombres=['Alba M.','Simón A.','Clara P.','Irene G.','Nicolás L.','Hugo R.','Rosa S.','Adrián C.','Inés V.','Diego D.','Sofía B.','Víctor T.','Laura N.','Daniela F.','Bruno E.','Mario J.'];
  const pacientes=nombres.map((nombre,i)=>({
    id:'demo'+i,nombre,edad:29+i*2,cama:String(101+i),cpf:'',listo:i===4||i===8,
    diagnostico:['Neumonía','Posoperatorio','Fractura de radio','Infección urinaria'][i%4],
    falta:['Radiografía','Evaluación','Control; Informe','Laboratorio',''][i%5],
    alta:'',ingreso:fecha([21,18,16,14,10,12,11,10,9,8,6,5,4,3,2,1][i]),medicamento:''
  }));
  for(let i=1;i<20;i++) pacientes.push({...pacientes[0],id:'h'+i,nombre:'Ejemplo '+i,ingreso:fecha(i*8),alta:fecha(i*8-3)});
  const n=new Date(), hora=h=>{const t=new Date(n.getTime()+h*36e5);return String(t.getHours()).padStart(2,'0')+':00';}, dia=m=>new Date(Date.now()+m*86400000).toLocaleDateString('sv-SE');
  const trat=(id,nombre,dosis,via,horas)=>({id,nombre,dosis,via,horas:[...new Set(horas)].sort(),inicio:fecha(1)+' 06:00',fin:'',tomas:[]});
  Object.assign(pacientes[0],{alergias:'Penicilina',pase:{estado:'grave',nota:'Oxígeno por cánula. Avisar si baja de 90.'},tratamientos:[trat('t1','Ceftriaxona','1 g','intravenosa',[hora(-1),hora(11)]),trat('t2','Dipirona','500 mg','oral',[])],
    evoluciones:[{id:'e1',cuando:fecha(1)+' 09:10',texto:'Tos con menos flema. Come bien.',ta:'130/80',fc:'92',temp:'37,8',sat:'92'},{id:'e2',cuando:fecha(0)+' 00:05',texto:'Afebril desde ayer.',ta:'120/75',fc:'84',temp:'36,7',sat:'94'}],medicamento:fecha(1).split('-').reverse().join('/')+': Suero 500 ml'});
  Object.assign(pacientes[1],{pase:{estado:'vigilar',nota:'Curación a las 18 h.'},tratamientos:[trat('t3','Enoxaparina','40 mg','subcutánea',[hora(3)])]});
  Object.assign(pacientes[4],{pase:{estado:'estable',nota:''}}); pacientes[2].alergias='Látex';
  const agenda=[{id:'a1',fecha:dia(0),hora:'10:30',tipo:'examen',titulo:'Radiografía de tórax',paciente:'demo0',hecho:false},{id:'a2',fecha:dia(0),hora:'',tipo:'familia',titulo:'Hablar con la familia',paciente:'demo4',hecho:true},{id:'a3',fecha:dia(1),hora:'08:00',tipo:'procedimiento',titulo:'Cambio de yeso',paciente:'demo2',hecho:false},{id:'a4',fecha:dia(3),hora:'',tipo:'alta',titulo:'Alta prevista',paciente:'demo8',hecho:false},{id:'a5',fecha:dia(-2),hora:'09:00',tipo:'consulta',titulo:'Interconsulta',paciente:'demo3',hecho:false}];
  return {app:'pacientes-internados',v:2,umbral:7,ultimaCopia:fecha(0),pacientes,unidades:[{nombre:'Clínica',camas:Array.from({length:12},(_,i)=>String(101+i))},{nombre:'Cirugía',camas:Array.from({length:8},(_,i)=>String(113+i))}],agenda,guardias:[]};
}
await writeFile('dist/Ejemplos.json',JSON.stringify(ejemplos(),null,2));
const html=await readFile('dist/index.html','utf8');
await writeFile('dist/Demo.html',html.replace('</head>',`<script>(${iniciarDemo.toString()})(${ejemplos.toString()})</script></head>`).replace('<body>','<body><style>@media print{.demo{display:none}}</style><div class="demo" style="background:#12302f;color:white;font:13px system-ui;text-align:center;padding:4px">DEMO · Datos ficticios · Los cambios se pierden al recargar</div><style>.todo.todo{height:calc(100vh - 26px)}</style>'));
