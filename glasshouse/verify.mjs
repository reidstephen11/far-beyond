import * as T from 'three';
import assert from 'node:assert/strict';
globalThis.location = { pathname: '/', search: '?track=glasshouse' };
const { init, create, operate, step } = await import('../crossing/simulation.js');
const { world } = await import('../crossing/world.js');
const { line, stages, grid, band, summit,metres } = await import('./route.js');

globalThis.document = {
  createElement: () => ({
    getContext: () =>
      new Proxy({ createImageData: () => ({ data: { set() {} } }) }, { get: (t, k) => t[k] || (() => {}) }),
  }),
};
const R = await init(),
  { obstacles } = world(new T.Scene());
const rig = process.env.RIG || 'shortie';
const bare = !!process.env.BARE;
console.log('finish',summit,metres(summit));
function drive(mode) {
 const c=create(R,obstacles,rig,Number(process.env.START)||10);
 for(const k of ['range','front','rear','crawl','tyres','tyres'])operate(c,k);
 let high=c.s,slow=0,pull=0,uses=[];
 for(let frame=0;frame<18000&&!c.lookout&&!c.reason;frame++){
   const ahead=3.12,t=c.s+ahead;
   let x=line(t);
   if(mode==="line")x+=(Number(process.env.LEFT??1))*band(t,39,43,4)-Number(process.env.RIGHT??.3)*band(t,47,51,4)-Number(process.env.ROCK??.94)*band(t,73,81,5)+.87*band(t,85,92,3)+.85*band(t,114,121,4)-.83*band(t,127,132,4)+.81*band(t,136,138,3);
   const a=Math.atan2(x-c.x,ahead)-c.yaw;
   const axis=Math.max(-1,Math.min(1,2.43*Math.atan2(Math.sin(a),Math.cos(a))));
   if(c.s>high+.19){high=c.s;slow=0;}else slow++;
   if(c.winch.attached&&c.s>pull+2.75)operate(c,'winch');
   if(frame>160&&slow>100&&mode==='line'&&!c.winch.attached&&!bare){
     const result=operate(c,'winch'); if(!c.winch.attached)break;
     uses.push([c.s.toFixed(1),result]);slow=0;pull=c.s;
   }
   if(slow>340||c.vehicle.up().y<.3)break;
   step(c,{drive:1,axis,winchIn:c.winch.attached});
 }
 console.log(rig,mode,'s',c.s.toFixed(2),'side',(c.x-line(c.s)).toFixed(2),c.lookout?'DONE':'STOP',c.reason,'winch',uses);
 if(mode==='line'&&!bare&&!c.lookout)process.exitCode=1;
 c.physics.free();
}
for(const mode of (process.env.TEST||'line,centre').split(','))drive(mode);
