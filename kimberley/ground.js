// Red earth, gold grass and orange sandstone, using the ground pictures made for the Flinders.
import * as T from 'three';
import { bump, palette, rockMaterial, useSoil } from '../flinders/ground.js';

/** Seconds, for the light moving over the river bed. */
export const tide = { value: 0 };

// Nearly level beds of orange and rust sandstone with paler bands, streaked dark where water runs down.
const strata = `
  vec3 strata(vec3 p, float rough) {
    float bed=p.y*.36+p.x*.008-p.z*.011+.55*rough;
    float broad=texture2D(grit,vec2(bed*.034,.41)).r;
    float thin=texture2D(grit,vec2(bed*.15,.77)).g;
    vec3 c=mix(vec3(1.02,.47,.27),vec3(1.42,.76,.44),smoothstep(.34,.66,broad));
    c=mix(c,vec3(1.62,1.08,.74),smoothstep(.60,.76,thin)*.5);
    return mix(c,vec3(.72,.33,.24),smoothstep(.56,.74,1.-broad)*.55);
  }`;
export const sandstone = (options = {}) => rockMaterial({ ...options, strata });

// Sunlight gathered into moving lines by the ripples overhead.
const caustic = `
  float netting(vec2 p, float t) {
    vec2 q=p; float c=1.;
    for(int n=0;n<3;n++){
      float a=t*(1.-.26*float(n));
      q=p+vec2(cos(a-q.x)+sin(a+q.y),sin(a-q.y)+cos(a+q.x));
      c+=1./length(vec2(p.x/(sin(q.x+a)*180.),p.y/(cos(q.y+a)*180.)));
    }
    return pow(abs(1.17-pow(c/3.,1.4)),8.);
  }
`;

