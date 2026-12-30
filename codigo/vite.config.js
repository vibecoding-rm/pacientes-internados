import { defineConfig } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { viteSingleFile } from 'vite-plugin-singlefile';
/* Avisos de estilo de Svelte que no son errores; los de accesibilidad y los demás sí se ven. */
const CALLAR = new Set(['class_directive_deprecated', 'const_tag_deprecated']);
export default defineConfig({ plugins: [svelte({ configFile: false, onwarn: (a, seguir) => { if (!CALLAR.has(a.code)) seguir(a); } }), viteSingleFile()] });
