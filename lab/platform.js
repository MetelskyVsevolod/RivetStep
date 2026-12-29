import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';

// Bake one original platform into a shared vertex-colored mesh per tier.
export function platform(detail) {
  const parts = [];
  const steel=0x273b50, red=0xba472e, cream=0xffda96, brass=0xffa72a;
  function add(g,x,y,z,color,angle=0) {
    g.rotateZ(angle).translate(x,y,z);
    const rgb = new T.Color(color), colors = [];
    for(let i=0;i<g.attributes.position.count;i++) colors.push(rgb.r,rgb.g,rgb.b);
    g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    parts.push(g);
  }
  const box=(x,y,z,w,h,d,c,a)=>add(new T.BoxGeometry(w,h,d),x,y,z,c,a);
  const tube=(x,y,z,r,h,c)=>add(new T.CylinderGeometry(r,r,h,detail?16:6),x,y,z,c);
  box(0,.7,0,6,1.6,5,steel);
  box(0,1.6,0,6.2,.22,5.2,brass);
  box(-.6,2.9,0,3.4,2.4,3.6,red);
  box(-.6,4.2,0,3.7,.25,3.9,steel);
  box(-.6,4.8,0,2.8,1,2.9,cream);
  box(-.6,4.9,0,2.85,.42,2.95,steel);
  box(-.6,5.4,0,3.1,.2,3.1,red);
  tube(1.95,3,1,.81,2.6,cream);
  tube(1.95,4.5,1,.6,.4,steel);
  tube(.25,6.5,-1,.46,2.2,red);
  tube(.25,7.4,-1,.48,.45,cream);
  tube(.25,7.78,-1,.54,.32,steel);
  if(detail){
    for(const z of [-2.35,2.35]){
      box(0,2.35,z,6,.07,.07,brass);
      for(let i=-3;i<=3;i++) box(i,2,z,.07,.72,.07,steel);
      for(let i=-2;i<=2;i++) box(i*.55-.6,3,z*.77,.35,.62,.12,cream);
    }
    for(const y of [2,3.85]) tube(1.95,y,1,.84,.12,red);
    for(const y of [5.9,6.6,7.1]) tube(.25,y,-1,.5,.08,steel);
    box(-1.65,6,0,.08,1.5,.08,steel);
    box(-1.3,6.5,0,.65,.34,.04,brass);
    for(const x of [-2.8,2.8])for(const z of [-2.4,2.4])tube(x,.58,z,.28,1.5,steel);
  }
  return mergeGeometries(parts);
}

// Self-contained glTF 2.0 beacon. Embedded buffers only, no remote dependencies.
export async function beacon() {
  const p = new Float32Array([0,1,0,-1,0,0,0,0,1, 0,1,0,0,0,1,1,0,0,
    0,1,0,1,0,0,0,0,-1, 0,1,0,0,0,-1,-1,0,0]);
  const length=p.byteLength;
  const doc={asset:{version:'2.0'},scene:0,scenes:[{nodes:[0]}],nodes:[{mesh:0}],
    meshes:[{primitives:[{attributes:{POSITION:0}}]}],
    accessors:[{bufferView:0,componentType:5126,count:12,type:'VEC3',min:[-1,0,-1],max:[1,1,1]}],
    bufferViews:[{buffer:0,byteLength:length}],
    buffers:[{byteLength:length,uri:'data:application/octet-stream;base64,'+btoa(String.fromCharCode(...new Uint8Array(p.buffer)))}]};
  const asset=await new GLTFLoader().parseAsync(JSON.stringify(doc),'');
  const mesh=asset.scene.children[0];
  mesh.material=new T.MeshBasicMaterial({color:0xffed8a,side:T.DoubleSide});
  mesh.scale.set(.45,.8,.45);
  mesh.position.set(.25,8,-1);
  return mesh;
}