export function soilMaterial() {
  const mat = new T.MeshLambertMaterial({
    stencilWrite: true,
    stencilRef: 0,
    stencilZPass: T.ReplaceStencilOp,
  });
  mat.customProgramCacheKey = () => 'kimberley-soil';
  mat.onBeforeCompile = (shader) => {
    useSoil(shader);
    shader.uniforms.tide = tide;
    shader.vertexShader =
      `attribute vec4 blend, marks; attribute vec2 light; attribute float under;
       varying vec4 made, worn; varying vec2 open2; varying vec3 at, facing; varying float deep;\n` +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n made=blend; worn=marks; open2=light; at=position; facing=normal; deep=under;',
      );
    shader.fragmentShader =
      `varying vec4 made, worn; varying vec2 open2; varying vec3 at, facing; varying float deep;
       uniform float tide; vec3 relief3;\n` +
      palette(strata) +
      caustic +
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
      float road=worn.x, rut=worn.y, lime=worn.z, crown=worn.w;
      // Red earth, mostly hidden by dry grass away from the wheel tracks.
      float litter=smoothstep(.22,.56,wide.g*.55+mid.r*.6+ragged*.25);
      litter*=1.-smoothstep(.18,.62,road+ragged*.4);
      litter=max(litter,.8*crown*smoothstep(.42,.6,mid.r));
      vec4 c=sheet(0.,uv*.34,dx*.34,dy*.34,far);
      c.rgb=mix(c.rgb,vec3(.50,.215,.105)*(.45+dot(c.rgb,vec3(.8,.9,.6))),.72);
      vec3 bend=vec3(slope.x,0.,slope.y)*.72;
      if(litter>.01) {
        vec4 g=sheet(1.,uv*.43,dx*.43,dy*.43,far);
        g.rgb=mix(g.rgb,vec3(.60,.44,.19)*(.35+dot(g.rgb,vec3(.7,.8,.5))),.6);
        g.rgb=mix(g.rgb,g.rgb*vec3(.78,1.02,.66),smoothstep(.45,.7,wide.b)*.6);
        float k=smoothstep(.25,.75,litter+(g.a-.45)*.7);
        c=mix(c,g,k); bend=mix(bend,vec3(slope.x,0.,slope.y)*.66,k);
      }
      c.rgb*=mix(vec3(.86,.83,.82),vec3(1.14,1.12,1.06),wide.r);
      float pack=smoothstep(.2,.8,road+ragged*.5);
      c.rgb=mix(c.rgb,c.rgb*.5+vec3(.34,.155,.08)*(.7+.5*near.g),pack*.8);
      c.rgb*=1.-.2*rut*smoothstep(.2,.7,near.r);
      if(clay>.02) {
        vec4 g=sheet(4.,uv*.56,dx*.56,dy*.56,far);
        g.rgb=mix(g.rgb,vec3(.46,.27,.17)*(.75+.5*mid.r),.45);
        float k=smoothstep(.3,.7,clay+ragged*.5+(g.a-.6)*.25);
        c=mix(c,g,k); bend=mix(bend,vec3(slope.x,0.,slope.y)*.85,k);
      }
      if(sand>.02) {
        vec4 g=sheet(3.,uv*.66,dx*.66,dy*.66,far);
        // River sand: pale gold, whiter under the water.
        g.rgb=vec3(.70,.55,.37)*(.34+.95*dot(g.rgb,vec3(.5,.6,.5)));
        g.rgb*=mix(vec3(.90,.87,.84),vec3(1.12,1.11,1.09),mid.r);
        float k=smoothstep(.3,.66,sand+ragged*.42);
        c=mix(c,g,k); bend=mix(bend,vec3(slope.x,0.,slope.y)*.5,k);
      }
      if(pebble>.02) {
        vec4 g=sheet(2.,uv*.36,dx*.36,dy*.36,far*.8);
        // Cobbles in rust, cream and slate.
        g.rgb*=mix(vec3(1.18,.80,.62),vec3(1.10,1.06,.98),smoothstep(.35,.65,near.b));
        float k=smoothstep(.34,.6,pebble+ragged*.36+(g.a-.42)*.6);
        c=mix(c,g,k); bend=mix(bend,vec3(slope.x,0.,slope.y)*1.1,k);
      }
      float steep=smoothstep(.86,.70,n0.y+.09*ragged)*(1.-.92*clay)*(1.-sand);
      rock=max(rock,steep*smoothstep(.02,.3,rock+.25*steep));
      if(rock>.02) {
        float scale=mix(.21,.062,smoothstep(70.,190.,away));
        vec4 g=stone(at+vec3(0.,.35*mid.g,0.),n0,scale);
        vec3 big=slope;
        vec4 fine=away<34. ? stone(at,n0,.83) : vec4(.42,.40,.38,.5);
        g.rgb*=mix(vec3(1.),fine.rgb/vec3(.42,.40,.38),.42*(1.-smoothstep(16.,34.,away)));
        g.rgb=mix(g.rgb,vec3(dot(g.rgb,vec3(.33))),.55);
        g.rgb*=strata(at,mid.r+.4*wide.g)*1.12;
        g.rgb*=mix(.62,1.16,smoothstep(.1,.72,g.a));
        float seen=smoothstep(40.,120.,away)*(1.-smoothstep(.75,.95,n0.y));
        float joints=texture2D(grit,vec2((at.x+at.z)*.021+mid.r*.05,at.y*.006)).g;
        float ledges=texture2D(grit,vec2((at.x-at.z)*.004,at.y*.055+.004*at.x)).g;
        g.rgb*=1.-seen*(.46*smoothstep(.56,.32,joints)+.28*smoothstep(.56,.3,ledges));
        float upright=1.-smoothstep(.62,.9,n0.y);
        float bedding=texture2D(grit,vec2((at.x-at.z)*.035,at.y*.31+.02*at.x+.05*mid.r)).g;
        float crack=texture2D(grit,vec2((at.x+at.z)*.17+.2*mid.g,at.y*.045)).g;
        float close=upright*(1.-smoothstep(45.,110.,away));
        g.rgb*=1.-close*(.5*smoothstep(.46,.33,bedding)+.36*smoothstep(.42,.31,crack));
        // Black streaks below the seeps.
        float streak=smoothstep(.55,.72,texture2D(grit,vec2((at.x+at.z)*.06,at.y*.004+.3)).r)*upright;
        g.rgb*=mix(vec3(1.),vec3(.42,.38,.40),streak*.6);
        float k=smoothstep(.36,.62,rock+ragged*.42+(g.a-.5)*.35);
        // Spinifex holds on where the rock lies back, as on the scree below the cliffs.
        float tufts=smoothstep(.70,.90,n0.y+.12*ragged)*smoothstep(60.,140.,away)*smoothstep(.36,.6,mid.g+.3*wide.b);
        g.rgb=mix(g.rgb,vec3(.36,.32,.14)*(.7+.6*near.g),tufts*.75);
        c=mix(c,g,k); bend=mix(bend,(big+.5*slope*(1.-smoothstep(16.,34.,away)))*.95,k);
      }
      if(lime>.02) {
        // Smooth cream stone left behind by the spring.
        vec4 g=sheet(4.,uv*.31,dx*.31,dy*.31,far);
        vec3 cream=mix(vec3(.80,.66,.47),vec3(.93,.86,.72),smoothstep(.3,.7,mid.r+.4*(near.g-.5)));
        cream*=.72+.4*dot(g.rgb,vec3(.7,.8,.6));
        cream=mix(cream,vec3(.70,.41,.21),smoothstep(.55,.75,mid.b+.3*(near.r-.5))*.5);
        float k=smoothstep(.3,.7,lime+ragged*.3);
        c.rgb=mix(c.rgb,cream,k); bend=mix(bend,vec3(slope.x,0.,slope.y)*.3,k);
      }
      c.rgb*=mix(.72,1.08,smoothstep(.0,.55,c.a+.4*far));
      // Dark where the water has just been, then tinted by however much water the light comes through.
      float damp=smoothstep(-.20,-.01,deep+.10*(near.g-.5));
      c.rgb*=mix(1.,mix(.52,.86,lime),damp*(1.-.55*smoothstep(0.,.25,deep)));
      float below=max(0.,deep);
      if(below>0.) {
        vec3 look=normalize(cameraPosition-at);
        float path=below*(1.+1./max(.62,look.y+.45));
        c.rgb*=exp(-path*vec3(.86,.20,.20));
        // Weed and silt gather on the floor of the deep pools.
        c.rgb=mix(c.rgb,vec3(.045,.10,.075),.7*smoothstep(1.05,2.1,below+.5*(mid.g-.5)));
      }
      diffuseColor.rgb=c.rgb*underTruck(at);
      relief3=bend*mix(1.-.75*smoothstep(30.,150.,away),1.25,rock*smoothstep(60.,130.,away));
      `,
        )
        .replace('#include <normal_fragment_maps>', bump('1.'))
        .replace(
          '#include <aomap_fragment>',
          `reflectedLight.indirectDiffuse*=open2.x;
           reflectedLight.directDiffuse*=open2.y;
           reflectedLight.indirectDiffuse+=diffuseColor.rgb*vec3(.20,.085,.035)*(1.-open2.x);
           if(deep>.02 && away<75.) {
             float lines=clamp(netting(at.xz*2.3+near.rg*.9,tide*.62+7.),0.,1.);
             lines*=smoothstep(.02,.16,deep)*(1.-smoothstep(.7,1.9,deep))*(1.-smoothstep(38.,75.,away));
             reflectedLight.directDiffuse*=1.-.16*smoothstep(.02,.2,deep)+1.45*lines;
           }`,
        );
  };
  return mat;
}
