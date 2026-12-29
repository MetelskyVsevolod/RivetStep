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
const chunks=[], pool=[];
// Geometry pages are shared by all clusters in the same production district.
// Keep the packed local asset, evict decoded attributes and GPU buffers when idle.
function tinted(detail,tint){
  const g=platform(detail);
  const {color}=g.attributes;
  for(let i=0;i<color.count;i++){
    if(color.getX(i)>.45 && color.getY(i)<.1)color.setXYZ(i,tint.r,tint.g,tint.b);
  }
  return g;
}
function district(tint){
  const g=tinted(true,tint);
  const {position,normal,color}=g.attributes;
  if(!(g.index.array instanceof Uint16Array))throw Error("Expected 16-bit mesh");
  const bytes=new Blob([position.array,normal.array,color.array,g.index.array]);
  const size=position.array.length;
  return {coarse:tinted(false,tint),bytes,read(){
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
const districts=[0xba472e,0x2a6771,0xd27832,0x525e80].map(c=>district(new T.Color(c)));
const matrix=new T.Matrix4(), bounds=new T.Frustum(), projection=new T.Matrix4();
function batch(mesh){
  const group=new T.InstancedMesh(mesh,mat,16);
  group.frustumCulled=false;
  group.visible=false;
  scene.add(group);
  return group;
}
function upload(group,data){
  group.instanceMatrix.array.set(data);
  group.instanceMatrix.needsUpdate=true;
}
for(let i=-4;i<=4;i++)for(let j=-4;j<=4;j++){
  const district=districts[(i*3+j+32)%4];
  const proxy=batch(district.coarse), data=new Float32Array(16*16);
  for(let k=0;k<16;k++){
    const x=(i*4+k%4)*15, z=(j*4+Math.floor(k/4))*15;
    const hash=Math.abs(x*23+z*7)%13;
    matrix.makeRotationY(hash*Math.PI/2).scale(new T.Vector3(1,1+hash*.055,1));
    matrix.setPosition(x,0,z).toArray(data,16*k);
  }
  upload(proxy,data);
  const min=new T.Vector3(i*60-5,0,j*60-5);
  chunks.push({proxy,district,box:new T.Box3(min,min.clone().addScalar(55).setY(15))});
}
let config, stats, queued=false, loaded=0;
function invalidate(){
  if(!queued){ queued=true; requestAnimationFrame(render); }
}
function release(chunk){
  if(chunk.high){chunk.high.visible=false;chunk.high.geometry=chunk.district.coarse;pool.push(chunk.high);chunk.high=null}
  chunk.pending=null;
}
function request(chunk){
  const ticket=chunk.pending={};
  chunk.district.read().then(mesh=>{
    if(chunk.pending!==ticket){invalidate();return}
    chunk.high=pool.pop()||batch(mesh);
    chunk.high.geometry=mesh;
    upload(chunk.high,chunk.proxy.instanceMatrix.array);
    chunk.pending=null;
    loaded++;
    invalidate();
  });
}
function render(){
  queued=false;
  const start=performance.now();
  camera.updateMatrixWorld();
  bounds.setFromProjectionMatrix(projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
  const visible=[];
  for(const chunk of chunks){
    chunk.proxy.visible=false;
    if(bounds.intersectsBox(chunk.box)){
      chunk.distance=chunk.box.distanceToPoint(camera.position);
      visible.push(chunk);
    }
  }
  visible.sort((a,b)=>a.distance-b.distance);
  const focal=canvas.clientHeight*.5*camera.projectionMatrix.elements[5];
  const wanted=new Set(visible.filter(c=>8*focal>config.detailPixels*c.distance).slice(0,config.budget));
  for(const c of chunks) if(!wanted.has(c)) release(c);
  let residentBytes=0;
  for(const d of districts){
    if(d.mesh && !visible.some(c=>wanted.has(c)&&c.district===d)){
      d.mesh.dispose();
      d.mesh=d.ready=null;
    }
    if(d.mesh)residentBytes+=d.bytes.size;
  }
  const active=visible.filter(c=>c.high).length;
  while(pool.length+active>config.budget && pool.length){const old=pool.pop();scene.remove(old);old.dispose()}
  let high=0, pending=0;
  for(const c of visible){
    if(wanted.has(c)&&!c.high&&!c.pending)request(c);
    c.proxy.visible=!c.high;
    if(c.high){c.high.visible=true;high++}
    if(c.pending)pending++;
  }
  renderer.render(scene,camera);
  const {calls,triangles}=renderer.info.render;
  stats={visible:visible.length,culled:chunks.length-visible.length,high,pending,loaded,residentBytes,calls,triangles,
    cpuMs:+(performance.now()-start).toFixed(2)};
  output.textContent=visible.length+' / '+chunks.length+' clusters  ·  '+high+' detailed  ·  '+calls+' draws  ·  '+triangles.toLocaleString()+' triangles';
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
beacon().then(mesh=>{
  scene.add(mesh);
  window.harbor={inspect,apply};
  resize();
  apply(defaults);
}).catch(e=>{output.textContent=e.message;throw e});
