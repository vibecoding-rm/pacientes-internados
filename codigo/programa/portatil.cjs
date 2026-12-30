// Identidad distinta para no compartir userData con la edición instalada.
const {build,Platform,Arch} = require('electron-builder');
const fs = require('node:fs');
const path = require('node:path');
const producto='Yaydeling Prueba';
const original=require('./package.json');
const dir=path.join(__dirname,'salida','edicion-prueba');
fs.mkdirSync(dir,{recursive:true});
for(const archivo of original.build.files) fs.copyFileSync(path.join(__dirname,archivo),path.join(dir,archivo));
const paquete={...original,name:'yaydeling-prueba',productName:producto,version:original.version};
delete paquete.build;
fs.writeFileSync(path.join(dir,'package.json'),JSON.stringify(paquete));
build({
  targets:Platform.WINDOWS.createTarget(['portable'],Arch.x64),
  projectDir:dir,publish:'never',
  config:{
    appId:'app.yaydeling.prueba',productName:producto,
    electronVersion:original.devDependencies.electron,
    files:original.build.files, electronLanguages:original.build.electronLanguages,
    directories:{output:path.join(__dirname,'salida','portatil')},
    win:{icon:'icono.png',signAndEditExecutable:process.platform==='win32',signExecutable:false},
    portable:{artifactName:'Yaydeling-Prueba-x64.exe'}
  }
}).catch(err=>{console.error(err);process.exitCode=1;});
