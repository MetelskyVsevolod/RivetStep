const assert = require('node:assert/strict');
const {tween, drawCrystal, Sparks, Sound} = require('../web/presentation.js');
assert.deepEqual([-1, 50, 150].map(t => tween(2, 6, t, 100)), [2, 4, 6]);
assert.equal(tween(2, 6, 0, 0), 6);
let fills = 0;
const ctx = {canvas:{width:100,height:100}, beginPath(){}, moveTo(){}, lineTo(){},
  fill(){ fills++; }, fillRect(){ fills++; }};
for (let i = 0; i < 90; i++) {
  for (const [x, scale, count] of [[50,1,4], [50,2,12], [-9,2,0]]) {
    fills = 0;
    assert.equal(drawCrystal(ctx,x,50,8,i*.07,scale,['a','b','c','d']), count);
    assert.equal(fills, count);
  }
}
const sparks = new Sparks();
for (let i = 0; i < 100; i++) sparks.burst(1,2,'gold',0);
sparks.draw(ctx, 100);
assert.equal(fills, 96);
sparks.draw(ctx, 420);
assert.equal(sparks.events.length, 0);
assert.equal(new Sound().enable(true), false);
console.log('Tween, burst bounds, audio fallback and 90 crystal orientations passed');
const {timeline, sprite} = require('../web/presentation.js');
const keys = [[0,0],[50,6],[150,0]];
assert.deepEqual([-50,25,50,150,175].map(t => timeline(keys,t,true)), [3,3,6,0,3]);
const sheet = {width:48,height:32};
sprite({drawImage(...args){assert.deepEqual(args,[sheet,16,16,16,16,3,5,16,16])}}, sheet,16,16,4,3,5);
assert.throws(()=>sprite(ctx,sheet,16,16,6,0,0),RangeError);
sparks.burst(0,0,'red',0,{count:500,lifetime:50});
fills = 0;
sparks.draw(ctx,49);
assert.equal(fills,64);
sparks.draw(ctx,50);
assert.equal(sparks.events.length,0);
const sound = new Sound();
sound.mix('ui',2);
sound.mix('fx',.3);
assert.deepEqual(sound.levels,{master:1,fx:.3,ui:1});
assert.throws(()=>sound.mix('bad',0),RangeError);
