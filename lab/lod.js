import * as T from 'three';
import {MeshoptSimplifier as opt} from 'meshoptimizer/simplifier';

export const ready=opt.ready;

// Collapse edges with a normal penalty. Retain each surviving vertex's original
// normal and paint, then remove all unreferenced vertices from the GPU payload.
export function simplify(source, fraction){
  const {position,normal}=source.attributes;
  const target=3*Math.floor(source.index.count*fraction/3);
  const [indices,error]=opt.simplifyWithAttributes(
    new Uint32Array(source.index.array),position.array,3,normal.array,3,
    [.02,.02,.02],null,target,.08,['Permissive','Prune']);
  const [remap,count]=opt.compactMesh(indices);
  const result=new T.BufferGeometry();
  for(const [name,attribute] of Object.entries(source.attributes)){
    const compact=new T.BufferAttribute(new Float32Array(count*3),3);
    for(let i=0;i<attribute.count;i++){
      if(remap[i]<count)compact.copyAt(remap[i],attribute,i);
    }
    result.setAttribute(name,compact);
  }
  result.setIndex(new T.BufferAttribute(new Uint16Array(indices),1));
  result.userData.error=error*opt.getScale(position.array,3);
  return result;
}

// Store transforms in quadtree order. Each accepted node covers a contiguous
// range of instances, so a distant subtree can be emitted without visiting leaves.
export function tree(x,z,width=4,transforms=[]){
  const first=transforms.length;
  const children=[];
  if(width===1){
    const hash=Math.abs(x*23+z*7)%13;
    const matrix=new T.Matrix4().makeRotationY(hash*Math.PI/2);
    matrix.scale(new T.Vector3(1,1+hash*.055,1)).setPosition(x,0,z);
    transforms.push(matrix);
  }else{
    const half=width/2;
    for(const dx of [0,half*15])for(const dz of [0,half*15])
      children.push(tree(x+dx,z+dz,half,transforms));
  }
  const max=(width-1)*15+5;
  const box=new T.Box3(new T.Vector3(x-5,0,z-5),new T.Vector3(x+max,15,z+max));
  return {box,children,transforms,first,count:width*width};
}

export function select(node,eye,focal,threshold,allowFull,emit){
  const distance=node.box.distanceToPoint(eye);
  // Upper bound on apparent platform height for this node.
  if(8*focal <= threshold*.45*distance) return emit(node,0);
  if(node.children.length){
    for(const child of node.children)select(child,eye,focal,threshold,allowFull,emit);
  }else{
    emit(node,allowFull && 8*focal>threshold*distance ? 2 : 1);
  }
}
