// How the hill is painted. Each kind of ground has its own colour, so grip can be read from the seat:
// pale rock holds best, then brown dirt and orange clay. Grey-brown loose dirt spins, yellow sand drags, dark mud does both.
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
      float rock=made.x, sand=made.y, pebble=made.z, clay=made.w;
      float bare=worn.x, rut=worn.y, mud=worn.z, turf=worn.w;
      // Dirt: dusty brown, darker where it has been dug up.
      vec4 c=sheet(0.,uv*.34,dx*.34,dy*.34,far);
      vec3 bend=vec3(slope.x,0.,slope.y)*.72;
      float value=dot(c.rgb,vec3(.4,.4,.2));
      c.rgb=mix(c.rgb,vec3(.86,.68,.48)*value*1.5,.86);
      c.rgb*=mix(vec3(.82,.80,.78),vec3(1.16,1.13,1.08),smoothstep(.2,.8,wide.r*.5+mid.b*.5));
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
      // Wheels have packed the run-up into pale strips.
      float pack=smoothstep(.3,.9,bare+ragged*.4)*(1.-litter);
      c.rgb=mix(c.rgb,c.rgb*.6+vec3(.31,.235,.14)*(.7+.5*near.g),pack*.55);
      if(clay>.02) {
        vec4 g=sheet(4.,uv*.56,dx*.56,dy*.56,far);
        float v=dot(g.rgb,vec3(.4,.4,.2));
        g.rgb=mix(g.rgb,vec3(1.10,.70,.41)*v*1.42,.8);
        g.rgb*=mix(vec3(1.08,1.08,1.06),vec3(.92,.76,.64),smoothstep(.36,.62,wide.b*.4+.6*mid.r));
        // Water has run down it.
        float run=texture2D(grit,vec2(at.x*.55+.35*mid.g,at.z*.045)).g;
        g.rgb*=1.-.22*smoothstep(.52,.36,run)*(1.-far*.6);
        float k=smoothstep(.3,.7,clay+ragged*.75+(g.a-.6)*.3);
        c=mix(c,g,k); bend=mix(bend,vec3(slope.x,0.,slope.y)*.85,k);
      }
      c.rgb*=1.-.26*rut*smoothstep(.15,.7,near.r);
      if(sand>.02) {
        // Soft yellow sand, blown and washed down from the rock.
        vec4 g=sheet(3.,uv*.66,dx*.66,dy*.66,far);
        float v=dot(g.rgb,vec3(.4,.4,.2));
        g.rgb=mix(g.rgb,vec3(1.12,.86,.54)*(.17+v),.86);
        g.rgb*=mix(vec3(.94,.92,.90),vec3(1.10,1.08,1.05),mid.r);
        float k=smoothstep(.24,.76,sand+ragged*.95);
        c=mix(c,g,k); bend=mix(bend,vec3(slope.x,0.,slope.y)*.5,k);
      }
      if(pebble>.02) {
        vec4 g=sheet(2.,uv*.7,dx*.7,dy*.7,far*.8);
        float v=dot(g.rgb,vec3(.4,.4,.2));
        g.rgb=mix(g.rgb,vec3(.90,.68,.48)*v*1.12,.92);
        g.rgb*=mix(vec3(.84),vec3(1.14,1.11,1.08),mid.r);
        float k=smoothstep(.24,.76,pebble+ragged*.95+(g.a-.42)*.7);
        c=mix(c,g,k); bend=mix(bend,vec3(slope.x,0.,slope.y)*1.25,k);
      }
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
      if(mud>.02) {
        float k=smoothstep(.2,.6,mud+ragged*.3);
        c.rgb=mix(c.rgb,c.rgb*vec3(.30,.235,.18)*(.6+.8*near.g)+vec3(.004),k);
        bend*=1.-.45*k;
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
        )
        .replace(
          '#include <opaque_fragment>',
          `// The mud is wet enough to catch the sky.
          float shine=smoothstep(.4,.9,mud)*pow(1.-max(0.,dot(normal,normalize(vViewPosition))),3.);
          outgoingLight+=vec3(.50,.48,.46)*shine*smoothstep(.45,.75,near.r)*.3;
          #include <opaque_fragment>`,
        );
  };
  return mat;
}
