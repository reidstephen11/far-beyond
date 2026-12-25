import { surfaces, SurfaceId as S } from '../src/data/surfaces.ts';
import * as T from 'three';
import { grain } from '../tasmania/grain.js';
import { ground } from './drive.js';
import { followTruck, hitsTruck, outsideTruck, shellUniforms } from './truckShell.js';

const GRAVITY = 9.81;
/** A tyre can't fling dirt any faster than this, in metres a second. */
const FASTEST = 9;
/** Mud still comes up through this much water, as in a flooded bog hole. Deeper, it only splashes. */
const WADE = 0.8;

// What each surface throws. `rate` is pieces a second from one tyre at full spin.
const kinds = {
  mud: { rate: 300, small: 0.022, large: 0.078, stretch: 1.4 },
  earth: { rate: 260, small: 0.018, large: 0.07, stretch: 0.25 },
  stones: { rate: 180, small: 0.016, large: 0.05, stretch: 0 },
  sand: { rate: 300, small: 0.014, large: 0.045, stretch: 0.3 },
  salt: { rate: 170, small: 0.012, large: 0.05, stretch: 0 },
};

/** The kind of dirt under a tyre, or null on rock, timber and recovery boards. */
export function dirtUnder(surface, boggy) {
  if (surface === S.Rock || surface === S.Wood || surface === S.Board) return null;
  // Creek beds are washed clean. Soft ones give a little sand.
  if (surface === S.Water) return null;
  if (surface === S.SoftBed) return 'sand';
  if (boggy || surface === S.Mud || surface === S.BlackSoil) return 'mud';
  if (surface === S.Sand) return 'sand';
  if (surface === S.Gravel) return 'stones';
  if (surface === S.Salt) return 'salt';
  if (surface === undefined || surfaces[surface].dirtRate > 0) return 'earth';
  return null;
}

// A rough lump. Every piece is this shape, turned and stretched differently.
function lump() {
  const g = new T.IcosahedronGeometry(1, 0);
  const p = g.attributes.position;
  const v = new T.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    // Shared corners have the same position, so they move together.
    v.multiplyScalar(0.8 + 0.3 * Math.sin(v.x * 5.1 + v.y * 3.7 + v.z * 7.3));
    p.setXYZ(i, v.x, v.y * 0.8, v.z);
  }
  g.computeVertexNormals();
  return g;
}

/**
 * What is too fine to see as lumps: dust drifting off dry ground, and a sheet of spatter behind a
 * tyre digging in mud. Soft squares facing the camera, moved by the graphics chip in the same way.
 */
function haze(scene, small) {
  const limit = small ? 130 : 240;
  const geo = new T.InstancedBufferGeometry();
  const square = new T.PlaneGeometry(2, 2);
  geo.setIndex(square.index);
  geo.setAttribute('position', square.attributes.position);
  geo.instanceCount = limit;
  const attribute = (name) => {
    const a = new T.InstancedBufferAttribute(new Float32Array(limit * 4), 4);
    geo.setAttribute(name, a.setUsage(T.DynamicDrawUsage));
    return a;
  };
  const origin = attribute('origin'), // Where it started, and when.
    launch = attribute('launch'), // Its velocity, and how long it lasts.
    look = attribute('look'); // Colour, and strength. Negative strength is spatter.
  const now = { value: 0 };
  const mesh = new T.Mesh(
    geo,
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { now, grain: { value: grain() }, ...shellUniforms },
      vertexShader: `
      uniform float now;
      attribute vec4 origin;
      attribute vec4 launch;
      attribute vec4 look;
      varying vec2 at;
      varying vec4 shade;
      varying vec3 seed;
      varying vec3 spot;
      void main(){
        float age=now-origin.w, life=clamp(age/max(.01,launch.w),0.,1.);
        float mud=step(look.w,0.);
        // Air stops dust quickly. Spatter keeps going and falls.
        float drag=mix(2.6,.5,mud);
        vec3 p=origin.xyz+launch.xyz*(1.-exp(-drag*age))/drag;
        p.y-=mud*4.9*age*age;
        float size=mix(.1+.85*sqrt(life),.16+.75*life,mud);
        float on=step(0.,age)*step(age,launch.w);
        vec4 view=viewMatrix*vec4(p,1.);
        float a=origin.w*37.+origin.x*5.;
        at=position.xy;
        vec2 corner=mat2(cos(a),sin(a),-sin(a),cos(a))*position.xy*size*on;
        view.xy+=corner;
        spot=p+corner.x*vec3(viewMatrix[0].x,viewMatrix[1].x,viewMatrix[2].x)
          +corner.y*vec3(viewMatrix[0].y,viewMatrix[1].y,viewMatrix[2].y);
        seed=vec3(fract(a*.37),fract(a*.73),mud);
        // Never fill the lens with one square.
        shade=vec4(look.rgb,abs(look.w)*smoothstep(0.,.06,life)*pow(1.-life,mix(1.5,.8,mud))*smoothstep(.6,2.2,-view.z));
        gl_Position=projectionMatrix*view;
      }`,
      fragmentShader: `${outsideTruck}
      uniform sampler2D grain;
      varying vec3 spot;
      varying vec2 at;
      varying vec4 shade;
      varying vec3 seed;
      void main(){
        float edge=max(0.,1.-dot(at,at));
        vec3 n=texture2D(grain,at*mix(.16,.3,seed.z)+seed.xy).rgb;
        float dust=edge*edge*(.45+1.1*n.b);
        float drops=smoothstep(.49,.6,n.g*.6+n.b*.4+.16*(edge-.5))*smoothstep(0.,.3,edge);
        float a=shade.a*mix(dust,drops,seed.z);
        // A wide puff beside a tyre would otherwise show inside the cab and the tray.
        a*=outsideTruck(spot);
        if(a<.004) discard;
        gl_FragColor=vec4(shade.rgb*(.82+.36*n.r),a);
        #include <colorspace_fragment>
      }`,
    }),
  );
  mesh.name = 'dust and spatter';
  mesh.frustumCulled = false;
  mesh.renderOrder = 3;
  scene.add(mesh);
  const all = [origin, launch, look];
  let next = 0,
    until = 0;
  return {
    clear() {
      now.value = until = next = 0;
      launch.array.fill(0);
      for (const a of all) {
        a.clearUpdateRanges();
        a.needsUpdate = true;
      }
    },
    add(x, y, z, vx, vy, vz, life, colour, strength) {
      origin.setXYZW(next, x, y, z, now.value);
      launch.setXYZW(next, vx, vy, vz, life);
      look.setXYZW(next, colour.r, colour.g, colour.b, strength);
      for (const a of all) {
        a.addUpdateRange(next * 4, 4);
        a.needsUpdate = true;
      }
      until = Math.max(until, now.value + life);
      next = (next + 1) % limit;
    },
    step(dt, ready) {
      now.value += dt;
      mesh.visible = ready || now.value < until;
    },
  };
}

