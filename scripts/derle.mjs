// src/ → dist/statik-atolyesi.html (tek dosya, çevrimdışı çalışır)
import { readFileSync, writeFileSync, readdirSync, mkdirSync, copyFileSync, existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import esbuild from 'esbuild'
process.chdir(fileURLToPath(new URL('..', import.meta.url)))
const ornek = readdirSync('ornekler').filter(f => f.endsWith('.json')).sort().map(f => JSON.parse(readFileSync('ornekler/' + f, 'utf8')))
const sanal = { name: 'sanal', setup(b) {
  b.onResolve({ filter: /ornekler\.mjs$/ }, () => ({ path: 'ornekler', namespace: 'sanal' }))
  b.onLoad({ filter: /.*/, namespace: 'sanal' }, () => ({ contents: 'export default ' + JSON.stringify(ornek), loader: 'js' }))
  b.onResolve({ filter: /^three/ }, () => ({ path: 'three', namespace: 'kitaplik' }))
  b.onLoad({ filter: /.*/, namespace: 'kitaplik' }, () => ({ contents: 'module.exports = globalThis.__THREE', loader: 'js' }))
} }
const ortak = { bundle: true, write: false, charset: 'utf8', format: 'iife', target: 'es2022', absWorkingDir: process.cwd() }
const three = (await esbuild.build({ ...ortak, minify: true, stdin: { resolveDir: process.cwd(), contents: `
import {OrthographicCamera,Scene,Group,WebGLRenderer,HemisphereLight,DirectionalLight,CylinderGeometry,ConeGeometry,BoxGeometry,SphereGeometry,MeshBasicMaterial,MeshStandardMaterial,Mesh,Vector2,Vector3,Matrix4,Quaternion,Shape,ExtrudeGeometry,TubeGeometry,TorusGeometry,CatmullRomCurve3,Box3,GridHelper,Raycaster,Plane,DoubleSide} from 'three'
import {OrbitControls} from 'three/examples/jsm/controls/OrbitControls.js'
globalThis.__THREE={OrthographicCamera,Scene,Group,WebGLRenderer,HemisphereLight,DirectionalLight,CylinderGeometry,ConeGeometry,BoxGeometry,SphereGeometry,MeshBasicMaterial,MeshStandardMaterial,Mesh,Vector2,Vector3,Matrix4,Quaternion,Shape,ExtrudeGeometry,TubeGeometry,TorusGeometry,CatmullRomCurve3,Box3,GridHelper,Raycaster,Plane,DoubleSide,OrbitControls}` } })).outputFiles[0].text
const kod = (await esbuild.build({ ...ortak, entryPoints: ['src/uygulama.mjs'], plugins: [sanal] })).outputFiles[0].text
const g = t => t.replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--')
const lisans = readFileSync('node_modules/three/LICENSE', 'utf8')
const html = readFileSync('src/sayfa.html', 'utf8').replace('<!--KOD-->', () => `<script>/*! three.js\n${lisans}*/\n${g(three)}</script>\n<script>\n${g(kod)}</script>`)
mkdirSync('dist', { recursive: true }); writeFileSync('dist/statik-atolyesi.html', html)
// Komut satırı aracı: skill bunu Node ile çalıştırır, kurulum gerekmez.
await esbuild.build({ entryPoints: ['src/arac.mjs'], bundle: true, platform: 'node', format: 'esm', charset: 'utf8', outfile: 'dist/statik.mjs' })
if (existsSync('skill')) { mkdirSync('skill/scripts', { recursive: true }); mkdirSync('skill/assets', { recursive: true }); copyFileSync('dist/statik.mjs', 'skill/scripts/statik.mjs'); copyFileSync('dist/statik-atolyesi.html', 'skill/assets/statik-atolyesi.html'); copyFileSync('src/hafiza.html', 'skill/assets/hafiza.html'); mkdirSync('skill/ornekler', { recursive: true }); for (const f of readdirSync('ornekler')) copyFileSync('ornekler/' + f, 'skill/ornekler/' + f) }
console.log('dist/statik-atolyesi.html', Math.round(html.length / 1024) + ' KB')
