import * as T from 'three';

// The driver's cabin, shared by every sheet of water and set once a frame from the
// truck as drawn (crossing/cabinView.js). An empty box until then keeps nothing out.
export const cabin = {
  cabinInverse: { value: new T.Matrix4() },
  cabinMin: { value: new T.Vector3(1, 1, 1) },
  cabinMax: { value: new T.Vector3(-1, -1, -1) },
  cabinNose: { value: new T.Vector2() },
};
export const cabinShape = `
  uniform mat4 cabinInverse;
  uniform vec3 cabinMin, cabinMax;
  // Half width at the firewall, and where the body reaches its full width.
  uniform vec2 cabinNose;
  float cabinSide(float z) {
    return mix(cabinNose.x,cabinMax.x,clamp((z-cabinMin.z)/(cabinNose.y-cabinMin.z),0.,1.));
  }
  // The body keeps the creek out. What has leaked in is drawn at its own level.
  bool insideCabin(vec3 world) {
    vec3 p=(cabinInverse*vec4(world,1.)).xyz;
    return all(greaterThan(p,cabinMin)) && all(lessThan(p,cabinMax)) && abs(p.x)<cabinSide(p.z);
  }
`;

// Four vehicle tyres and two optional trailer tyres. Keep the uniforms on
// the material so the reflected water can use Three's cloned uniforms too.
export function wheelUniforms() {
  return {
    hubs: { value: Array.from({ length: 6 }, () => new T.Vector4(0, 0, 0, 0)) },
    truck: { value: new T.Vector4(0, 0, 0, 0) },
    travel: { value: new T.Vector2() },
    towTravel: { value: new T.Vector2(0, -1) },
    drift: { value: new T.Vector2() },
    churn: { value: new T.Vector4() },
    ...cabin,
  };
}

// Some shallow pools are visual only. Use their actual surface height there,
// leaving the depth used for grip, flooding and scoring alone.
const flow = { x: 0, z: 0 };
export function updateWheels({ hubs, truck, travel, towTravel, drift, churn }, c, level, flowing = true) {
  if (!c.tyres) return;
  const dir = c.v < -0.1 ? -1 : 1;
  travel.value.set(dir * Math.sin(c.yaw), -dir * Math.cos(c.yaw));
  const speed = Math.min(1, Math.abs(c.v) * 0.42);
  let wet = null,
    depthSum = 0;
  for (let i = 0; i < 4; i++) {
    const w = c.tyres[i];
    const leading = dir > 0 ? i < 2 : i >= 2;
    const depth = level == null ? w.depth : Math.max(0, level - w.h);
    depthSum += depth;
    churn.value.setComponent(i, c.vehicle?.wheels[i]?.spin ?? c.spin);
    hubs.value[i].set(w.x, -w.s, Math.min(1, depth * 6), speed * (leading ? 1 : 0.52));
    if (depth > 0) wet = hubs.value[i];
  }
  // Paperbark's bow wave depends on the truck alone. A wet trailer can still
  // leave its own wake after the truck has climbed out of the creek.
  const depth = depthSum / 4;
  const push = T.MathUtils.smoothstep(Math.abs(c.v), 0.12, 2.8) * T.MathUtils.smoothstep(depth, 0.02, 0.24);
  truck.value.set(c.x, -c.s, push, Math.min(1, depth * 9));
  // The trailer can be travelling across the truck's path in a turn.
  towTravel.value.copy(travel.value);
  let towSpeed = speed;
  let measuredTow = false;
  for (let i = 0; i < 2; i++) {
    const wheel = c.trailer?.wheels[i];
    const hub = hubs.value[i + 4];
    if (!wheel?.contact) hub.set(0, 0, 0, 0);
    else {
      const { x, y, z } = wheel.contactPoint;
      const surface = level ?? c.physics.ground.waterSurfaceAt(x, z);
      const depth = T.MathUtils.clamp(((surface ?? y) - y) * 6, 0, 1);
      if (depth > 0 && !measuredTow && c.trailer.body) {
        measuredTow = true;
        const velocity = c.trailer.body.linvel();
        const magnitude = Math.hypot(velocity.x, velocity.z);
        if (magnitude > 0.1) towTravel.value.set(velocity.x, velocity.z).divideScalar(magnitude);
        towSpeed = Math.min(1, magnitude * 0.42);
      }
      hub.set(x, z, depth, towSpeed * 0.48);
      if (depth > 0) wet ??= hub;
    }
  }
  drift.value.set(0, 0);
  if (!wet) travel.value.set(0, 0);
  else if (flowing && c.physics?.ground.waterFlowAt) {
    c.physics.ground.waterFlowAt(wet.x, wet.y, flow);
    drift.value.set(flow.x, flow.z);
  }
}

