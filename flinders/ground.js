// How the ground and the rocks are painted.
import * as T from 'three';
import { grain } from '../tasmania/grain.js';
import { soil, relief } from './pictures.js';

/** Where the truck stands, for the dark patch beneath it: x, s, sine and cosine of its heading. */
export const axle = { value: new T.Vector4(0, 10, 0, 1) };
// Tilted beds of purple shale, red sandstone and pale quartzite, as in the pound walls.
const ranges = `  vec3 strata(vec3 p, float rough) {
    float bed=p.y*.42+p.x*.071+p.z*.046+.5*rough;
    float broad=texture2D(grit,vec2(bed*.031,.37)).r;
    float thin=texture2D(grit,vec2(bed*.13,.71)).g;
    vec3 c=mix(vec3(.62,.43,.38),vec3(1.05,.74,.56),smoothstep(.32,.68,broad));
    c=mix(c,vec3(1.28,1.07,.88),smoothstep(.58,.74,thin)*.62);
    return mix(c,vec3(.50,.40,.43),smoothstep(.58,.73,1.-broad)*.6);
  }`;
/** Shared by everything painted with the ground pictures. `strata(p, rough)` tints the beds of rock. */
export const palette = (strata = ranges) => `
  precision highp sampler2DArray;
  uniform sampler2DArray soilMap, reliefMap;
  uniform sampler2D grit;
  uniform vec4 axle;
  vec3 slope;
  // One picture from the stack. Fades to a second, larger copy with distance to hide the repeat.
  vec4 sheet(float layer, vec2 uv, vec2 dx, vec2 dy, float far) {
    vec3 a=textureGrad(soilMap,vec3(uv,layer),dx,dy).rgb;
    vec3 n=textureGrad(reliefMap,vec3(uv,layer),dx,dy).rgb;
    if(far>0.) {
      mat2 turn=mat2(.21,.12,-.12,.21);
      a=mix(a,textureGrad(soilMap,vec3(turn*uv,layer),turn*dx,turn*dy).rgb,far*.62);
    }
    slope=vec3(n.xy*2.-1.,n.z)*(1.-.5*far);
    return vec4(a,n.z);
  }
${strata}
  vec4 stone(vec3 p, vec3 n, float scale) {
    vec3 w=pow(abs(n),vec3(5.));
    w/=w.x+w.y+w.z;
    vec3 q=p*scale, dx=dFdx(q), dy=dFdy(q);
    vec4 c=vec4(0.); vec3 bend=vec3(0.);
    if(w.y>.03) { c+=w.y*sheet(5.,q.xz,dx.xz,dy.xz,0.); bend+=w.y*vec3(slope.x,0.,slope.y); }
    if(w.x>.03) { c+=w.x*sheet(5.,q.zy,dx.zy,dy.zy,0.); bend+=w.x*vec3(0.,slope.y,slope.x); }
    if(w.z>.03) { c+=w.z*sheet(5.,q.xy,dx.xy,dy.xy,0.); bend+=w.z*vec3(slope.x,slope.y,0.); }
    slope=bend;
    return c;
  }
  float underTruck(vec3 p) {
    vec2 d=p.xz*vec2(1.,-1.)-axle.xy;
    float gap=length(max(vec2(0.),abs(vec2(dot(d,axle.wz*vec2(1.,-1.)),dot(d,axle.zw)))-vec2(.54,1.1)));
    return mix(.24,1.,smoothstep(.04,1.05,gap));
  }
`;
export function useSoil(shader) {
  shader.uniforms.soilMap = soil;
  shader.uniforms.reliefMap = relief;
  shader.uniforms.grit = { value: grain() };
  shader.uniforms.axle = axle;
}
/** Turn the lighting by the relief in the pictures. */
export const bump = (amount) => `
  #include <normal_fragment_maps>
  normal=normalize(normal-(viewMatrix*vec4(relief3*${amount},0.)).xyz);
`;

