// Clay, stones, fallen leaves and grass on the forest tracks, close enough to pick a line by.
import { grain } from '../tasmania/grain.js';
import { pictureSize, stack } from '../flinders/pictures.js';

const ground = { value: null },
  relief = { value: null };
let loading;
// How far the pictures reach, in metres. They fade out over the last two thirds of it, so that
// no line shows on the ground where they start.
const FULL = 60,
  LESS = 30;
const reach = { value: FULL };
/** Phones and the TV. */
export const light = () => globalThis.tvConvoy || globalThis.matchMedia?.('(pointer: coarse)').matches;

/** Draw less of the ground while the machine can't keep up, or with the Low picture. */
export function floorDetail(low) {
  reach.value = low || light() ? LESS : FULL;
}

const functions = `
  precision highp sampler2DArray;
  uniform sampler2DArray floorMap, floorRelief;
  uniform sampler2D floorGrit;
  uniform float floorReach;
  varying vec3 floorAt, floorFacing;
  // The mean height of each picture, measured from the files in public/forest.
  #ifdef FLOOR_LITE
    const float TALL_CLAY=.58, TALL_LEAVES=.30, TALL_GRASS=.28;
  #else
    const float TALL_CLAY=.44, TALL_LEAVES=.43, TALL_GRASS=.49;
  #endif
  // The directions a picture lies along.
  vec3 floorU=vec3(1.,0.,0.), floorV=vec3(0.,0.,1.);
  vec3 floorTilt=vec3(0.), floorSlope=vec3(0.);
  #ifdef FLOOR_TV
    // Work out once how blurred a picture should be, for a plain and much quicker read.
    float floorBlur(vec2 dx, vec2 dy, float size) {
      return .5*log2(max(max(dot(dx,dx),dot(dy,dy)),1e-12))+log2(size)-.6;
    }
  #endif
  // How much of the pictures (0..1) has given way to their average colour, and how strong the bumps are.
  float floorGone=0., floorBumps=0.;
  // One picture from the stack. "average" is its mean colour and height, which is all that shows far off.
  vec4 floorSheet(float layer, vec2 uv, vec2 dx, vec2 dy, vec4 average) {
    floorSlope=vec3(0.);
    if(floorGone>.99) return average;
    #ifdef FLOOR_TV
      vec3 a=textureLod(floorMap,vec3(uv,layer),floorBlur(dx,dy,float(textureSize(floorMap,0).x))).rgb;
    #else
      vec3 a=textureGrad(floorMap,vec3(uv,layer),dx,dy).rgb;
    #endif
    #ifdef FLOOR_LITE
      // Phones and the TV leave out the bumps. The lighter parts of each picture stand highest.
      return mix(vec4(a,clamp(1.8*sqrt(dot(a,vec3(.4,.5,.1)))-.2,0.,1.)),average,floorGone);
    #else
      float tall=average.a;
      if(floorBumps>.01) {
        vec3 n=textureGrad(floorRelief,vec3(uv,layer),dx,dy).rgb;
        floorSlope=(floorU*(n.x*2.-1.)+floorV*(n.y*2.-1.))*floorBumps;
        tall=mix(tall,n.z,floorBumps);
      }
      return vec4(mix(a,average.rgb,floorGone),tall);
    #endif
  }
  // Keep the shade the track was painted with. Take part of the colour from the picture.
  vec3 floorTint(vec3 base, vec3 picture, vec3 average, float own) {
    float light=dot(base,vec3(.3,.6,.1))/dot(average,vec3(.3,.6,.1));
    return mix(base*picture/average,picture*light,own);
  }`;

// The painted colour says where the clay stops and the bank starts.
const greener =
  'smoothstep(-.14,.16,(base.g-.72*base.r)/(base.g+base.r+.002)*2.4+ragged*.42-.4*smoothstep(.2,.4,base.g))';

