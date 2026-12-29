import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {platform} from './platform.js';
import {ready,select,simplify,tree} from './lod.js';

await ready;
const source=platform();
const low=simplify(source,.15), medium=simplify(source,.4);
assert(low.index.count<medium.index.count && medium.index.count<source.index.count);
for(const g of [low,medium]){
  const count=g.attributes.position.count;
  assert(count>0 && count<source.attributes.position.count);
  assert.equal(new Set(g.index.array).size,count);
  assert(g.index.array.every(i=>i<count));
  assert(g.userData.error>0);
  for(const attr of Object.values(g.attributes)){
    assert.equal(attr.count,count);
    assert(attr.array.every(Number.isFinite));
  }
}

const root=tree(0,0);
function sample(eye,allowFull){
  const tiers=[], visited=[];
  select(root,eye,600,115,allowFull,(node,tier)=>{
    visited.push(node.count);
    for(let i=node.first;i<node.first+node.count;i++){
      assert.equal(tiers[i],undefined);
      tiers[i]=tier;
    }
  });
  assert.equal(tiers.filter(t=>t!==undefined).length,16);
  return {tiers,visited};
}
assert.deepEqual(sample(new Vector3(0,200,0),true).visited,[16]);
assert(!sample(new Vector3(0,10,0),false).tiers.includes(2));
assert(sample(new Vector3(0,10,0),true).tiers.includes(2));
assert(sample(new Vector3(-72,10,-18),true).visited.includes(4));
console.log('Compact geometry and non-overlapping quadtree coverage passed');
