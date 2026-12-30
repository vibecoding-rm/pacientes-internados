import {mkdir,readFile,writeFile} from 'node:fs/promises';
await mkdir('dist-lab',{recursive:true});
const html=await readFile('dist/index.html','utf8');
if(!html.includes("connect-src 'none'")) throw Error('CSP');
await writeFile('dist-lab/index.html',html.replace("connect-src 'none'","connect-src http://programa.localhost"));
