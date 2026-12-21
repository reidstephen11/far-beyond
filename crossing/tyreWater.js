import * as T from 'three';

// Four vehicle tyres and two optional trailer tyres. Keep the uniforms on
// the material so the reflected water can use Three's cloned uniforms too.
export function wheelUniforms() {
  return {
    hubs: { value: Array.from({ length: 6 }, () => new T.Vector4(0, 0, 0, 0)) },
    travel: { value: new T.Vector2() },
    towTravel: { value: new T.Vector2(0, -1) },
    drift: { value: new T.Vector2() },
    churn: { value: new T.Vector4() },
  };
}

// Some shallow pools are visual only. Use their actual surface height there,
// leaving the depth used for grip, flooding and scoring alone.
const flow = { x: 0, z: 0 };
export function updateWheels({ hubs, travel, towTravel, drift, churn }, c, level, flowing = true) {
  if (!c.tyres) return;
  const dir = c.v < -0.1 ? -1 : 1;
  travel.value.set(dir * Math.sin(c.yaw), -dir * Math.cos(c.yaw));
  const speed = Math.min(1, Math.abs(c.v) * 0.42);
  let wet = null;
  for (let i = 0; i < 4; i++) {
    const w = c.tyres[i];
    const leading = dir > 0 ? i < 2 : i >= 2;
    const depth = level == null ? w.depth : Math.max(0, level - w.h);
    churn.value.setComponent(i, c.vehicle?.wheels[i]?.spin ?? c.spin);
    hubs.value[i].set(w.x, -w.s, Math.min(1, depth * 6), speed * (leading ? 1 : 0.52));
    if (depth > 0) wet = hubs.value[i];
  }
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
  float tyreWash(vec2 point, float depth, float seconds) {
    if(depth<=0. || dot(travel,travel)<.5) return 0.;
    float wash=0.;
    for(int i=0;i<6;i++){
      vec2 r=point-hubs[i].xy;
      if(hubs[i].z<=0. || dot(r,r)>25.) continue;
      vec2 forward=i<4 ? travel : towTravel;
      float spin=i<4 ? churn[min(i,3)] : 0.;
      // The crest stays at the wheel. The stream carries older ripples
      // and the trailing arms of the wake farther downstream.
      float distanceOut=length(r);
      vec2 swept=r-drift*min(.88,.18*distanceOut);
      float radius=length(swept);
      float rings=sin(5.2*radius-seconds*3.4+.7*float(i))*max(0.,1.-radius/2.4);
      float ahead=dot(r,forward);
      vec2 right=vec2(-forward.y,forward.x);
      float side=abs(dot(r,right));
      float grain=sin(14.*r.x+9.*r.y-seconds*8.)*cos(11.*r.y+seconds*6.);
      float ridge=ahead+.78*side-.74+.05*grain;
      float bow=exp(-ridge*ridge*3.8)*(1.-smoothstep(.45,1.8,side));
      float curl=side-.31+.41*ahead;
      float roll=exp(-curl*curl*12.)*smoothstep(-2.,-.24,ahead)*(1.-smoothstep(.1,.68,ahead));
      float tail=max(0.,-dot(swept,forward));
      float trail=abs(dot(swept,right))-.38*tail+.09*grain;
      float wake=(1.-smoothstep(.04,.53+.05*tail,abs(trail)))*
        smoothstep(0.,.6,tail)*(1.-smoothstep(1.,4.4,tail));
      float spray=spin*exp(-dot(r,r))*(.26+.16*grain);
      wash+=hubs[i].z*(.16*rings+spray+hubs[i].w*
        (bow*(1.+.17*grain)+.36*roll+.48*wake))*(1.-smoothstep(4.,5.,distanceOut));
    }
    return clamp(wash,-.25,1.)*smoothstep(.0,.22,depth);
  }
`;

// Foam breaks into patches on the crest. Dark troughs keep the reflected
// water visible between waves, even in the brown pools.
export const tyreFoam = `
  // Tilt the reflection with the raised water, including the troughs.
  vec3 waveTilt(vec2 point, float wave) {
    vec3 surface=vec3(point.x,.22*wave,point.y);
    vec3 n=cross(dFdx(surface),dFdy(surface));
    return vec3(n.x,0.,n.z)*sign(n.y)*inversesqrt(max(dot(n,n),1.e-16));
  }
  float brokenFoam(float wave, vec2 p, float seconds) {
    if(wave<=0.) return 0.;
    float fleck=sin(p.x*18.+p.y*29.-seconds*5.)*sin(p.y*11.-p.x*23.+seconds*3.);
    return clamp(wave*(.89+.43*fleck)+.13*smoothstep(.24,.72,wave+fleck*.26),0.,1.);
  }
`;
