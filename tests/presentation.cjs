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