const paint = (keep, bank) => `
  {
    vec3 base=vColor.rgb;
    float away=distance(cameraPosition,floorAt), far=smoothstep(9.,46.,away);
    vec3 dX=dFdx(floorAt), dY=dFdy(floorAt);
    vec2 uv=floorAt.xz, dx=dX.xz, dy=dY.xz;
    vec3 wide=texture2D(floorGrit,uv*.013).rgb;
    floorGone=smoothstep(floorReach*.35,floorReach,away);
    #ifndef FLOOR_LITE
      // The Low picture leaves out the bumps.
      floorBumps=floorReach>40. ? 1.-smoothstep(8.,44.,away) : 0.;
    #endif
    vec3 mid=vec3(.5), near=vec3(.5);
    if(floorGone<.99) {
      #ifdef FLOOR_TV
        near=textureLod(floorGrit,uv*.37,floorBlur(dx*.37,dy*.37,256.)).rgb;
      #else
        near=textureGrad(floorGrit,uv*.37,dx*.37,dy*.37).rgb;
      #endif
      near=mix(near,vec3(.5),floorGone);
    }
    // Where the leaves, grass and stones lie must not change with distance.
    #ifdef FLOOR_LITE
      mid=near.gbr*.35+wide.brg*.65;
    #else
      mid=textureGrad(floorGrit,uv*.071+wide.rg*.1,dx*.071,dy*.071).rgb;
    #endif
    float ragged=(mid.g-.5)*.9+(near.g-.5)*.7;
    // Seen from above, the pictures would stretch down a steep bank. Lay them against its face instead.
    vec3 face=abs(normalize(floorFacing));
    if(max(face.x,face.z)+ragged*.12>.66) {
      floorV=vec3(0.,1.,0.);
      if(face.x>face.z) { uv=floorAt.zy; dx=dX.zy; dy=dY.zy; floorU=vec3(0.,0.,1.); }
      else { uv=floorAt.xy; dx=dX.xy; dy=dY.xy; }
    }
    float bank=${bank};
    vec4 c=vec4(base*mix(.8,1.2,near.r),.5);
    float kept=${keep};
    bool plain=kept>.99;
    if(bank<.93&&!plain) {
      c=floorSheet(0.,uv*.47,dx*.47,dy*.47,vec4(.288,.146,.079,TALL_CLAY));
      c.rgb=floorTint(base,c.rgb,vec3(.288,.146,.079),.3);
      floorTilt=floorSlope*.8;
      // Broken stone gathers in patches on the clay.
      float stones=smoothstep(.55,.74,mid.b*.5+wide.r*.55+ragged*.3);
      #ifdef FLOOR_LITE
        stones=0.;
      #endif
      if(stones>.04) {
        vec4 g=floorSheet(3.,uv*.62,dx*.62,dy*.62,vec4(.224,.145,.104,.61));
        float k=smoothstep(.3,.7,stones+(g.a-.5)*.55)*.85;
        c=mix(c,vec4(floorTint(base,g.rgb,vec3(.224,.145,.104),.45)*.94,g.a),k);
        floorTilt=mix(floorTilt,floorSlope,k);
      }
    }
    if(bank>.07&&!plain) {
      // Leaves drift along the edge of the track and lie in patches on the bank.
      float drift=smoothstep(.40,.62,wide.g*.6+mid.r*.45+ragged*.22);
      drift=max(drift,.85*(1.-smoothstep(.45,.95,bank)));
      #ifdef FLOOR_LITE
        // One picture at each point, leaves or grass.
        drift=step(.5,drift);
      #endif
      vec4 g=vec4(0.); vec3 tilt=vec3(0.);
      if(drift<.94) {
        g=floorSheet(2.,uv*.53,dx*.53,dy*.53,vec4(.090,.083,.020,TALL_GRASS));
        g.rgb=floorTint(base,g.rgb,vec3(.090,.083,.020),.5)*vec3(1.08,1.,.9);
        tilt=floorSlope;
      }
      if(drift>.06) {
        vec4 l=floorSheet(1.,uv*.58,dx*.58,dy*.58,vec4(.139,.066,.028,TALL_LEAVES));
        l.rgb=floorTint(base,l.rgb,vec3(.139,.066,.028),.8);
        float k=smoothstep(.25,.75,drift+(l.a-.45)*.45);
        g=mix(g,l,k); tilt=mix(tilt,floorSlope,k);
      }
      // Tall things win where the two meet, so leaves lie on the clay instead of fading into it.
      float k=smoothstep(.3,.7,bank+(g.a-c.a)*.55);
      c=mix(c,g,k); floorTilt=mix(floorTilt,tilt,k);
    }
    c.rgb*=mix(.86,1.14,wide.r)*mix(.74,1.1,smoothstep(0.,.5,c.a+.35*far));
    diffuseColor.rgb=mix(diffuse*c.rgb,diffuseColor.rgb*vColor.rgb,kept);
    floorTilt*=1.-kept;
  }`;

/** Paint a track's ground with the forest pictures. Call after anything else has changed its shader.
 * `keep` is where (0..1, in the shader) the material's own picture stays.
 * `bank` runs from bare clay at 0, through fallen leaves, to grass at 1. */
export function forestFloor(material, keep = '0.', bank = greener) {
  const previous = material.onBeforeCompile,
    key = material.customProgramCacheKey();
  const lite = light();
  floorDetail(false);
  material.customProgramCacheKey = () => key + '-forest-floor';
  material.onBeforeCompile = function (shader, renderer) {
    previous.call(this, shader, renderer);
    Object.assign(shader.uniforms, {
      floorMap: ground,
      floorRelief: relief,
      floorGrit: { value: grain() },
      floorReach: reach,
    });
    shader.vertexShader =
      'varying vec3 floorAt, floorFacing;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nfloorAt=position; floorFacing=normal;',
      );
    shader.fragmentShader =
      (lite ? '#define FLOOR_LITE\n' : '') +
      (globalThis.tvConvoy ? '#define FLOOR_TV\n' : '') +
      functions +
      shader.fragmentShader
        .replace('#include <map_fragment>', '')
        .replace('#include <color_fragment>', paint(keep, bank))
        .replace(
          '#include <normal_fragment_maps>',
          `#include <normal_fragment_maps>
          normal=normalize(normal-(viewMatrix*vec4(floorTilt,0.)).xyz);`,
        );
  };
  // The checks build the tracks without a browser.
  if (!globalThis.Image) return;
  const size = pictureSize();
  return (loading ??= Promise.all([
    stack('forest/ground', 4, size, true, lite ? 2 : 4),
    lite ? null : stack('forest/relief', 4, size, false, 2),
  ]).then((maps) => {
    [ground.value, relief.value] = maps;
  }));
}
