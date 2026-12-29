// How the hill is painted: one orange clay all over. It is packed smooth on the ridges, freshly cut on the sides
// of the washouts, and lies loose and crumbled along their floors and between the ridges. Grip can be read from that.
import * as T from 'three';
import { bump, palette, useSoil } from '../flinders/ground.js';

/** Beds of golden sandstone, stained orange and grey. */
export const strata = `  vec3 strata(vec3 p, float rough) {
    float bed=p.y*.36+p.x*.05-p.z*.09+.5*rough;
    float broad=texture2D(grit,vec2(bed*.031,.37)).r;
    float thin=texture2D(grit,vec2(bed*.13,.71)).g;
    vec3 c=mix(vec3(.98,.80,.56),vec3(1.24,1.10,.86),smoothstep(.32,.68,broad));
    c=mix(c,vec3(1.36,1.24,1.02),smoothstep(.58,.74,thin)*.6);
    return mix(c,vec3(1.05,.68,.40),smoothstep(.56,.72,1.-broad)*.5);
  }`;

export function soilMaterial() {
  const mat = new T.MeshLambertMaterial({
    stencilWrite: true,
    stencilRef: 0,
    stencilZPass: T.ReplaceStencilOp,
  });
  mat.customProgramCacheKey = () => 'buckleys-soil';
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
      palette(strata) +
      shader.fragmentShader
        .replace(
          '#include <map_fragment>',
          `
      vec3 n0=normalize(facing);
      float away=distance(cameraPosition,at);
      float far=smoothstep(12.,75.,away);
      // On steep ground, measure along the slope so the pictures are not stretched.
      vec2 uv=vec2(at.x,at.z-at.y*.62), dx=dFdx(uv), dy=dFdy(uv);
      vec3 wide=texture2D(grit,at.xz*.0061).rgb;
      vec3 mid=texture2D(grit,uv*.041+wide.rg*.1).rgb;
      vec3 near=texture2D(grit,uv*.33).rgb;
      float ragged=(mid.g-.5)*.9+(near.g-.5)*.8;
      float rock=made.x, cut=made.y, loose=made.z;
      float bare=worn.x, rut=worn.y, turf=worn.w;
      // Every part of the soil is tinted towards one clay, a little redder here and paler there.
      float worn1=smoothstep(.32,.68,wide.r*.55+mid.b*.45);
      vec3 clay=mix(vec3(1.10,.66,.36),vec3(1.16,.83,.55),worn1);
      clay=mix(clay,vec3(1.04,.55,.27),.6*smoothstep(.5,.68,wide.g*.5+mid.r*.5));
      // Dug-over dirt, packed hard and smooth where it is bare.
      vec4 c=sheet(0.,uv*.34,dx*.34,dy*.34,far);
      c.rgb=clay*(.05+1.38*dot(c.rgb,vec3(.4,.4,.2)));
      vec3 bend=vec3(slope.x,0.,slope.y)*.72;
      float hard=smoothstep(.25,.75,bare+ragged*.5)*(1.-.8*loose);
      if(hard>.01) {
        vec4 g=sheet(0.,uv.yx*.21,dx.yx*.21,dy.yx*.21,far);
        g.rgb=clay*(.27+.72*dot(g.rgb,vec3(.4,.4,.2)))*mix(.88,1.10,near.b);
        float k=hard*smoothstep(.12,.62,.5+(mid.g-.5)*1.9+(near.g-.5)*.9);
        c=mix(c,g,k); bend=mix(bend,vec3(slope.y,0.,slope.x)*.38,k);
      }
      // Rain runs straight down the face and leaves fine lines in it.
      float run=texture2D(grit,vec2(at.x*.62+.30*mid.g,at.z*.04)).g;
      float fineRun=texture2D(grit,vec2(at.x*2.1+.5*near.g,at.z*.11)).r;
      c.rgb*=1.-bare*(.26*smoothstep(.54,.36,run)+.12*smoothstep(.5,.36,fineRun)*(1.-far));
      if(loose>.02) {
        // Crumbled clay and small stones, dry and a little paler.
        vec4 g=sheet(2.,uv*1.25,dx*1.25,dy*1.25,far*.8);
        g.rgb=clay*vec3(.97,.94,.92)*(.25+.82*dot(g.rgb,vec3(.4,.4,.2)))*mix(.70,1.24,mid.r*.35+near.b*.65);
        float k=smoothstep(.2,.85,loose+ragged*1.1+(g.a-.42)*.6);
        c=mix(c,g,k); bend=mix(bend,vec3(slope.x,0.,slope.y)*1.25,k);
      }
      // The cut sides are damper and redder inside, with clods breaking out of them.
      float fresh=smoothstep(.15,.8,cut+ragged*.5);
      c.rgb*=mix(vec3(1.),vec3(.84,.62,.50)*mix(.74,1.14,near.g),fresh*.85);
      bend*=1.+.5*fresh;
      // Dry grass, green at the roots after winter.
      float litter=smoothstep(.2,.7,turf+ragged*.55);
      if(litter>.01) {
        vec4 g=sheet(1.,uv*.43,dx*.43,dy*.43,far);
        float v=dot(g.rgb,vec3(.4,.4,.2));
        vec3 straw=mix(vec3(1.02,.86,.50),vec3(.70,.72,.36),smoothstep(.35,.7,mid.r*.6+wide.g*.5));
        g.rgb=mix(g.rgb,straw*v*1.5,.68);
        float k=smoothstep(.25,.75,litter+(g.a-.45)*.7);
        c=mix(c,g,k); bend=mix(bend,vec3(slope.x,0.,slope.y)*.66,k);
      }
      // Tyres have turned up darker dirt in the ruts.
      c.rgb*=1.-vec3(.22,.32,.40)*rut*smoothstep(.1,.65,near.r+.25)*(1.-litter);
      // Steep ground shows the rock beneath it, except where trucks drive: there, only real rock looks like rock.
      float steep=smoothstep(.80,.60,n0.y+.09*ragged)*(1.-.97*smoothstep(.2,.6,bare))*(1.-.85*smoothstep(.4,.8,turf+.35*ragged));
      rock=max(rock,steep);
      if(rock>.02) {
        float scale=mix(.21,.062,smoothstep(70.,190.,away));
        vec4 g=stone(at+vec3(0.,.35*mid.g,0.),n0,scale);
        vec3 big=slope;
        vec4 fine=away<34. ? stone(at,n0,.83) : vec4(.42,.40,.38,.5);
        g.rgb*=mix(vec3(1.),fine.rgb/vec3(.42,.40,.38),.42*(1.-smoothstep(16.,34.,away)));
        g.rgb=mix(g.rgb,vec3(dot(g.rgb,vec3(.33))),.6);
        g.rgb*=strata(at,mid.r+.4*wide.g)*1.22;
        g.rgb*=mix(.62,1.16,smoothstep(.1,.72,g.a));
        // Split beds and open cracks on the upright faces.
        float upright=1.-smoothstep(.55,.85,n0.y);
        float bedding=texture2D(grit,vec2((at.x-at.z)*.035,at.y*.31+.02*at.x+.05*mid.r)).g;
        float crack=texture2D(grit,vec2((at.x+at.z)*.17+.2*mid.g,at.y*.045)).g;
        float close=upright*(1.-smoothstep(60.,150.,away));
        g.rgb*=1.-close*(.5*smoothstep(.46,.33,bedding)+.36*smoothstep(.42,.31,crack));
        // Grey lichen on the tops that wheels don't reach.
        float stain=smoothstep(.50,.70,mid.g*.5+wide.r*.6);
        g.rgb*=mix(vec3(1.),vec3(.72,.70,.68),stain*.5);
        g.rgb=mix(g.rgb,vec3(.55,.29,.10),smoothstep(.70,.82,near.g*.5+mid.b*.62)*.25);
        float k=smoothstep(.36,.62,rock+ragged*.42+(g.a-.5)*.35);
        c=mix(c,g,k); bend=mix(bend,(big+.5*slope*(1.-smoothstep(16.,34.,away)))*.95,k);
      }
      // Leave the deepest hollows dark.
      c.rgb*=mix(.72,1.08,smoothstep(.0,.55,c.a+.4*far));
      // The ranges are covered in forest, too far off to draw as trees.
      float forest=smoothstep(170.,300.,length(at.xz-vec2(0.,-30.)))*smoothstep(.25,.6,turf+.3*ragged);
      c.rgb=mix(c.rgb,mix(vec3(.050,.072,.030),vec3(.13,.15,.065),smoothstep(.35,.65,near.g*.5+mid.r*.5)),forest*.9);
      diffuseColor.rgb=c.rgb*underTruck(at);
      relief3=bend*mix(1.-.75*smoothstep(30.,150.,away),1.25,rock*smoothstep(60.,130.,away));
      `,
        )
        .replace('#include <normal_fragment_maps>', bump('1.'))
        .replace(
          '#include <aomap_fragment>',
          `reflectedLight.indirectDiffuse*=open2.x;
           reflectedLight.directDiffuse*=open2.y;
           // Sunlit clay throws warm light back into the gullies.
           reflectedLight.indirectDiffuse+=diffuseColor.rgb*vec3(.14,.08,.03)*(1.-open2.x);`,
        );
  };
  return mat;
}
