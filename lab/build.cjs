const fs = require('node:fs');
const code = require('esbuild').buildSync({
  entryPoints:['scene.js'], bundle:true, minify:true, write:false, format:'iife'
}).outputFiles[0].text;
const template = fs.readFileSync('index.html','utf8');
const license = ['three/LICENSE','meshoptimizer/LICENSE.md'].map(file=>fs.readFileSync('node_modules/'+file,'utf8')).join('\n');
fs.mkdirSync('dist',{recursive:true});
fs.writeFileSync('dist/Harbor.html', template.replace('/* BUNDLE */',()=>code+'\n/*'+license+'*/'));
