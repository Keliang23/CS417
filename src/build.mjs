import { build } from 'esbuild'
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
process.chdir(fileURLToPath(new URL('.',import.meta.url)))
const target = process.argv[2] || '..'
const license=readFileSync('node_modules/three/LICENSE','utf8')
const bundle=await build({write:false,absWorkingDir:process.cwd(),entryPoints:['scene.js'],bundle:true,minify:true,format:'iife',globalName:'StudioXR',target:'es2020',outfile:target+'/studio.js',legalComments:'none',banner:{js:'/*! Three.js\n'+license+'*/'}})
writeFileSync(bundle.outputFiles[0].path,bundle.outputFiles[0].text.replace(/[ \t]+$/gm,''))