// Evaluate at water vertices, skipping dry ground and distant wheels before
// doing the more expensive wave calculations.
export const tyreWater = `
  uniform vec4 hubs[6];
  uniform vec2 travel, towTravel, drift;
  uniform vec4 churn;
  varying float nearWheel;
  float tyreWash(vec2 point, float depth) {
    nearWheel=0.;
    if(depth<=0. || dot(travel,travel)<.5) return 0.;
    float wash=0.;
    for(int i=0;i<6;i++){
      vec2 r=point-hubs[i].xy;
      if(hubs[i].z<=0. || dot(r,r)>25.) continue;
      nearWheel=1.;
      vec2 forward=i<4 ? travel : towTravel;
      float spin=i<4 ? churn[min(i,3)] : 0.;
      // Keep the lift local to the tyres, as in Blackwater. The long bow
      // and wake are drawn separately so they don't follow the mesh edges.
      float distanceOut=length(r);
      vec2 swept=r-drift*min(.88,.18*distanceOut);
      float ahead=dot(r,forward);
      vec2 right=vec2(-forward.y,forward.x);
      float side=abs(dot(r,right));
      float ridge=ahead+.82*side-.57;
      float roll=exp(-ridge*ridge*10.)*(1.-smoothstep(.12,1.18,side));
      float curl=abs(dot(swept,right))-.3+.41*ahead;
      roll+=.56*exp(-curl*curl*12.)*smoothstep(-2.,-.24,ahead)*(1.-smoothstep(.1,.68,ahead));
      if(i>=4){
        float tail=max(0.,-dot(swept,forward));
        float trail=abs(dot(swept,right))-.38*tail;
        roll+=(1.-smoothstep(.04,.53+.05*tail,abs(trail)))*
          smoothstep(0.,.6,tail)*(1.-smoothstep(1.,4.4,tail));
      }
      float churnLift=spin*exp(-dot(r,r))*.32;
      wash+=hubs[i].z*(churnLift+hubs[i].w*roll)*(1.-smoothstep(4.,5.,distanceOut));
    }
    return min(wash,1.)*smoothstep(.0,.22,depth);
  }
`;

// The original Wire Ridge bow curves around the bumper and the two arms
// feather out behind it. Each track supplies irregular detail from its water.
export const tyreFoam = `
  ${cabinShape}
  uniform vec4 truck;
  uniform vec2 travel, drift;
  uniform vec4 hubs[6];
  varying float nearWheel;
  float wakeFoam(float wash, vec2 p, float depth, float seconds, float grain) {
    float froth=wash*(.21+.17*grain);
    // A ripple can fit between two vertices on the lake. Draw the rings
    // on the surface and skip this loop away from wet wheels.
    if(nearWheel>0. && depth>0.){
      float rings=0.;
      for(int i=0;i<6;i++){
        vec2 r=p-hubs[i].xy;
        if(hubs[i].z<=0. || dot(r,r)>9.) continue;
        float radius=length(r-drift*min(.24,.17*length(r)));
        float pulse=sin(8.*radius-seconds*3.4+.7*float(i)+.62*grain);
        rings=max(rings,hubs[i].z*smoothstep(.15,1.,pulse)*(1.-smoothstep(.2,2.1,radius)));
      }
      froth+=.065*rings*smoothstep(0.,.13,depth);
    }
    if(truck.z<=0. || depth<=.04) return froth;
    vec2 offset=p-truck.xy;
    float fore=dot(offset,travel);
    vec2 right=vec2(-travel.y,travel.x);
    float side=dot(offset,right);
    float tail=max(0.,1.62-fore);
    float across=abs(side-.07*tail*dot(drift,right));
    float lip=abs(fore-1.95+.36*side*side+grain*.05);
    float bow=(1.-smoothstep(.05,.36,lip))*(1.-smoothstep(.76,1.45,abs(side)));
    float feather=abs(across-.86-tail*.30+grain*.16);
    float wake=(1.-smoothstep(.03,.22+.052*tail,feather))*
      smoothstep(0.,.65,tail)*(1.-smoothstep(1.,9.,tail));
    return max(froth,truck.z*(bow*.73+wake*(.42+.38*grain))*smoothstep(.04,.22,depth));
  }
`;
