// src/ → dist/statics-workshop.html (single file, works offline)
import { readFileSync, writeFileSync, readdirSync, mkdirSync, copyFileSync, existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import esbuild from 'esbuild'
process.chdir(fileURLToPath(new URL('..', import.meta.url)))
const examples = readdirSync('examples').filter(f => f.endsWith('.json')).sort().map(f => JSON.parse(readFileSync('examples/' + f, 'utf8')))
const virtual = { name: 'virtual', setup(b) {
  b.onResolve({ filter: /examples\.mjs$/ }, () => ({ path: 'examples', namespace: 'virtual' }))
  b.onLoad({ filter: /.*/, namespace: 'virtual' }, () => ({ contents: 'export default ' + JSON.stringify(examples), loader: 'js' }))
  b.onResolve({ filter: /^three/ }, () => ({ path: 'three', namespace: 'library' }))
  b.onLoad({ filter: /.*/, namespace: 'library' }, () => ({ contents: 'module.exports = globalThis.__THREE', loader: 'js' }))
} }
const common = { bundle: true, write: false, charset: 'utf8', format: 'iife', target: 'es2022', absWorkingDir: process.cwd() }
const three = (await esbuild.build({ ...common, minify: true, stdin: { resolveDir: process.cwd(), contents: `
import {OrthographicCamera,Scene,Group,WebGLRenderer,HemisphereLight,DirectionalLight,CylinderGeometry,ConeGeometry,BoxGeometry,SphereGeometry,MeshBasicMaterial,MeshStandardMaterial,Mesh,Vector2,Vector3,Matrix4,Quaternion,Shape,ExtrudeGeometry,TubeGeometry,TorusGeometry,CatmullRomCurve3,Box3,GridHelper,Raycaster,Plane,DoubleSide} from 'three'
import {OrbitControls} from 'three/examples/jsm/controls/OrbitControls.js'
globalThis.__THREE={OrthographicCamera,Scene,Group,WebGLRenderer,HemisphereLight,DirectionalLight,CylinderGeometry,ConeGeometry,BoxGeometry,SphereGeometry,MeshBasicMaterial,MeshStandardMaterial,Mesh,Vector2,Vector3,Matrix4,Quaternion,Shape,ExtrudeGeometry,TubeGeometry,TorusGeometry,CatmullRomCurve3,Box3,GridHelper,Raycaster,Plane,DoubleSide,OrbitControls}` } })).outputFiles[0].text
const code = (await esbuild.build({ ...common, entryPoints: ['src/app.mjs'], plugins: [virtual] })).outputFiles[0].text
const g = t => t.replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--')
const license = readFileSync('node_modules/three/LICENSE', 'utf8')
const html = readFileSync('src/page.html', 'utf8').replace('<!--CODE-->', () => `<script>/*! three.js\n${license}*/\n${g(three)}</script>\n<script>\n${g(code)}</script>`)
mkdirSync('dist', { recursive: true }); writeFileSync('dist/statics-workshop.html', html)
// Command line tool: the skill runs it with Node, no installation needed.
await esbuild.build({ entryPoints: ['src/cli.mjs'], bundle: true, platform: 'node', format: 'esm', charset: 'utf8', outfile: 'dist/statics.mjs' })
if (existsSync('skills/statics-workshop')) { mkdirSync('skills/statics-workshop/scripts', { recursive: true }); mkdirSync('skills/statics-workshop/assets', { recursive: true }); copyFileSync('dist/statics.mjs', 'skills/statics-workshop/scripts/statics.mjs'); copyFileSync('dist/statics-workshop.html', 'skills/statics-workshop/assets/statics-workshop.html'); copyFileSync('src/memory.html', 'skills/statics-workshop/assets/memory.html'); mkdirSync('skills/statics-workshop/examples', { recursive: true }); for (const f of readdirSync('examples')) copyFileSync('examples/' + f, 'skills/statics-workshop/examples/' + f) }
console.log('dist/statics-workshop.html', Math.round(html.length / 1024) + ' KB')