export function soilMaterial() {
  const mat = new T.MeshLambertMaterial({
    stencilWrite: true,
    stencilRef: 0,
    stencilZPass: T.ReplaceStencilOp,
  });
  mat.customProgramCacheKey = () => 'flinders-soil';
  mat.onBeforeCompile = (shader) => {
    useSoil(shader);
    shader.vertexShader =
      `attribute vec4 blend, marks; attribute vec2 light;
       varying vec4 made, worn; varying vec2 open2; varying vec3 at, facing;\n` +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n made=blend; worn=marks; open2=light; at=position; facing=normal;',
      );
    shader.fragmentShader =
      `varying vec4 made, worn; varying vec2 open2; varying vec3 at, facing; vec3 relief3;\n` +
      palette() +
      shader.fragmentShader
        .replace(
          '#include <map_fragment>',
          `
      vec3 n0=normalize(facing);
      float away=distance(cameraPosition,at);
      float far=smoothstep(12.,75.,away);
      vec2 uv=at.xz, dx=dFdx(uv), dy=dFdy(uv);
      vec3 wide=texture2D(grit,uv*.0061).rgb;
      vec3 mid=texture2D(grit,uv*.041+wide.rg*.1).rgb;
      vec3 near=texture2D(grit,uv*.33).rgb;
      float ragged=(mid.g-.5)*.9+(near.g-.5)*.8;
      float rock=made.x, sand=made.y, pebble=made.z, clay=made.w;
      float road=worn.x, rut=worn.y, mud=worn.z, crown=worn.w;
      // Bare earth on the tracks, dry grass between them.
      float litter=smoothstep(.32,.66,wide.g*.55+mid.r*.6+ragged*.25);
      litter*=1.-smoothstep(.18,.62,road+ragged*.4);
      litter=max(litter,.8*crown*smoothstep(.42,.6,mid.r));
      vec4 c=sheet(0.,uv*.34,dx*.34,dy*.34,far);
      c.rgb=mix(c.rgb,vec3(.42,.27,.19)*dot(c.rgb,vec3(1.1,1.2,.9)),.42);
      vec3 bend=vec3(slope.x,0.,slope.y)*.72;
      if(litter>.01) {
        vec4 g=sheet(1.,uv*.43,dx*.43,dy*.43,far);
        float k=smoothstep(.25,.75,litter+(g.a-.45)*.7);
        c=mix(c,g,k); bend=mix(bend,vec3(slope.x,0.,slope.y)*.66,k);
      }
      c.rgb*=mix(vec3(.84,.80,.80),vec3(1.16,1.13,1.08),wide.r);
      // Packed, paler wheel tracks.
      float pack=smoothstep(.2,.8,road+ragged*.5);
      c.rgb=mix(c.rgb,c.rgb*.62+vec3(.27,.165,.105)*(.7+.5*near.g),pack*.78);
      c.rgb*=1.-.2*rut*smoothstep(.2,.7,near.r);
      bend*=1.-.45*rut;
      if(clay>.02) {
        vec4 g=sheet(4.,uv*.56,dx*.56,dy*.56,far);
        g.rgb=mix(g.rgb,vec3(.50,.33,.22)*(.75+.5*mid.r),.38);
        g.rgb*=mix(vec3(1.),vec3(1.05,.86,.74),smoothstep(.4,.62,wide.b+.2*mid.r));
        float k=smoothstep(.3,.7,clay+ragged*.5+(g.a-.6)*.25);
        c=mix(c,g,k); bend=mix(bend,vec3(slope.x,0.,slope.y)*.85,k);
      }
      if(sand>.02) {
        vec4 g=sheet(3.,uv*.66,dx*.66,dy*.66,far);
        g.rgb=mix(g.rgb,vec3(.66,.31,.145)*(.62+.5*mid.r+.35*g.a),.55);
        g.rgb*=mix(vec3(.93,.9,.88),vec3(1.1,1.08,1.07),mid.r);
        // River sand between the stones is pale. The dunes are red.
        g.rgb=mix(g.rgb,vec3(.60,.47,.35)*(.45+dot(g.rgb,vec3(.6,.7,.5))),min(1.,pebble*5.)*.9);
        float k=smoothstep(.3,.66,sand+ragged*.42);
        c=mix(c,g,k); bend=mix(bend,vec3(slope.x,0.,slope.y)*.4,k);
      }
      if(pebble>.02) {
        vec4 g=sheet(2.,uv*.36,dx*.36,dy*.36,far*.8);
        g.rgb*=mix(vec3(.86),vec3(1.12,1.09,1.05),mid.r);
        float k=smoothstep(.34,.6,pebble+ragged*.36+(g.a-.42)*.6);
        c=mix(c,g,k); bend=mix(bend,vec3(slope.x,0.,slope.y)*1.1,k);
      }
      // Steep ground shows the rock beneath it.
      float steep=smoothstep(.86,.70,n0.y+.09*ragged)*(1.-.92*clay)*(1.-sand);
      rock=max(rock,steep*smoothstep(.02,.3,rock+.25*steep));
      if(rock>.02) {
        float scale=mix(.21,.062,smoothstep(70.,190.,away));
        vec4 g=stone(at+vec3(0.,.35*mid.g,0.),n0,scale);
        vec3 big=slope;
        vec4 fine=away<34. ? stone(at,n0,.83) : vec4(.42,.40,.38,.5);
        g.rgb*=mix(vec3(1.),fine.rgb/vec3(.42,.40,.38),.42*(1.-smoothstep(16.,34.,away)));
        g.rgb=mix(g.rgb,vec3(dot(g.rgb,vec3(.33))),.35);
        g.rgb*=strata(at,mid.r+.4*wide.g)*1.12;
        g.rgb*=mix(.62,1.16,smoothstep(.1,.72,g.a));
        // Joints run down the faces. They carry the detail on the distant walls.
        float seen=smoothstep(40.,120.,away)*(1.-smoothstep(.75,.95,n0.y));
        float joints=texture2D(grit,vec2((at.x+at.z)*.021+mid.r*.05,at.y*.006)).g;
        float ledges=texture2D(grit,vec2((at.x-at.z)*.004,at.y*.055+.004*at.x)).g;
        g.rgb*=1.-seen*(.42*smoothstep(.56,.32,joints)+.26*smoothstep(.56,.3,ledges));
        // Up close, split beds and open cracks.
        float upright=1.-smoothstep(.62,.9,n0.y);
        float bedding=texture2D(grit,vec2((at.x-at.z)*.035,at.y*.31+.02*at.x+.05*mid.r)).g;
        float crack=texture2D(grit,vec2((at.x+at.z)*.17+.2*mid.g,at.y*.045)).g;
        float close=upright*(1.-smoothstep(45.,110.,away));
        g.rgb*=1.-close*(.5*smoothstep(.46,.33,bedding)+.36*smoothstep(.42,.31,crack));
        g.rgb*=1.+.14*close*smoothstep(.52,.68,bedding);
        // Dark weathering and orange lichen where water runs and dries.
        float stain=smoothstep(.52,.72,mid.g*.5+wide.r*.6);
        g.rgb*=mix(vec3(1.),vec3(.62,.55,.55),stain*.55);
        g.rgb=mix(g.rgb,vec3(.55,.24,.07),smoothstep(.68,.8,near.g*.5+mid.b*.62)*.3);
        // Tyres have polished and blackened the driving lines.
        float k=smoothstep(.36,.62,rock+ragged*.42+(g.a-.5)*.35);
        c=mix(c,g,k); bend=mix(bend,(big+.5*slope*(1.-smoothstep(16.,34.,away)))*.95,k);
      }
      if(mud>.02) {
        float k=smoothstep(.12,.55,mud+ragged*.3);
        vec3 wet=c.rgb*vec3(.29,.25,.23)+vec3(.006);
        c.rgb=mix(c.rgb,wet,k);
        bend*=1.-.5*k;
      }
      // Leave the deepest hollows dark.
      c.rgb*=mix(.72,1.08,smoothstep(.0,.55,c.a+.4*far));
      diffuseColor.rgb=c.rgb*underTruck(at);
      relief3=bend*mix(1.-.75*smoothstep(30.,150.,away),1.25,rock*smoothstep(60.,130.,away));
      `,
        )
        .replace('#include <normal_fragment_maps>', bump('1.'))
        .replace(
          '#include <aomap_fragment>',
          `reflectedLight.indirectDiffuse*=open2.x;
           reflectedLight.directDiffuse*=open2.y;
           // Sunlit rock throws warm light back into the gullies.
           reflectedLight.indirectDiffuse+=diffuseColor.rgb*vec3(.16,.07,.03)*(1.-open2.x);`,
        )
        .replace(
          '#include <opaque_fragment>',
          `// Wet black soil picks up the sky at a low angle.
          float shine=smoothstep(.35,.9,mud)*pow(1.-max(0.,dot(normal,normalize(vViewPosition))),3.);
          outgoingLight+=vec3(.42,.5,.6)*shine*(.35+.65*near.r)*.55;
          #include <opaque_fragment>`,
        );
  };
  return mat;
}

