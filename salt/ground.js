// Salt, floodplain and red dunes. The desert uses the ground pictures made for the Flinders.
import * as T from 'three';
import { bump, palette, useSoil } from '../flinders/ground.js';
import { crustPicture, SPAN } from './crust.js';

/** Where wheels have broken through, and how far: x, z and depth (0 to 1). The oldest is reused. */
const HOLES = 16;
const holes = { value: Array.from({ length: HOLES }, () => new T.Vector3(0, 0, 0)) };
const using = [-1, -1, -1, -1];
let next = 0;
export function dig(c) {
  c.vehicle?.wheels?.forEach((w, i) => {
    const at = c.tyres?.[i];
    if (!at || i > 3) return;
    if (!(w.bog > 0.05)) {
      using[i] = -1;
      return;
    }
    let hole = holes.value[using[i]];
    if (!hole || Math.hypot(hole.x - at.x, hole.y + at.s) > 0.45) {
      using[i] = next;
      next = (next + 1) % HOLES;
      hole = holes.value[using[i]].set(at.x, -at.s, 0);
    }
    hole.z = Math.max(hole.z, w.bog);
  });
}

export function soilMaterial() {
  const mat = new T.MeshLambertMaterial({
    stencilWrite: true,
    stencilRef: 0,
    stencilZPass: T.ReplaceStencilOp,
  });
  mat.customProgramCacheKey = () => 'salt-soil';
  mat.onBeforeCompile = (shader) => {
    useSoil(shader);
    shader.uniforms.holes = holes;
    shader.uniforms.crust = { value: crustPicture() };
    shader.vertexShader =
      `attribute vec4 blend, marks; attribute vec2 light; attribute float under;
       varying vec4 made, worn; varying vec2 open2; varying vec3 at, facing; varying float deep;\n` +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n made=blend; worn=marks; open2=light; at=position; facing=normal; deep=under;',
      );
    shader.fragmentShader =
      `varying vec4 made, worn; varying vec2 open2; varying vec3 at, facing; varying float deep;
       uniform sampler2D crust; uniform vec3 holes[${HOLES}]; vec3 relief3; float gloss;\n` +
      palette() +
      shader.fragmentShader
        .replace(
          '#include <map_fragment>',
          `
      float away=distance(cameraPosition,at);
      float far=smoothstep(12.,75.,away);
      vec2 uv=at.xz, dx=dFdx(uv), dy=dFdy(uv);
      vec3 wide=texture2D(grit,uv*.0061).rgb;
      vec3 mid=texture2D(grit,uv*.041+wide.rg*.1).rgb;
      vec3 near=texture2D(grit,uv*.33).rgb;
      float ragged=(mid.g-.5)*.9+(near.g-.5)*.8;
      float salt=made.x, sand=made.y, pebble=made.z, clay=made.w;
      float road=worn.x, rut=worn.y, weak=worn.z, crown=worn.w;
      float white=smoothstep(.30,.62,salt+ragged*.34);
      vec4 c=vec4(0.,0.,0.,.5); vec3 bend=vec3(0.);
      gloss=0.;
      if(white<.995) {
        // Bare red-brown earth with a thin litter of dead grass.
        float litter=smoothstep(.44,.72,wide.g*.55+mid.r*.6+ragged*.25);
        litter*=1.-smoothstep(.18,.62,road+ragged*.4);
        litter=max(litter,.6*crown*smoothstep(.42,.6,mid.r));
        c=sheet(0.,uv*.34,dx*.34,dy*.34,far);
        c.rgb=mix(c.rgb,vec3(.47,.235,.13)*(.45+dot(c.rgb,vec3(.8,.9,.6))),.6);
        bend=vec3(slope.x,0.,slope.y)*.72;
        if(litter>.01) {
          vec4 g=sheet(1.,uv*.43,dx*.43,dy*.43,far);
          g.rgb=mix(g.rgb,vec3(.55,.42,.24)*(.35+dot(g.rgb,vec3(.7,.8,.5))),.5);
          float k=smoothstep(.25,.75,litter+(g.a-.45)*.7);
          c=mix(c,g,k*.85); bend=mix(bend,vec3(slope.x,0.,slope.y)*.66,k);
        }
        c.rgb*=mix(vec3(.86,.83,.82),vec3(1.14,1.12,1.06),wide.r);
        float pack=smoothstep(.2,.8,road+ragged*.5);
        c.rgb=mix(c.rgb,c.rgb*.5+vec3(.32,.19,.12)*(.7+.5*near.g),pack*.8);
        c.rgb*=1.-.2*rut*smoothstep(.2,.7,near.r);
        if(clay>.02) {
          // Pale claypans, cracked where they have dried.
          vec4 g=sheet(4.,uv*.56,dx*.56,dy*.56,far);
          g.rgb=mix(g.rgb,vec3(.56,.40,.285)*(.75+.5*mid.r),.5);
          float k=smoothstep(.3,.7,clay+ragged*.5+(g.a-.6)*.25);
          c=mix(c,g,k); bend=mix(bend,vec3(slope.x,0.,slope.y)*.85,k);
        }
        if(sand>.02) {
          vec4 g=sheet(3.,uv*.66,dx*.66,dy*.66,far);
          g.rgb=mix(g.rgb,vec3(.68,.285,.115)*(.62+.5*mid.r+.35*g.a),.62);
          g.rgb*=mix(vec3(.93,.9,.88),vec3(1.1,1.08,1.07),mid.r);
          // Sand the river has washed is paler.
          float washed=1.-smoothstep(-1.6,-.5,deep);
          g.rgb=mix(vec3(.60,.42,.28)*(.45+dot(g.rgb,vec3(.6,.7,.5))),g.rgb,.35+.65*washed);
          float k=smoothstep(.3,.66,sand+ragged*.42);
          c=mix(c,g,k); bend=mix(bend,vec3(slope.x,0.,slope.y)*.45,k);
        }
        if(pebble>.02) {
          // Gibber: small dark stones with a red polish.
          vec4 g=sheet(2.,uv*.52,dx*.52,dy*.52,far*.8);
          g.rgb*=mix(vec3(.80,.50,.40),vec3(1.02,.82,.70),smoothstep(.35,.65,near.b));
          float k=smoothstep(.34,.6,pebble+ragged*.36+(g.a-.42)*.6);
          c=mix(c,g,k); bend=mix(bend,vec3(slope.x,0.,slope.y)*1.1,k);
        }
        c.rgb*=mix(.72,1.08,smoothstep(.0,.55,c.a+.4*far));
      }
      if(white>.005) {
        // The first copy fades out with distance and the second, larger one hides the repeat.
        float fine=1.-smoothstep(26.,110.,away);
        vec2 bent=uv+(wide.gb-.5)*3.+(near.rg-.5)*.07;
        vec4 a=textureGrad(crust,bent/${SPAN.toFixed(1)},dx/${SPAN.toFixed(1)},dy/${SPAN.toFixed(1)});
        mat2 turn=mat2(.80,.60,-.60,.80);
        vec2 q=turn*uv*.41;
        vec4 b=textureGrad(crust,q/${SPAN.toFixed(1)}+.37,turn*dx*.0373,turn*dy*.0373);
        float ridges=max(a.b*fine,.55*b.b*(1.-.5*fine));
        // Pale where the salt is thick and dry. Grey, then brown, as the mud beneath soaks through.
        float wet=smoothstep(.30,.86,weak+(mid.r-.5)*.34+(near.g-.5)*.16);
        vec3 dry=mix(vec3(.74,.695,.655),vec3(.87,.845,.815),smoothstep(.3,.7,wide.r*.5+mid.b*.5));
        vec3 damp=mix(vec3(.46,.375,.325),vec3(.30,.225,.185),smoothstep(.55,1.,wet));
        vec3 g=mix(dry,damp,wet);
        // Fresh salt grows along the ridges even where the plates have gone dark.
        g=mix(g,vec3(.93,.91,.885),ridges*mix(.42,.5,wet));
        g*=.94+.12*a.a*fine;
        g=mix(g,g*vec3(1.03,.95,.92),smoothstep(.5,.72,wide.b)*.7);
        // Wet mud lies in the lowest places.
        vec2 lean=(a.rg*2.-1.)*fine*1.05+transpose(turn)*(b.rg*2.-1.)*.4*(1.-.75*fine);
        c.rgb=mix(c.rgb,g,white); c.a=mix(c.a,.6,white);
        bend=mix(bend,vec3(lean.x,0.,lean.y)*mix(1.,.6,wet),white);
        gloss=white*wet;
        if(away<60.) {
          // Mud turned up round each wheel, with broken crust at its edge.
          float open=0., lip=0.;
          for(int k=0;k<${HOLES};k++) {
            if(holes[k].z<.05) continue;
            float d=length(uv-holes[k].xy)+(near.g-.5)*.34+(mid.b-.5)*.2;
            float wide=.20+.36*holes[k].z;
            open=max(open,1.-smoothstep(wide*.8,wide,d));
            lip=max(lip,(1.-smoothstep(wide,wide+.24,d))*smoothstep(.05,.3,holes[k].z));
          }
          lip*=1.-open;
          c.rgb=mix(c.rgb,vec3(.80,.755,.71)*(.55+.9*near.b),lip*.75*white);
          c.rgb=mix(c.rgb,vec3(.105,.068,.05)*(.6+.8*near.r),open*white);
          bend=mix(bend,vec3(near.r-.5,0.,near.b-.5)*2.2,max(open,lip)*white);
          gloss=max(gloss,open*white);
        }
      }
      // Dark where the water has just been.
      float damp=smoothstep(-.16,-.01,deep+.08*(near.g-.5));
      c.rgb*=mix(1.,mix(.52,.82,white),damp);
      gloss=max(gloss,damp*.8);
      if(deep>0.) c.rgb*=exp(-deep*vec3(.5,.62,.85));
      diffuseColor.rgb=c.rgb*underTruck(at);
      relief3=bend*(1.-.7*smoothstep(30.,150.,away));
      `,
        )
        .replace('#include <normal_fragment_maps>', bump('1.'))
        .replace(
          '#include <aomap_fragment>',
          `reflectedLight.indirectDiffuse*=open2.x;
           reflectedLight.directDiffuse*=open2.y;
           reflectedLight.indirectDiffuse+=diffuseColor.rgb*vec3(.16,.07,.03)*(1.-open2.x);`,
        )
        .replace(
          '#include <opaque_fragment>',
          `// Damp salt picks up the bright sky at a low angle.
          float satin=pow(1.-max(0.,dot(normal,normalize(vViewPosition))),5.);
          outgoingLight=mix(outgoingLight,vec3(.80,.66,.58),gloss*satin*.55);
          #include <opaque_fragment>`,
        );
  };
  return mat;
}
