import {ready,simplify,tree,select} from './lod.js';
import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {platform,beacon} from './platform.js';

const canvas=document.querySelector('canvas'), editor=document.querySelector('textarea');
const output=document.querySelector('output'), notice=document.querySelector('#notice');
const defaults={camera:[17,13,23],target:[0,3,0],sun:[25,30,12],detailPixels:115,budget:12};
function validate(next) {
  for(const name of ['camera','target','sun']){
    const v=next[name];
    if(!Array.isArray(v)||v.length!==3||!v.every(n=>Number.isFinite(n)&&Math.abs(n)<=500))
      throw Error('Invalid '+name);
  }
  if(!Number.isInteger(next.budget)||next.budget<1||next.budget>48||
     !Number.isFinite(next.detailPixels)||next.detailPixels<10||next.detailPixels>500)
    throw Error('Budget 1–48, detailPixels 10–500');
  if(next.camera[1]<1||next.target[1]<0||next.camera[1]<=next.target[1]) throw Error('Camera must be above target');
}

const scene=new T.Scene(), camera=new T.PerspectiveCamera(43,1,.3,350);
const renderer=new T.WebGLRenderer({canvas,antialias:true});
const orbit=new OrbitControls(camera,canvas);
orbit.maxPolarAngle=1.51;
orbit.minDistance=8;
orbit.maxDistance=190;
const sun=new T.DirectionalLight(0xffdbad,2.65);
scene.add(new T.HemisphereLight(0xffeddd,0x8585b0,1.65),sun);
scene.fog=new T.FogExp2(0xffc199,.012);
scene.background=new T.Color(0xffc199);
// Ripples in world space remain stable when the camera moves.
const sea=new T.Mesh(new T.PlaneGeometry(1600,1600),new T.MeshStandardMaterial({color:0x236478,roughness:.65}));
sea.material.onBeforeCompile=shader=>{
  shader.vertexShader='varying vec2 water;\n'+shader.vertexShader.replace('#include <begin_vertex>',
    '#include <begin_vertex>\nwater=position.xy;');
  shader.fragmentShader='varying vec2 water;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
    #include <color_fragment>
    vec2 cell=floor(water*vec2(.72,4.));
    float seed=fract(sin(dot(cell,vec2(37.13,12.7)))*2471.);
    diffuseColor.rgb*=.91+.2*seed;
    if(seed>.97) diffuseColor.rgb+=vec3(.15,.27,.27);
  `);
};
sea.rotation.x=-Math.PI/2;
scene.add(sea);

// Each page holds a 4x4 spatial cluster. A low-detail proxy is always resident.
// Stream packed transforms into a bounded pool of GPU instance buffers.
const mat=new T.MeshStandardMaterial({vertexColors:true,roughness:.76});
const chunks=[];
// Geometry pages are shared by all clusters in the same production district.
// Keep the packed local asset, evict decoded attributes and GPU buffers when idle.
function tinted(tint){
  const g=platform();
  const {color}=g.attributes;
  for(let i=0;i<color.count;i++){
    if(color.getX(i)>.45 && color.getY(i)<.1)color.setXYZ(i,tint.r,tint.g,tint.b);
  }
  return g;
}
function district(tint){
  const g=tinted(tint);
  const {position,normal,color}=g.attributes;
  if(!(g.index.array instanceof Uint16Array))throw Error("Expected 16-bit mesh");
  const bytes=new Blob([position.array,normal.array,color.array,g.index.array]);
  const size=position.array.length;
  const low=simplify(g,.15), medium=simplify(g,.4);
  return {groups:[batch(low),batch(medium),batch(low)],bytes,read(){
    if(!this.ready)this.ready=bytes.arrayBuffer().then(buffer=>{
      const geometry=new T.BufferGeometry();
      ['position','normal','color'].forEach((name,i)=>{
        geometry.setAttribute(name,new T.BufferAttribute(new Float32Array(buffer,i*size*4,size),3));
      });
      geometry.setIndex(new T.BufferAttribute(new Uint16Array(buffer,3*size*4),1));
      this.mesh=geometry;
      return geometry;
    });
    return this.ready;
  }};
}
const districts=[], bounds=new T.Frustum(), projection=new T.Matrix4();
function batch(mesh){
  const group=new T.InstancedMesh(mesh,mat,21*16);
  group.frustumCulled=false;
  group.count=0;
  scene.add(group);
  return group;
}
function setup(){
  for(const color of [0xba472e,0x2a6771,0xd27832,0x525e80])
    districts.push(district(new T.Color(color)));
  for(let i=-4;i<=4;i++)for(let j=-4;j<=4;j++){
    chunks.push({...tree(i*60,j*60),district:districts[(i*3+j+32)%4]});
  }
}
let config, stats, dirty=true, loaded=0, optimized=true;
let startSample=null, frames=0, warmup=2, fps=null;
const toggle=document.querySelector('#lod');
const samples=[document.querySelector('#full'),document.querySelector('#adaptive')];
function resetSamples(clear=true){
  startSample=null;frames=0;warmup=2;fps=null;
  for(const [i,row] of samples.entries()){
    row.classList.toggle('active',i===Number(optimized));
    if(clear||i===Number(optimized)){
      row.cells[1].textContent='—';
      row.cells[2].textContent='—';
    }
  }
}
function invalidate(){
  dirty=true;
  resetSamples();
}
function setLOD(enabled){
  if(typeof enabled!=='boolean')throw TypeError('Expected a boolean');
  optimized=enabled;
  toggle.setAttribute('aria-pressed',String(enabled));
  toggle.textContent='Adaptive LOD '+(enabled?'ON':'OFF');
  dirty=true;
  resetSamples(false);
}
toggle.onclick=()=>setLOD(!optimized);
document.addEventListener('visibilitychange',()=>resetSamples(false));

function updateGeometry(){
  camera.updateMatrixWorld();
  bounds.setFromProjectionMatrix(projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
  const visible=[];
  for(const chunk of chunks){
    if(bounds.intersectsBox(chunk.box)){
      chunk.distance=chunk.box.distanceToPoint(camera.position);
      visible.push(chunk);
    }
  }
  visible.sort((a,b)=>a.distance-b.distance);
  const focal=canvas.clientHeight*.5*camera.projectionMatrix.elements[5];
  const wanted=optimized ? visible.filter(c=>8*focal>config.detailPixels*c.distance).slice(0,config.budget) : visible;
  const active=new Set(wanted.map(c=>c.district));
  let residentBytes=0,pending=0,high=0;
  for(const d of districts){
    if(d.mesh && !active.has(d)){
      d.groups[2].geometry=d.groups[0].geometry;
      d.mesh.dispose();
      d.mesh=d.ready=null;
    }
    if(active.has(d)&&!d.ready){
      d.read().then(()=>{loaded++;dirty=true});
    }
    if(d.mesh){
      d.groups[2].geometry=d.mesh;
      residentBytes+=d.bytes.size;
    }else if(active.has(d))pending++;
    for(const group of d.groups)group.count=0;
  }
  const instances=[0,0,0];
  for(const [rank,chunk] of visible.entries()){
    const d=chunk.district;
    const full=rank<wanted.length && !!d.mesh;
    if(full)high++;
    function emit(node,tier){
      const group=d.groups[tier];
      for(let i=node.first;i<node.first+node.count;i++)
        group.setMatrixAt(group.count++,node.transforms[i]);
      instances[tier]+=node.count;
    }
    if(optimized)select(chunk,camera.position,focal,config.detailPixels,full,emit);
    else emit(chunk,full?2:1);
  }
  for(const d of districts)for(const group of d.groups){
    group.visible=group.count>0;
    if(group.visible)group.instanceMatrix.needsUpdate=true;
  }
  stats={optimized,visible:visible.length,culled:chunks.length-visible.length,instances,high,pending,loaded,residentBytes};
}

function render(now){
  const start=performance.now();
  if(dirty){dirty=false;updateGeometry()}
  renderer.render(scene,camera);
  const {calls,triangles}=renderer.info.render;
  Object.assign(stats,{calls,triangles,cpuMs:+(performance.now()-start).toFixed(2)});
  const row=samples[Number(optimized)];
  if(stats.pending){
    output.textContent='Loading full geometry…';
  }else if(warmup>0){
    warmup--;
    row.cells[2].textContent=triangles.toLocaleString();
    output.textContent=stats.visible+' / '+chunks.length+' clusters · '+calls+' draws';
  }else if(startSample===null){
    startSample=now;
  }else if(++frames>=3 && now-startSample>=1000){
    fps=+(frames*1000/(now-startSample)).toFixed(1);
    row.cells[1].textContent=fps.toFixed(1);
    frames=0;
    startSample=now;
  }
  stats.fps=fps;
  requestAnimationFrame(render);
}
function inspect(){
  return {...structuredClone(config),camera:camera.position.toArray(),target:orbit.target.toArray(),stats:{...stats}};
}
function apply(next){
  validate(next);
  config=structuredClone(next);
  delete config.stats;
  camera.position.fromArray(config.camera);
  orbit.target.fromArray(config.target);
  sun.position.fromArray(config.sun);
  orbit.update();
  editor.value=JSON.stringify(config,null,2);
  notice.textContent='';
  invalidate();
}
function resize(){
  renderer.setPixelRatio(Math.min(devicePixelRatio,2));
  renderer.setSize(canvas.clientWidth,canvas.clientHeight,false);
  camera.aspect=canvas.clientWidth/canvas.clientHeight;
  camera.updateProjectionMatrix();
  invalidate();
}
document.querySelector('#apply').onclick=()=>{
  try{apply(JSON.parse(editor.value))}catch(err){notice.textContent=err.message}
};
document.querySelector('#reset').onclick=()=>apply(defaults);
orbit.addEventListener('change',invalidate);
orbit.addEventListener('end',()=>{
  config.camera=camera.position.toArray();
  config.target=orbit.target.toArray();
  editor.value=JSON.stringify(config,null,2);
});
addEventListener('resize',resize);
// Preview a trusted self-contained model on the central roof. No URL fetches.
let model;
async function preview(file){
  if(!file || file.size>8*1024*1024)throw Error('Choose a local GLB or embedded glTF up to 8 MiB');
  const manager=new T.LoadingManager();
  manager.setURLModifier(url=>{
    if(!/^(blob:|data:)/.test(url))throw Error('Use embedded assets only');
    return url;
  });
  const result=await new GLTFLoader(manager).parseAsync(await file.arrayBuffer(),'');
  const root=result.scene;
  const box=new T.Box3().setFromObject(root);
  const scale=3/box.getSize(new T.Vector3()).length();
  if(!Number.isFinite(scale)||scale<=0)throw Error('Empty model');
  const center=box.getCenter(new T.Vector3());
  root.position.set(-center.x*scale,5.5-box.min.y*scale,-center.z*scale);
  root.scale.setScalar(scale);
  if(model){
    scene.remove(model);
    model.traverse(obj=>{
      obj.geometry?.dispose();
      for(const material of [obj.material].flat().filter(Boolean)){
        for(const value of Object.values(material))if(value?.isTexture)value.dispose();
        material.dispose();
      }
    });
  }
  model=root;
  scene.add(root);
  invalidate();
}
document.querySelector('#model').onchange=async e=>{
  try{await preview(e.target.files[0]);notice.textContent='Model on center roof'}
  catch(err){notice.textContent=err.message}
};
Promise.all([beacon(),ready]).then(([mesh])=>{
  setup();
  scene.add(mesh);
  window.harbor={inspect,apply,setLOD};
  requestAnimationFrame(render);
  resize();
  apply(defaults);
}).catch(e=>{output.textContent=e.message;throw e});
