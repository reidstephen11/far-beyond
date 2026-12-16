import * as T from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { gust } from './vegetation.js';
import { height, line, station, at, level, rocks, band } from './route.js';
import { stream } from '../crossing/fracture.js';

// Render the nearest water level with a single reflected view. The water is
// opaque. Only standing ripples give away the rocks below the creek.
export function pools(scene) {
  const ranges = [];
  let first = 0,
    wetArea;
  const view = new T.Frustum(),
    projection = new T.Matrix4();
  const geometry = mergeGeometries(
    [
      [1, 157, 8],
      [296, 352, 106],
      [522, 682, 8.2],
      [969, 1157, 8.2],
    ].map(([lo, hi, width]) => {
      const span = at(hi) - at(lo),
        creek = lo === 296;
      const g = new T.PlaneGeometry(width, span, creek ? 354 : 55, Math.ceil(span / 0.135));
      const p = g.attributes.position,
        depth = new Float32Array(p.count),
        y = level((hi + lo) / 2);
      for (let i = 0; i < p.count; i++) {
        const s = p.getY(i) + span / 2 + at(lo),
          x = line(creek ? at(324) : s) + p.getX(i);
        p.setXYZ(i, x, s, 0);
        depth[i] = y - height(x, s);
      }
      g.setAttribute('depth', new T.BufferAttribute(depth, 1));
      // The combined geometry spans the entire episode. Test short strips against
      // the camera so a pool behind the truck never triggers a second scene render.
      const { widthSegments: cols, heightSegments: rows } = g.parameters;
      const strips = [];
      for (let row = 0; row < rows; row += 40) {
        const end = Math.min(row + 40, rows);
        const box = new T.Box3();
        // Plane rows run from the far end to the near end. Include the bow wave.
        box.min.set(Infinity, y - 0.04, -p.getY(row * (cols + 1)));
        box.max.set(-Infinity, y + 1.7, -p.getY(end * (cols + 1)));
        for (let j = row; j <= end; j++) {
          const k = j * (cols + 1);
          box.min.x = Math.min(box.min.x, p.getX(k));
          box.max.x = Math.max(box.max.x, p.getX(k + cols));
        }
        strips.push({ box, start: first + row * cols * 6, end: first + end * cols * 6 });
      }
      ranges.push({ strips, lo, hi, y, creek });
      first += g.index.count;
      return g;
    }),
  );
  const mobile = globalThis.matchMedia?.('(pointer: coarse)').matches;
  const shader = {
    name: 'Peat water',
    uniforms: {
      ...Reflector.ReflectorShader.uniforms,
      time: { value: 0 },
      current: { value: 0 },
      rainAmount: { value: scene.userData.weather?.rain ?? 1 },
      boils: { value: rocks.map(([x, m]) => new T.Vector2(line(at(m)) + x, -at(m))) },
      hubs: { value: Array.from({ length: 4 }, () => new T.Vector4()) },
      truck: { value: new T.Vector4() },
      fwd: { value: new T.Vector2(0, 1) },
    },
    vertexShader: `
      uniform mat4 textureMatrix;
      attribute float depth;
      uniform vec4 hubs[4];
      uniform vec2 fwd;
      uniform float time;
      varying vec4 mirror;
      varying vec3 world;
      varying float bed, crest;
      uniform float current;
      uniform vec2 boils[3];
      void main(){
        world=(modelMatrix*vec4(position,1.)).xyz;
        mirror=textureMatrix*vec4(position,1.);
        // A standing bow wave folds outwards at each front tyre.
        float lift=0.;
        if (depth>0.){
          for(int i=0;i<4;i++){
            vec2 r=world.xz-hubs[i].xy;
            if(dot(r,r)>11.) continue;
            float a=dot(fwd,r);
            float d=dot(vec2(-fwd.y,fwd.x),r)*hubs[i].w;
            float ridge=a+.82*abs(d)-.57;
            float roll=.25*exp(-ridge*ridge*10.)*(1.-smoothstep(.12,1.18,abs(d)));
            float curl=d-.3+.41*a;
            roll+=.14*exp(-curl*curl*12.)*smoothstep(-2.,-.24,a)*(1.-smoothstep(.1,.68,a));
            float ruffle=sin(24.*r.y+15.*r.x+time*12.)*cos(r.x*32.-time*18.);
            lift+=hubs[i].z*(roll*(1.+.2*ruffle)+.018*ruffle*exp(-dot(r,r)));
          }
        }
        crest=lift*smoothstep(0.,.14,depth);
        world.y+=crest+current*.028*sin(6.*world.x-8.*time+sin(world.z*2.));
        gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
        bed=depth;
      }`,
    fragmentShader: `
      uniform sampler2D tDiffuse;
      uniform float rainAmount;
      uniform float time;
      uniform vec4 truck;
      uniform vec2 fwd;
      varying vec4 mirror;
      varying vec3 world;
      varying float bed, crest;
      uniform float current;
      uniform vec2 boils[3];
      float hash(vec2 p){
        vec3 a=fract(p.xyx*vec3(.1031,.11369,.13787));
        a+=dot(a,a.yzx+19.19);
        return fract((a.x+a.y)*a.z);
      }
      float noise(vec2 p){
        vec2 j=floor(p),k=fract(p);
        k=k*k*(3.-2.*k);
        return mix(mix(hash(j),hash(j+vec2(1.,0.)),k.x),mix(hash(j+vec2(0.,1.)),hash(j+1.),k.x),k.y);
      }
      // Short ring trains from scattered raindrops.
      float drop(vec2 a){
        vec2 tile=floor(a);
        float h=hash(tile);
        float r=length(fract(a)-.33-.34*vec2(h,hash(tile+39.)));
        float age=fract(time*.83+h*16.);
        float edge=r-age*.43;
        return sin(edge*115.)*exp(-abs(edge)*25.)*(1.-age);
      }
      void main(){
        vec2 p=world.xz,v=p-truck.xy;
        float along=dot(fwd,v), across=abs(dot(vec2(-fwd.y,fwd.x),v));
        float wake=along+1.5*across-3.25;
        float bow=exp(-abs(wake)*2.)*smoothstep(.2,1.,across);
        float roll=exp(-abs(across-1.02)*2.)*smoothstep(-5.,-1.5,along)*(1.-smoothstep(.9,2.,along));
        float wash=(bow+roll)*truck.z;
        vec2 drift=p-current*time*vec2(1.27,-.13);
        float chop=noise(drift*6.3+time*.91)+noise(drift*14.2-time*1.32)*.54;
        float ripple=rainAmount*(drop(p*1.21)+drop(p*1.53+.67));
        float w=sin(p.y*27.+2.8*noise(p*3.6)+time*1.45)+.49*cos(47.*p.y-6.*p.x-time*1.8);
        vec2 uv=mirror.xy/mirror.w;
        float distort=.0018*w+.003*(chop-.71)+.010*ripple+wash*.024*sin(22.*wake+chop);
        uv+=vec2(.61*distort,distort+.17*crest);
        vec3 reflected=texture2D(tDiffuse,uv).rgb;
        float distanceToEye=length(cameraPosition-world);
        float shallow=1.-smoothstep(.025,.46,bed);
        float fresnel=pow(1.-abs(normalize(cameraPosition-world).y),3.);
        vec3 mud=mix(vec3(.076,.031,.014),vec3(.245,.125,.053),shallow);
        float stain=noise(p*2.+.2*w)*.38+noise(p*21.)*.19;
        mud*=.7+stain+.09*chop;
        mud=mix(mud,vec3(.124,.067,.034)*(.65+chop),current*.86);
        vec3 color=mix(mud,reflected*vec3(1.,.95,.84),.115+.44*fresnel);
        float foam=(.31+.59*chop)*wash+smoothstep(.7,1.,stain+.21*shallow)*.3;
        color=mix(color,vec3(.59,.38,.21),min(.76,foam));
        if(current>.5){
          float white=smoothstep(.59,.89,noise(drift*vec2(.96,6.4)))*.27;
          for(int i=0;i<3;i++){
            vec2 q=p-boils[i];
            float f=length(q*vec2(.88,1.4))-.77-.62*q.x+.09*chop;
            white+=smoothstep(.32,.97,chop)*exp(-abs(f)*6.-.53*abs(q.x));
          }
          color=mix(color,vec3(.81,.86,.79),clamp(white,0.,.81));
        }
        color+=.022*ripple+.067*max(ripple,0.)+.006*w;
        float ridge=smoothstep(.032,.24,crest*(.66+chop));
        color=mix(color,mix(vec3(.24,.102,.042),vec3(.86,.64,.37),smoothstep(.56,1.3,chop)),ridge);
        color*=1.-.48*exp(-.76*across*across-.22*along*along)*truck.w;
        color=mix(color,vec3(.39,.455,.465),1.-exp(-.00058*distanceToEye*distanceToEye));
        gl_FragColor=vec4(max(vec3(.001),color),1.);
        #include <colorspace_fragment>
      }`,
  };
  const lake = new Reflector(geometry, {
    shader,
    textureWidth: mobile ? 320 : 640,
    textureHeight: mobile ? 180 : 360,
    multisample: 0,
  });
  if (mobile) lake.getRenderTarget().texture.type = T.UnsignedByteType;
  lake.rotation.x = -Math.PI / 2;
  lake.name = 'Blackwater';
  // Check the live camera before throttling reflections, including after a look back.
  const reflect = lake.onBeforeRender;
  let last = 0;
  lake.onBeforeRender = function (renderer, sc, cam) {
    if (!wetArea) return;
    view.setFromProjectionMatrix(projection.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    let start = Infinity,
      end = 0;
    for (const strip of wetArea.strips) {
      if (!view.intersectsBox(strip.box)) continue;
      start = Math.min(start, strip.start);
      end = strip.end;
    }
    if (!end) {
      geometry.setDrawRange(0, 0);
      last = 0;
      return;
    }
    geometry.setDrawRange(start, end - start);
    const now = performance.now();
    // On Low, space out the second full render under the water. Ripples still move every frame.
    if (last && now - last < (lake.userData.lowDetail ? 130 : mobile ? 77 : 34)) return;
    reflect.call(this, renderer, sc, cam);
    last = now;
  };
  scene.add(lake);
  const u = lake.material.uniforms;
  const weather = scene.userData.weather;
  const rain = weather ? null : showers(scene);
  return (t, c) => {
    const m = station(c.s);
    const area = ranges.find((r) => m >= r.lo - 64 && m <= r.hi + 64);
    if (area !== wetArea) last = 0;
    wetArea = area;
    lake.visible = !!wetArea;
    if (wetArea) {
      lake.position.y = wetArea.y;
      u.current.value = wetArea.creek ? 1 : 0;
    }
    const squall = 0.5 + 0.32 * Math.sin(t * 0.66) + 0.18 * Math.sin(t * 1.68 + 0.3);
    const wind = 0.21 + 0.42 * squall + 0.46 * band(m, 520, 690, 32) + 0.23 * band(m, 955, 1185, 50);
    gust.value.set(t, wind * (weather ? 0.16 + 0.46 * weather.rain : 0.62));
    if (!weather)
      scene.fog.density =
        0.026 + 0.008 * squall + 0.008 * band(m, 864, 955, 32) + 0.004 * band(m, 967, 1150, 25);
    rain?.(t, c, wind, squall);
    u.time.value = t;
    const speed = Math.abs(c.v),
      wet = Math.min(1, c.depth * 9);
    u.truck.value.set(c.x, -c.s, wet * Math.min(1, speed * 0.32 + 0.34 * c.spin), wet);
    const dir = c.v < -0.1 ? -1 : 1;
    u.fwd.value.set(dir * Math.sin(c.yaw), -dir * Math.cos(c.yaw));
    c.tyres.forEach((w, i) => {
      const strength = Math.min(1, w.depth * 5) * Math.min(1, speed * 0.18 + 0.21 * c.spin);
      const leads = dir > 0 ? i < 2 : i >= 2;
      u.hubs.value[i].set(w.x, -w.s, strength * (leads ? 1 : 0.61), dir * (i % 2 ? 1 : -1));
    });
  };
}

// Share the same pool of wind-driven streaks on any route. Only the number
// of drops and their opacity vary between steady rain and a squall.
export function showers(scene, amount = 1) {
  const mobile = globalThis.matchMedia?.('(pointer: coarse)').matches;
  const rainGeo = new T.BufferGeometry(),
    rainCount = Math.round((mobile ? 1060 : 2840) * amount),
    coords = new Float32Array(rainCount * 6),
    rnd = stream(894);
  // Each streak has two copies of a fixed seed. The sign selects its end.
  // Animate on the GPU so a squall only uploads the truck pose, time and wind.
  const rates = new Float32Array(rainCount * 2);
  for (let i = 0; i < rainCount; i++) {
    const x = rnd() * 32 - 16,
      y = rnd() * 12,
      z = rnd() * 32 - 16;
    coords.set([x, y, z, x, y, z], i * 6);
    rates[2 * i] = 0.65 + 0.7 * rnd();
    rates[2 * i + 1] = -rates[2 * i];
  }
  rainGeo.setAttribute('position', new T.BufferAttribute(coords, 3));
  rainGeo.setAttribute('rate', new T.BufferAttribute(rates, 1));
  const weather = new T.Vector2(),
    centre = new T.Vector3();
  const material = new T.LineBasicMaterial({
    color: 0xd9e7ee,
    transparent: true,
    opacity: 0.27,
    depthWrite: false,
  });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.weather = { value: weather };
    shader.uniforms.rainCentre = { value: centre };
    shader.vertexShader =
      `attribute float rate;
      uniform vec2 weather;
      uniform vec3 rainCentre;
    ` +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      float k = abs(rate), wind = weather.y;
      float fall = mod(position.y + weather.x * k * 14., 12.);
      vec3 transformed = vec3(position.x + fall * wind * .69, rainCentre.y + 9. - fall, position.z);
      transformed.xz += 32. * floor((rainCentre.xz - transformed.xz) / 32. + .5);
      if (rate < 0.) transformed += vec3(.28 * wind * k, -.41 * k, .048);
    `,
      );
  };
  const rain = new T.LineSegments(rainGeo, material);
  rain.frustumCulled = false;
  scene.add(rain);
  return (t, c, wind, squall) => {
    rain.material.opacity = (0.22 + 0.12 * squall) * (0.55 + 0.45 * amount);
    weather.set(t, wind);
    centre.set(c.x, c.y, -c.s);
  };
}
