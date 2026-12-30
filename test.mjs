import {newGame,step,jetOn} from './public/sim.js';import assert from 'assert';
const s=newGame();const K={w:{c:'move',rel:0},d:{c:'move',rel:1},s:{c:'move',rel:2},a:{c:'move',rel:3},q:{c:'turn',by:-1},e:{c:'turn',by:1},u:{c:'use'},f:{c:'throw'}};
const wait=n=>{for(let i=0;i<n;i++)step(s,[])};const go=t=>{for(const k of t){step(s,[K[k]]);wait(5)}};
// lantern at 2,2 ; ballast 5,1
go('wwau');assert.equal(s.hand,0);           // take lamp
go('dddwu');assert.equal(s.hand,1,'ballast '+s.x+s.y);
go('ssqqssaa'.slice(0,0));
go('ee');go('wwwdd');assert.deepEqual([s.x,s.y,s.dir],[3,4,2]);go('ww');assert.equal(s.y,6);go('w');assert.equal(s.y,6);
go('f');wait(80);assert(s.gate===1,'gate '+s.msg);
go('ssq');assert.deepEqual([s.x,s.y,s.dir],[3,4,1]);go('awwww');assert.deepEqual([s.x,s.y],[7,3]);go('du');assert.equal(s.hand,2);
go('wwaaaqu');assert(s.lit,'lit '+[s.x,s.y,s.dir]);
go('eddww'.replace('dd','d'));assert.deepEqual([s.x,s.y,s.dir],[11,2,1]);go('uuu');go('ddu u'.replace(' ',''));wait(120);assert(s.door===1,'door '+s.pressure);
go('e');go('dwdw');assert.deepEqual([s.x,s.y],[9,6]);go('w');while(!jetOn(s,9))step(s,[]);while(jetOn(s,9))step(s,[]);go('ww');assert(s.won);console.log('playthrough ok',s.tick,s.health);