/**
 * Lumps of dirt and mud torn up by the tyres. Each is written once as it leaves the tread; the
 * graphics chip works out its flight, so a phone has nothing to update while they are in the air.
 */
export function roost(scene, tints) {
  const small = !!globalThis.window?.tvConvoy || globalThis.matchMedia?.('(pointer: coarse)').matches;
  const fine = haze(scene, small);
  const limit = small ? 660 : 1500;
  const share = small ? 0.55 : 1;
  const shape = lump();
  const geo = new T.InstancedBufferGeometry();
  geo.setAttribute('position', shape.attributes.position);
  geo.setAttribute('normal', shape.attributes.normal);
  geo.instanceCount = limit;
  const attribute = (name, size) => {
    const a = new T.InstancedBufferAttribute(new Float32Array(limit * size), size);
    geo.setAttribute(name, a.setUsage(T.DynamicDrawUsage));
    return a;
  };
  const origin = attribute('origin', 4), // Where it left the tyre, and when.
    launch = attribute('launch', 4), // Its velocity, and how long it flies.
    form = attribute('form', 4), // Size, stretch, time on the ground, turn.
    tint = attribute('tint', 3);
  const all = [origin, launch, form, tint];
  const now = { value: 0 };
  const material = new T.MeshLambertMaterial();
  material.customProgramCacheKey = () => 'roost';
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { now }, shellUniforms);
    shader.vertexShader =
      `${outsideTruck}
      uniform float now;
      attribute vec4 origin;
      attribute vec4 launch;
      attribute vec4 form;
      attribute vec3 tint;
      varying vec3 dirtTint;
      vec3 tumble(vec3 p, vec3 axis, float a) {
        return p * cos(a) + cross(axis, p) * sin(a) + axis * dot(axis, p) * (1. - cos(a));
      }
      ` +
      shader.vertexShader
        .replace(
          '#include <beginnormal_vertex>',
          `float age = now - origin.w;
          float air = clamp(age, 0., launch.w);
          float down = step(launch.w, age);
          vec3 axis = normalize(vec3(sin(form.w * 7.), .35, cos(form.w * 11.)));
          float turn = form.w * 6.3 + air * (5. + 9. * fract(form.w * 13.));
          vec3 objectNormal = tumble(normal, axis, turn);`,
        )
        .replace(
          '#include <begin_vertex>',
          `float left = launch.w + form.z;
          float size = form.x * step(0., age) * (1. - smoothstep(left, left + .3, age));
          // A lump right in front of the lens would fill the screen.
          vec3 place = origin.xyz + launch.xyz * air - vec3(0., ${GRAVITY / 2} * air * air, 0.);
          size *= smoothstep(.7, 2.4, distance(cameraPosition, place)) * outsideTruck(place);
          vec3 going = launch.xyz - vec3(0., ${GRAVITY} * air, 0.);
          vec3 way = going / max(.01, length(going));
          vec3 transformed = tumble(position, axis, turn);
          // Wet mud strings out in the air and flattens where it lands.
          transformed += way * dot(transformed, way) * form.y * (1. - down);
          transformed.y *= 1. - .45 * down;
          transformed = transformed * size + place;
          dirtTint = tint;`,
        );
    shader.fragmentShader =
      'varying vec3 dirtTint;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        '#include <color_fragment>\ndiffuseColor.rgb *= dirtTint;',
      );
  };
  const mesh = new T.Mesh(geo, material);
  mesh.name = 'flung dirt';
  mesh.frustumCulled = false;
  mesh.receiveShadow = true;
  scene.add(mesh);

  const colour = new T.Color();
  const emit = new Float64Array(6),
    puffs = new Float64Array(6);
  let next = 0,
    until = 0,
    player;
  // One way for a piece to leave the tread, and when it lands or hits the truck.
  const flight = {};
  function aim(w, level, angle, dir, side, slip, roll) {
    const sn = Math.sin(angle),
      cs = Math.cos(angle);
    // Dirt leaves the tread at a tangent, as the tyre lifts it behind the contact patch.
    // Most goes back low under the bumper. The rest comes up past the outside of the truck, not
    // through its tray, where the driver can see it from the chase camera.
    const steep = Math.random() < 0.42;
    const lift = steep ? 0.6 + 0.5 * Math.random() : 0.15 + 0.4 * Math.random();
    const flung = Math.min(steep ? 6.6 : FASTEST, 0.9 + slip * (0.68 + 0.4 * Math.random()));
    const pace = slip ? flung * (0.75 + 0.25 * Math.random()) : 0.5 + roll * 0.1;
    const back = pace * Math.cos(lift);
    const out = side * back * (steep ? 0.25 + 0.4 * Math.random() : 0.24 * Math.random() - 0.06);
    const behind = 0.36 * Math.sin(lift);
    const across = side * (0.1 * Math.random() + (steep ? 0.05 : -0.05));
    const x = w.x - sn * dir * behind + cs * across,
      s = w.s - cs * dir * behind - sn * across,
      y = Math.max(level, w.h + 0.04 + 0.36 * (1 - Math.cos(lift)));
    const vx = cs * out - sn * dir * back,
      vs = -sn * out - cs * dir * back,
      vy = pace * Math.sin(lift);
    // Find where it comes down. The second pass uses the ground height there.
    let floor = Math.max(level, w.h),
      air = 0;
    for (let i = 0; i < 2; i++) {
      air = (vy + Math.sqrt(Math.max(0, vy * vy + 2 * GRAVITY * (y - floor)))) / GRAVITY;
      if (!i) floor = Math.max(level, ground(x + vx * air, s + vs * air));
    }
    // Pieces from the front tyres would otherwise go up through the floor and out of the tray.
    const hit = hitsTruck(x, y, -s, vx, vy, -vs, air, GRAVITY);
    Object.assign(flight, { x, y, s, vx, vy, vs, air: Math.min(air, hit), hit: hit < air });
    return flight;
  }
  function throwOne(w, kind, level, angle, dir, side, slip, roll, dt) {
    const k = kinds[kind];
    let f;
    for (let i = 0; i < 4; i++) {
      f = aim(w, level, angle, dir, side, slip, roll);
      if (!f.hit) break;
    }
    const { x, y, s, vx, vy, vs, air, hit } = f;
    const spread = Math.random() ** 2;
    const size = k.small + (k.large - k.small) * spread * (0.55 + 0.45 * Math.min(1, slip / 5));
    // Lumps rest on dry ground for a moment. They vanish under water.
    // One that hits the truck shrinks away before it gets there.
    const rest = hit ? -0.3 : level > w.h + 0.015 ? 0 : 0.35 + Math.random() * 0.9;
    const i = next;
    next = (next + 1) % limit;
    const born = now.value - Math.random() * dt;
    origin.setXYZW(i, x, y, -s, born);
    launch.setXYZW(i, vx, vy, -vs, air);
    form.setXYZW(i, size, k.stretch * (0.4 + 0.6 * Math.random()), rest, Math.random());
    colour.set(tints[kind]).multiplyScalar(0.68 + 0.6 * Math.random());
    tint.setXYZ(i, colour.r, colour.g, colour.b);
    until = Math.max(until, born + air + Math.max(0, rest) + 0.3);
  }
  // `amount` is 0 to 1. Dust hangs behind the truck. Spatter flies with the lumps.
  function throwFine(i, w, kind, angle, dir, side, slip, amount, dt, dusty) {
    const mud = kind === 'mud';
    puffs[i] += dt * share * 64 * amount;
    const count = Math.min(3, Math.floor(puffs[i]));
    puffs[i] %= 1;
    const sn = Math.sin(angle),
      cs = Math.cos(angle);
    for (let k = 0; k < count; k++) {
      // A digging tyre throws both. A rolling one only lifts dust, or flicks wet mud.
      const spatter = !dusty || mud || (kind !== 'dust' && slip > 1 && Math.random() < 0.55);
      const back =
        dir * Math.min(FASTEST, slip) * (spatter ? 0.5 + 0.35 * Math.random() : 0.3 + 0.4 * Math.random());
      const out = side * Math.random() * (spatter ? 0.12 * Math.abs(back) + 0.2 : 0.7);
      colour
        .set(tints[spatter ? kind : kind === 'sand' || kind === 'salt' ? kind : 'dust'])
        .multiplyScalar(spatter ? 0.8 : 1);
      fine.add(
        w.x - sn * dir * 0.2,
        w.h + w.depth + 0.12,
        -(w.s - cs * dir * 0.2),
        cs * out - sn * back,
        spatter
          ? 0.6 + Math.min(FASTEST, slip) * 0.5 * Math.random()
          : 0.35 + Math.random() * 0.5 + slip * 0.05,
        sn * out + cs * back,
        spatter ? 0.45 + 0.3 * Math.random() : 0.9 + Math.random() * 0.8,
        colour,
        spatter ? -0.95 : 0.14 + 0.2 * amount,
      );
    }
  }
  function upload(first, count) {
    for (const a of all) {
      // The ring may wrap past its end.
      const tail = Math.min(count, limit - first);
      a.addUpdateRange(first * a.itemSize, tail * a.itemSize);
      if (count > tail) a.addUpdateRange(0, (count - tail) * a.itemSize);
      a.needsUpdate = true;
    }
  }
  /**
   * `tyre` is the contact patch, `wheel` the driven wheel above it (none on a trailer) and `side`
   * -1 on the left, 1 on the right.
   */
  function tear(i, tyre, wheel, c, boggy, dt, dusty) {
    if (!tyre.contact) return 0;
    const rock = wheel?.surface === S.Rock;
    const kind = rock ? 'dust' : dirtUnder(wheel?.surface, boggy);
    if (!kind) return 0;
    if (tyre.depth > (kind === 'mud' ? WADE : kind === 'sand' ? 0.3 : 0.015)) return 0;
    const slip = wheel?.treadSlip ?? 0;
    const spin = Math.abs(slip) < 0.15 ? 0 : Math.abs(slip);
    const roll = Math.abs(c.v);
    // Rolling tyres only flick up soft mud. Spinning ones dig.
    const rolling = kind === 'mud' && roll > 2.3 ? Math.min(0.24, roll * 0.02) : 0;
    const work = Math.max(rolling, Math.min(1, spin / 7) ** 0.65);
    const dir = Math.sign(spin ? slip : c.v) || 1;
    const angle = c.yaw + (wheel?.steer ?? 0),
      side = i % 2 ? 1 : -1;
    // A rolling tyre lifts a little dust off dry ground. Wet ground raises none.
    const drift = roll > (kind === 'sand' ? 1.05 : 2.3) ? Math.min(0.4, roll * 0.035) : 0;
    const amount =
      kind === 'mud' ? work * (spin ? 1 : 0.5) : Math.max(dusty ? drift : 0, rock && !dusty ? 0 : work);
    // Bare rock has only its dust to give.
    throwFine(i, tyre, kind, angle, dir, side, spin, rock ? amount * 0.4 : amount, dt, dusty);
    if (rock) return 0;
    emit[i] += dt * share * kinds[kind].rate * work * (1 - (0.6 * tyre.depth) / WADE);
    const count = Math.min(Math.floor(emit[i]), 24);
    emit[i] %= 1;
    for (let k = 0; k < count; k++)
      throwOne(tyre, kind, tyre.h + tyre.depth, angle, dir, side, spin, roll, dt);
    return count;
  }
  return (c, dt, tyres, boggy, dusty) => {
    if (player !== c) {
      player = c;
      now.value = until = next = 0;
      emit.fill(0);
      puffs.fill(0);
      fine.clear();
      form.array.fill(0);
      upload(0, limit);
    }
    now.value += dt;
    fine.step(dt, c.phase === 'ready');
    followTruck(c);
    const first = next;
    let count = 0;
    for (let i = 0; i < tyres.length; i++)
      count += tear(i, tyres[i], c.vehicle.wheels[i], c, boggy(tyres[i]), dt, dusty);
    if (count) upload(first, Math.min(count, limit));
    // Draw it once at the start line so the first wheelspin doesn't wait for its shader.
    mesh.visible = c.phase === 'ready' || now.value < until;
  };
}
