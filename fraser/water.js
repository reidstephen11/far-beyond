import { tyreWater, tyreFoam, wheelUniforms, updateWheels } from '../crossing/tyreWater.js';
import * as T from 'three';
import { coast, creeks, end, height, line } from './route.js';
import { grain } from '../tasmania/grain.js';
import { forestHaze, sunward } from './dawn.js';

// Still fresh water, flowing creeks and breakers share their shoreline with
// the wheel surface. Only the last few metres of foam wash up over dry sand.
export function water(scene, sun, canopy) {
  const uniforms = {
    clock: { value: 0 },
    grainMap: { value: grain() },
    source: {
      value: scene.userData.weather && scene.userData.weather.id !== 'clear' ? new T.Vector3() : sunward,
    },
    ...wheelUniforms(),
    viewFog: { value: scene.fog.color },
    sunDepth: { value: null },
    sunSpace: { value: sun.shadow.matrix },
    density: { value: 0 },
    forest: canopy,
  };
  const sheets = [];
  function sheet(kind, x, s, w, l, y, n, rows, flow = 0) {
    const g = new T.PlaneGeometry(w, l, n, rows);
    const pos = g.attributes.position,
      depth = new Float32Array(pos.count),
      shore = new Float32Array(pos.count);
    for (let i = 0; i < pos.count; i++) {
      // Keep the fine spacing near the drivable shore. The distant water
      // can use longer triangles without adding more work on a phone.
      const across = pos.getX(i) / w + 0.5;
      const u =
          x - w / 2 + (kind === 'CREEK' ? w * across : 0.36 * n * across + (w - 0.36 * n) * across ** 4),
        v = s + pos.getY(i);
      pos.setXYZ(i, u, y, -v);
      depth[i] = y - height(u, v);
      shore[i] = u - coast(v);
    }
    g.setAttribute('depth', new T.BufferAttribute(depth, 1));
    g.setAttribute('shore', new T.BufferAttribute(shore, 1));
    const mat = new T.ShaderMaterial({
      defines: { [kind]: 1 },
      uniforms: { ...uniforms, flow: { value: flow } },
      transparent: true,
      depthWrite: false,
      vertexShader: `
        ${tyreWater}
        attribute float depth,shore;
        uniform float clock;
        varying vec3 w;
        varying float d,edge,phase,wash;
        void main(){
          w=position;d=depth;edge=shore;
          phase=shore*.56+clock*1.58+.57*sin(w.z*.22+clock*.43)+.31*cos(w.z*.48);
          #ifdef SEA
            float waves=smoothstep(1.,11.,edge);
            w.y+=waves*(.33*sin(phase)+.08*sin(phase*2.8+w.z*.3));
            w.y+=(1.-waves)*(.069+.117*sin(clock*1.36+w.z*.17)+.028*sin(w.z*.82));
          #endif
          wash=tyreWash(w.xz,d);
          w.y+=.08*wash;
          gl_Position=projectionMatrix*modelViewMatrix*vec4(w,1.);
        }`,
      fragmentShader: `${tyreFoam}${forestHaze}

        varying vec3 w;
        varying float d,edge,phase,wash;
        uniform vec3 source,viewFog;
        uniform float clock,flow,density,forest;
        uniform sampler2D grainMap;
        uniform highp sampler2DShadow sunDepth;
        uniform mat4 sunSpace;
        void main(){
          if(insideCabin(w)) discard;
          vec3 view=normalize(cameraPosition-w);
          vec2 p=w.xz-vec2(flow,.025)*clock;
          vec3 n=texture2D(grainMap,p*.073+vec2(.013,-.011)*clock).rgb-.5;
          vec3 r=texture2D(grainMap,p*vec2(.112,.34)+.018*clock+n.r*.13).rgb-.5;
          float ripple=sin(8.*p.x+13.*p.y+r.r*4.+clock*1.57)*.042+r.g;
          vec3 norm=normalize(vec3(.36*n.g+.32*r.b,1.,.49*ripple+.25*n.r));
          vec3 reflected=reflect(-view,norm);
          float gloss=max(0.,dot(reflected,source));
          float fresnel=pow(clamp(1.-dot(view,norm),0.,1.),3.);
          float foam=0.;
          float opacity=.99;
          vec3 col;
          #ifdef LAKE
            float blue=smoothstep(.59,2.22,d+n.r*.4);
            col=mix(vec3(.035,.66,.685),vec3(.004,.117,.32),blue);
            col=mix(vec3(.32,.884,.828),col,smoothstep(0.,.96,d));
            col+=.09*ripple+.06*n.r;
            col=mix(col,vec3(.31,.58,.66),.42*fresnel);
            opacity=mix(.31,.97,smoothstep(.0,.75,d));
          #endif
          #ifdef CREEK
            vec3 shadow=(sunSpace*vec4(w,1.)).xyz;
            float lit=texture(sunDepth,shadow-vec3(0.,0.,.0002));
            float deep=smoothstep(.18,.85,d);
            col=mix(vec3(.105,.41,.32),vec3(.012,.122,.117),deep);
            vec2 mirrored=.17*w.xz+vec2(ripple*1.1,r.g*.52)+n.rg*.95;
            float trees=smoothstep(.34,.75,texture2D(grainMap,mirrored).r+.43*r.b);
            vec3 canopy=mix(vec3(.028,.105,.071),vec3(.45,.71,.72),trees);
            col=mix(col,canopy,.29+.45*fresnel);
            col*=(.66+.69*lit);
            foam+=.54*smoothstep(.23,.37,n.r+r.b*.43);
            opacity=mix(.38,.9,deep)+fresnel*.19;
            gloss*=.7+.3*lit;
          #endif
          #ifdef SEA
            float t=smoothstep(0.,38.,edge);
            col=mix(vec3(.025,.505,.51),vec3(.007,.171,.304),t);
            float crest=sin(phase+n.r*1.13+.31*r.g+.12*edge*sin(.078*w.z+.26*clock));
            float breaker=smoothstep(.66,1.14,crest+r.g+.27*n.b+.24*r.b);
            col+=.082*crest+.06*n.r+.12*ripple;
            float lip=1.-smoothstep(.0,.068,d+w.y+.064*r.b);
            foam=max(lip,breaker*smoothstep(.5,4.,edge)*(1.-smoothstep(26.,66.,edge)));
            foam+=smoothstep(.15,.41,r.r+.44*n.g)*(1.-smoothstep(4.,19.,edge));
            opacity=mix(.48,1.,smoothstep(-.11,.28,d));
            col=mix(col,vec3(.53,.74,.79),fresnel*.35);
          #endif
          foam+=wakeFoam(wash,w.xz,d,clock,clamp(2.*r.g+3.*n.b,-1.,1.));
          col+=vec3(1.,.8,.5)*(.32*pow(gloss,22.)+2.1*pow(gloss,340.));
          col=mix(col,vec3(.98,.99,.91),clamp(foam,0.,1.));
          float fog=distance(cameraPosition,w)*density;
          #ifndef MIST
          // Under the trees, distant water sits behind the same sunlit mist as the forest.
          vec3 haze=mix(viewFog,forestHaze(max(0.,dot(-view,source))),forest);
          col=mix(col,haze,1.-exp(-fog*fog*mix(.49,1.,forest)));
          #endif
          gl_FragColor=vec4(col,clamp(opacity+.55*foam,0.,1.));
          #include <colorspace_fragment>
        }`,
    });
    const mesh = new T.Mesh(g, mat);
    mesh.name = 'Fraser ' + kind;
    mesh.renderOrder = 2;
    if (kind === 'CREEK')
      mesh.onBeforeRender = () => {
        uniforms.sunDepth.value = sun.shadow.map.depthTexture;
      };
    mesh.visible = kind === 'LAKE';
    scene.add(mesh);
    sheets.push({ mesh, s, l });
  }
  sheet('LAKE', 68, 20, 142, 150, 0, 112, 260);
  for (const c of creeks)
    sheet('CREEK', line(c.s), c.s, 94, 54, c.level, 122, 96, c === creeks[0] ? -0.67 : 1.1);
  sheet('SEA', coast(end) + 143, end - 6, 308, 440, 0, 112, 720);
  return (t, c) => {
    uniforms.clock.value = t;
    uniforms.density.value = scene.fog.density;
    updateWheels(uniforms, c);
    for (const { mesh, s, l } of sheets) mesh.visible = Math.abs(c.s - s) < l * 0.5 + 134;
  };
}