/** Loose rocks use the same stone as the ground. Give each its own tint with the instance colour. */
export function rockMaterial({ strata, ...options } = {}) {
  const mat = new T.MeshLambertMaterial(options);
  mat.customProgramCacheKey = () => 'flinders-rock';
  mat.onBeforeCompile = (shader) => {
    useSoil(shader);
    shader.vertexShader =
      'varying vec3 at, facing;\n' +
      shader.vertexShader.replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        vec4 placed=vec4(transformed,1.); vec3 out3=normal;
        #ifdef USE_INSTANCING
          placed=instanceMatrix*placed;
          mat3 tilt=mat3(instanceMatrix);
          out3=tilt*(normal/vec3(dot(tilt[0],tilt[0]),dot(tilt[1],tilt[1]),dot(tilt[2],tilt[2])));
        #endif
        at=(modelMatrix*placed).xyz; facing=mat3(modelMatrix)*out3;`,
      );
    shader.fragmentShader =
      'varying vec3 at, facing; vec3 relief3;\n' +
      palette(strata) +
      shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
        #include <color_fragment>
        vec3 n0=normalize(facing);
        float away=distance(cameraPosition,at);
        vec3 mid=texture2D(grit,at.xz*.06+at.y*.05).rgb;
        vec4 g=stone(at,n0,.31);
        vec3 big=slope;
        if(away<30.) {
          vec4 fine=stone(at.zyx+3.7,n0.zyx,1.05);
          g.rgb*=mix(vec3(1.),fine.rgb/vec3(.42,.40,.38),.5*(1.-smoothstep(12.,30.,away)));
          big+=.45*slope.zyx*(1.-smoothstep(12.,30.,away));
        }
        g.rgb=mix(g.rgb,vec3(dot(g.rgb,vec3(.33))),.62);
        float dust=smoothstep(.35,.95,n0.y)*smoothstep(.4,.62,mid.g);
        g.rgb*=mix(vec3(1.),vec3(1.22,1.05,.88),dust);
        g.rgb*=mix(.74,1.1,smoothstep(.15,.7,g.a));
        diffuseColor.rgb*=g.rgb*1.85*underTruck(at);
        relief3=big;
        `,
        )
        .replace('#include <normal_fragment_maps>', bump('1.05'))
        .replace(
          '#include <aomap_fragment>',
          'reflectedLight.indirectDiffuse*=.62+.38*smoothstep(-.7,.5,n0.y);',
        );
  };
  return mat;
}
