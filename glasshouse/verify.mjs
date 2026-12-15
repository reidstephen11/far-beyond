import * as T from 'three';
import assert from 'node:assert/strict';
globalThis.location = { pathname: '/', search: '?track=glasshouse' };
const { init, create, operate, step } = await import('../crossing/simulation.js');
const { world } = await import('../crossing/world.js');
const { line, stages, grid, band, summit, metres, ends, branch } = await import('./route.js');

globalThis.document = {
  createElement: () => ({
    getContext: () =>
      new Proxy({ createImageData: () => ({ data: { set() {} } }) }, { get: (t, k) => t[k] || (() => {}) }),
  }),
};
const R = await init(),
  { obstacles } = world(new T.Scene());
const {targets}=await import('./recovery.js');
const { ledges,names }=await import('./forks.js');
const routes=(process.env.BRANCH||'0,1,2').split(',').map(Number);
const rig = process.env.RIG || 'shortie';
const bare = !!process.env.BARE;
assert.equal(metres(summit), 150);
assert.ok(metres(summit - 0.1) < 150);
if (process.env.GRID) {
  for (const [s] of stages) for (const b of (s<=150?[0]:s<=292?[0,1]:routes)) {
    const positions = [];
    for (let i = 0; i < 6; i++) {
      const c = create(R, obstacles, rig, ...grid(s, i,b));
      assert.ok(c.vehicle.up().y > 0.94, 'Grid slope ' + s + ' seat ' + i);
      for (const p of positions) assert.ok(Math.hypot(c.x - p.x, c.s - p.s) > 4);
      positions.push({ x: c.x, s: c.s });
      c.physics.free();
    }
    console.log('Checked six places at',s,b);
  }
}
const notes=[
 [[178,1],[185,-.68],[193,.87],[201,-.82],[208,.82],[234,-.82],[247,.65],[255,-.87],[262,.82],[271,-.92],[307,.89],[313,-.86],[322,.81],[334,-.75],[344,.88],[372,.85],[379,-.72],[388,.85]],
 [[177,-.86],[186,.88],[193,-.84],[200,-.5],[207,.82],[234,.81],[242,-.76],[248,-.88],[255,.82],[262,-.79],[274,.88],[320,.8],[325,-.78],[335,.82],[345,-.81],[374,.86],[382,-.83],[395,.87],[407,-.82],[417,1]],
 [[317,-.85],[325,.95],[331,-.7],[338,.9],[345,-.84],[371,.94],[378,-.86],[391,.7],[397,-.9],[403,.88],[410,-.83],[416,.75],[424,-.75],[432,.89],[441,-.84],[449,.73]]
];
function drive(mode,route,from) {
  const stop=Number(process.env.TO)||ends[route];
  let scene=obstacles;
  // Optional fast pass. Retain identical triangles within this branch corridor.
  if(process.env.LOCAL){
   const geo=obstacles[0],points=[],indices=[],map=new Map();
   const {points:v,indices:tri}=geo;
   for(let i=0;i<tri.length;i+=3){
     const t=-v[tri[i]*3+2];
     if(t<from-12 || t>stop+12 || Math.abs(v[tri[i]*3]-line(t,route))>12)continue;
     for(const j of [tri[i],tri[i+1],tri[i+2]]){
       if(!map.has(j)){map.set(j,points.length/3);points.push(v[3*j],v[3*j+1],v[3*j+2]);}
       indices.push(map.get(j));
     }
   }
   scene=[{terrain:true,points:Float32Array.from(points),indices:Uint32Array.from(indices)},...obstacles.slice(1)];
  }
  const c = create(R, scene, rig,from,line(from,route)-line(from));
  console.log('Testing',names[route],metres(ends[route],route));

  for (const k of ['range', 'front', 'rear', 'crawl', 'tyres', 'tyres']) operate(c, k);
  let high = c.s,
    slow = 0,
    pull = 0,
    uses = [], retried=0;
  for (let frame = 0; frame < 28000 && c.s<stop && !c.lookout && !c.reason; frame++) {
    const ahead = 3.12,
      t = c.s + ahead;
    let x = line(t,route);
    if (mode === 'line')
      x +=
        Number(process.env.LEFT ?? 1) * band(t, 39, 43, 4) -
        Number(process.env.RIGHT ?? 0.3) * band(t, 47, 51, 4) -
        Number(process.env.ROCK ?? 0.94) * band(t, 73, 81, 5) +
        0.87 * band(t, 85, 92, 3) +
        0.85 * band(t, 114, 121, 4) -
        0.83 * band(t, 127, 132, 4) +
        0.81 * band(t, 136, 138, 3);
    if(t>151 && mode==='line'){
      const b=route===2&&t<=293?1:route;
      let target=0;
      for(const [j,dx] of notes[b])target+=dx*band(t,j-1.6,j+1.7,4);
      for(const [j,,dir,h,len] of ledges[b]){
        const k=band(t,j-1.2,j+len*.63,3.8);
        target+=( -dir*(h>.5?.91:.63)-target)*k;
      }
      x+=target;
    }
    const a = Math.atan2(x - c.x, ahead) - c.yaw;
    const axis = Math.max(-1, Math.min(1, 2.43 * Math.atan2(Math.sin(a), Math.cos(a))));
    if (c.s > high + 0.19) {
      high = c.s;
      slow = 0;
    } else slow++;
    if (c.winch.attached && c.s > pull + 2.75){operate(c,'winch'); retried=0;}
    if(slow>205 && c.winch.attached && retried<3){
      c.winch.detach();
      const next=targets(c).filter(({anchor,d})=>d>4&&anchor.point.y>c.y+.35);
      const steer=(a)=>Math.abs((a.point.x-c.x)/Math.max(1,-a.point.z-c.s)-(x-c.x)/ahead);
      next.sort(({anchor:a},{anchor:b})=>steer(a)-steer(b));
      if(retried===1 && !c.tools.planks.placed.length)operate(c,'boards');
      const alt=next[retried++];
      if(alt && c.winch.attach(c.vehicle,alt.anchor)){slow=0;uses.push([c.s.toFixed(1),alt.label]);}
    }
    if (frame > 160 && slow > 100 && mode === 'line' && !c.winch.attached && !bare) {
      const result = operate(c, 'winch');
      if (!c.winch.attached) break;
      uses.push([c.s.toFixed(1), result]);
      slow = 0;
      pull = c.s;
    }
    if (uses.length>45 || slow > 340 || c.vehicle.up().y < 0.3) break;
    step(c, { drive: 1, axis, winchIn: c.winch.attached });
  }
  console.log(
    rig,
    mode,
    's',
    c.s.toFixed(2),
    'side',
    (c.x - line(c.s,route)).toFixed(2),
    c.lookout ? 'DONE' : 'STOP',
    c.reason,
    'winch',
    uses,
  );
  console.log("up",c.vehicle.up().y.toFixed(2),"yaw",c.yaw.toFixed(2)); if(c.lookout) assert.equal(branch(c.x,c.s),route);
  if (mode === 'line' && !bare && !c.lookout) process.exitCode = 1;
  c.physics.free();
}
for (const mode of (process.env.TEST || 'line,centre').split(',')) for(const b of (mode==='centre'&&!process.env.START?[0]:routes))for(const from of (process.env.START||'10').split(',').map(Number))drive(mode,b,from);
