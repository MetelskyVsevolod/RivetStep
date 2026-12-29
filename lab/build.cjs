const fs = require('node:fs');
const code = require('esbuild').buildSync({
  entryPoints:['scene.js'], bundle:true, minify:true, write:false, format:'iife'
}).outputFiles[0].text;
const template = fs.readFileSync('index.html','utf8');
const license = fs.readFileSync('node_modules/three/LICENSE','utf8');
fs.mkdirSync('dist',{recursive:true});
fs.writeFileSync('dist/Harbor.html', template.replace('/* BUNDLE */',()=>code+'\n/*'+license+'*/'));
