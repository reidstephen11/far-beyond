import type { VehicleModel } from './vehicleModel';
import * as T from 'three';
import { FJ40_ROOF_SPARE, FJ40_SPARE } from './fj40Gear';
import { BEZEL, LAMP } from './fj40Shape';
import { surfaceState, surfaceTile } from './fj40Surface';

function addFinish(
  material: T.Material,
  key: string,
  fragment: string,
  marker = '#include <color_fragment>',
) {
  const before = material.onBeforeCompile;
  const oldKey = material.customProgramCacheKey();
  material.onBeforeCompile = function (shader, renderer) {
    before.call(this, shader, renderer);
    if (!shader.vertexShader.includes('varying vec3 fjPoint;'))
      shader.vertexShader =
        'varying vec3 fjPoint;\n' +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\nfjPoint = position;',
        );
    if (!shader.fragmentShader.includes('varying vec3 fjPoint;'))
      shader.fragmentShader = 'varying vec3 fjPoint;\n' + shader.fragmentShader;
    if (key === 'crown' || key === 'lens') {
      const bend =
        key === 'crown'
          ? 'vec3(0.,.12*(position.y-.40),.02*sin(position.z*7.3))'
          : 'vec3(position.x-sign(position.x)*lampPos.x,position.y-lampPos.y,0.)/lampPos.z';
      if (key === 'lens') shader.vertexShader = 'uniform vec3 lampPos;\n' + shader.vertexShader;
      shader.vertexShader =
        'varying vec3 fjBend;\n' +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          `
        #include <begin_vertex>
        fjBend=normalMatrix*${bend};
      `,
        );
      shader.fragmentShader = 'varying vec3 fjBend;\n' + shader.fragmentShader;
    }
    shader.fragmentShader = shader.fragmentShader.replace(marker, marker + '\n' + fragment);
  };
  material.customProgramCacheKey = () => oldKey + '|first-crossing-fj40-' + key;
}
export function finishFj40(model: VehicleModel, probe: T.Texture) {
  const mats = model.body.material as T.MeshStandardMaterial[];
  const paint = model.bodyMaterial;
  const state = surfaceState(),
    soil = { value: surfaceTile() };
  // One reflection capture, one dirt tile, no additional geometry or render passes.
  function reflect(mat: T.Material, key: string, body: string, corner = new T.Vector4(0, 0, 0, 0)) {
    const previous = mat.onBeforeCompile,
      oldKey = mat.customProgramCacheKey();
    mat.customProgramCacheKey = () => oldKey + '|surface-' + key;
    mat.onBeforeCompile = function (shader, renderer) {
      previous.call(this, shader, renderer);
      Object.assign(shader.uniforms, {
        fjSoil: soil,
        fjCreek: { value: probe },
        fjWet: state.wet,
        fjDirt: state.dirt,
        fjCorner: { value: corner },
      });
      shader.fragmentShader =
        `
        uniform sampler2D fjSoil;
        uniform samplerCube fjCreek;
        uniform vec4 fjWet, fjDirt, fjCorner;
        vec3 fjReflection(vec3 n,vec3 vViewPosition,float blur){
          vec3 dir=reflect(-normalize(vViewPosition),n)*mat3(viewMatrix);
          return textureCube(fjCreek,dir,blur).rgb;
        }
      ` + shader.fragmentShader.replace('#include <opaque_fragment>', body + '\n#include <opaque_fragment>');
    };
  }
  Object.assign(paint, {
    envMap: probe,
    envMapIntensity: 0.56,
    metalness: 0.06,
    roughness: 0.34,
    clearcoat: 0.66,
    clearcoatRoughness: 0.205,
  });
  addFinish(
    paint,
    'enamel',
    `
    // A continuous projection in truck coordinates keeps the flecks on the
    // same spot as the suspension moves. Splash fans trail each wheel arch.
    vec3 p=fjPoint;
    vec2 uv=vec2(p.z+.79*p.x,p.y-.14*p.x+.08*p.z);
    vec4 soil=texture2D(fjSoil,uv*.69);
    vec4 grit=texture2D(fjSoil,uv*1.67+vec2(.14,.28));
    float sideWeight=smoothstep(-.52,.52,p.x);
    float rearWeight=smoothstep(-.84,.76,p.z);
    float water=mix(mix(fjWet.x,fjWet.y,sideWeight),mix(fjWet.z,fjWet.w,sideWeight),rearWeight);
    float dirt=mix(fjDirt.y,mix(fjDirt.x,fjDirt.z,rearWeight),smoothstep(1.23,1.75,abs(p.z)));
    float archZ=p.z-(p.z>.68?1.1425:-1.1425);
    float fan=1.-smoothstep(.16,.93,abs(archZ-.51-1.14*p.y));
    float arch=1.-smoothstep(.35,.71,length(vec2(archZ,p.y+.07)));
    // Dust on the top of a guard is finer than the clumps behind it.
    float guard=1.-smoothstep(.41,.60,length(vec2(archZ,p.y+.04)));
    float rear=smoothstep(1.76,1.89,p.z);
    float spray=max(rear*.76,max(arch,fan)*smoothstep(.38,.72,abs(p.x)));
    float rough=.24*(soil.r-.5)+.062*(soil.a-.5)+.04*(grit.g-.5);
    float line=p.y-rough;
    float skirt=1.-smoothstep(.045,.53+.20*spray,line);
    float splash=1.-smoothstep(.15,.38+.39*spray,line);
    float drops=max(soil.b,grit.b*.78)*splash;
    float wetEdge=water*(.11+.30*spray)+.075*(soil.a-.50);
    float wetness=water*clamp(1.-smoothstep(wetEdge-.07,wetEdge+.17,line)+drops,0.,1.);
    float crust=(skirt+.18*guard)*(.16+.35*spray+.6*dirt)*(.52+soil.r+.38*(soil.a-.5));
    float dust=clamp(crust + drops*(.37+spray*.68),0.,.91)*(1.-wetness*.69);
    // Leave recessed hardware and the cabin alone.
    float outside=max(smoothstep(.57,.74,abs(p.x)),smoothstep(1.58,1.72,abs(p.z)));
    dust*=outside;
    wetness*=outside;
    // The black mesh between the lamps and in the slots under them isn't glossy, and holds little dust.
    float mesh=step(p.z,-1.49)*step(abs(p.x),${BEZEL.mesh.toFixed(3)})*step(abs(p.y-${LAMP.y.toFixed(3)}),${BEZEL.meshHigh.toFixed(3)});
    dust*=1.-.6*mesh;
    vec3 earth=mix(vec3(.115,.047,.021),vec3(.42,.245,.131),soil.r);
    diffuseColor.rgb=mix(diffuseColor.rgb,earth,dust);
    diffuseColor.rgb*=1.-.23*wetness;
    diffuseColor.rgb*=1.+(.028+.21*dust)*(grit.g-.5)+.052*(soil.r-.5);
    // Shade around the door's handle and hinges, in its shut lines and along the belt seam.
    float height=p.y, side=abs(p.x), fore=p.z;
    if(side>.62 && fore>-.30 && fore<.72 && height<.88){
      vec2 handle=max(vec2(0.),abs(p.zy-vec2(.494,.586))-vec2(.071,.026));
      float hinge=length(max(vec2(0.),vec2(abs(fore+.175)-.068,min(abs(height-.396),abs(height-.77))-.030)));
      float seam=min(abs(fore+.22),abs(fore-.643))+.5*max(0.,.172-height);
      float foot=abs(height-.172)+max(0.,abs(fore-.21)-.35);
      diffuseColor.rgb*=1.-.34*(1.-smoothstep(.0,.024,length(handle)))
        -.22*(1.-smoothstep(.0,.020,hinge))-.30*(1.-smoothstep(.0,.014,min(seam,foot)));
    }
    if(fore>.64 && fore<1.95){
      float crease=1.-smoothstep(0.,.022,abs(height-.63));
      diffuseColor.rgb*=1.-.20*crease;
    }
    // Soft shade under the roof's lip.
    if(fore>-.32 && height<1.344){
      float lip=1.-smoothstep(0.,.085,1.344-height);
      diffuseColor.rgb*=1.-.36*lip;
    }
    // Under the bonnet's edge.
    if(fore<-.43 && fore>-1.52 && height<.68){
      float seam=1.-smoothstep(.0,.036,abs(height-.614));
      seam*=1.-smoothstep(-.47,-.43,fore);
      diffuseColor.rgb*=1.-seam*.32;
    }
    // The door spare's shadow on the back of the body.
    if(fore>1.86 && fore<1.94){
      float spare=length(p.xy-vec2(${FJ40_SPARE.x},${FJ40_SPARE.y}));
      diffuseColor.rgb*=1.-.5*(1.-smoothstep(.27,.47,spare));
    }
  `,
  );
  // Gentle crown on the stamped panels, most visible in the sky reflection.
  addFinish(
    paint,
    'crown',
    `
    if(abs(fjPoint.x)>.68){
      float panel=smoothstep(.10,.20,fjPoint.y)*(1.-smoothstep(.72,.84,fjPoint.y))
        *smoothstep(-.21,-.08,fjPoint.z)*(1.-smoothstep(1.45,1.7,fjPoint.z));
      normal=normalize(normal+fjBend*panel);
    }
  `,
    '#include <normal_fragment_maps>',
  );
  addFinish(
    paint,
    'varnish',
    `
    material.roughness=mix(material.roughness,.86,dust);
    material.clearcoat*=(1.-.94*dust)*(1.-.96*mesh);
    material.specularF90*=1.-.8*mesh;
    material.specularColor*=1.-.8*mesh;
    material.clearcoatRoughness=mix(material.clearcoatRoughness,.62,dust);
    material.clearcoatRoughness=mix(material.clearcoatRoughness,.09,wetness);
  `,
    '#include <lights_physical_fragment>',
  );
  reflect(
    paint,
    'enamel',
    `
    float edge=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.);
    vec3 trees=fjReflection(normal,vViewPosition,1.18);
    float gloss=(.055+.2*edge+.23*wetness)*(1.-.92*dust)*(1.-.94*mesh);
    outgoingLight=mix(outgoingLight,trees,gloss);
  `,
  );
  // Polished fittings and the dark powder-coated touring equipment share
  // one batch. The bright fittings pick up sharper reflections.
  Object.assign(mats[1], { envMap: probe, envMapIntensity: 1.02, roughness: 0.29 });
  addFinish(
    mats[1],
    'steel',
    `
    float chrome=smoothstep(.085,.40,max(diffuseColor.r,max(diffuseColor.g,diffuseColor.b)));
    vec2 steelUV=vec2(fjPoint.z+fjPoint.x,fjPoint.y);
    vec4 dustMap=texture2D(fjSoil,steelUV*.83);
    float film=(1.-smoothstep(.0,.52,fjPoint.y))*(.12+.38*dustMap.b+.14*dustMap.r);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.18,.104,.042),film*(1.-chrome));
  `,
  );
  addFinish(
    mats[1],
    'steel-gloss',
    `
    roughnessFactor=mix(.48,.16,chrome)+.1*(dustMap.r-.5);
  `,
    '#include <roughnessmap_fragment>',
  );
  reflect(
    mats[1],
    'trim',
    `
    vec3 scenery=fjReflection(normal,vViewPosition,.44);
    outgoingLight=mix(outgoingLight,scenery,.018+.29*chrome);
  `,
  );
  // White pressed-steel wheels under chromed covers, as on the red 1982 hardtop.
  const hub = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.17,
    metalness: 0.92,
    envMap: probe,
    envMapIntensity: 1.1,
    fog: false,
  });
  // Separate the rubber from the dark chassis. Pick out the raised tread and the
  // two moulded sidewall ribs in wheel coordinates so the dirt still turns with it.
  // A separate wetness value feeds each wheel using the same compiled shaders.
  for (const [i, { mesh }] of model.wheels.entries()) {
    const corner = new T.Vector4(0, 0, 0, 0).setComponent(i, 1);
    const rim = new T.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.4,
      metalness: 0.19,
      envMap: probe,
      envMapIntensity: 0.35,
      fog: false,
    });
    addFinish(
      rim,
      'pressed-rim',
      `
      vec4 soil=texture2D(fjSoil,fjPoint.yz*2.16);
      float damp=dot(fjWet,fjCorner);
      float radius = length(fjPoint.yz);
      // Shade deep in the gutter and round the cover's edge.
      float gutter=1.-smoothstep(.0,.016,abs(radius-.180));
      float cover=1.-smoothstep(.0,.012,abs(radius-.137));
      diffuseColor.rgb *= 1.-.30*gutter-.34*cover;
      float rust=1.-smoothstep(.004,.033,abs(radius-.19));
      float soilMask=clamp(.05+.30*rust+.16*gutter+.40*soil.b+.35*fjDirt.w,0.,1.);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.195,.093,.036)*(soil.r+.5),
        soilMask*(1.-.58*damp));
      diffuseColor.rgb*=1.-.19*damp;
    `,
    );
    addFinish(
      rim,
      'rim-gloss',
      `
      roughnessFactor=mix(.46,.19,damp);
    `,
      '#include <roughnessmap_fragment>',
    );
    reflect(
      rim,
      'rim',
      `
      outgoingLight+=fjReflection(normal,vViewPosition,1.)*(.028+.076*damp);
    `,
      corner,
    );
    const tyre = new T.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.84,
      metalness: 0,
      envMap: probe,
      envMapIntensity: 0.24,
      fog: false,
    });
    addFinish(
      tyre,
      'tyre',
      `
      float r = length(fjPoint.yz);
      float bead = min(abs(r-.245),abs(r-.322));
      float aa = max(.0015,fwidth(r));
      float rib = 1.0-smoothstep(.002,.002+aa,bead);
      float shoulder = smoothstep(.326,.376,r);
      float relief = smoothstep(.371,.383,r);
      vec4 soil=texture2D(fjSoil,fjPoint.yz*1.58+vec2(.81,-.72)*fjPoint.x);
      float damp=dot(fjWet,fjCorner);
      float slick=damp*clamp(.58+shoulder*.33+soil.r*.37,0.,1.);
      float tread=smoothstep(.339,.358,r);
      float dryMud=(.04+shoulder*.19+relief*.20+soil.b*.29+fjDirt.w*.32)
        *(.30+soil.r+.3*soil.g);
      vec3 black=diffuseColor.rgb*(.84+rib*.61-.34*tread+.52*relief);
      black*=1.+.18*(soil.g-.5)+.27*(soil.r-.5);
      diffuseColor.rgb=mix(black,vec3(.16,.089,.048),dryMud*(1.-.88*slick));
      diffuseColor.rgb*=1.-.59*slick;
    `,
    );
    addFinish(
      tyre,
      'tread-shine',
      `
      roughnessFactor=mix(.87,.24,slick)+.09*(soil.r-.5);
    `,
      '#include <roughnessmap_fragment>',
    );
    reflect(
      tyre,
      'rubber',
      `
      vec3 view=normalize(vViewPosition);
      float edge=pow(1.-max(0.,dot(normal,view)),4.);
      vec3 sceneColour=fjReflection(normal,vViewPosition,1.36);
      outgoingLight+=sceneColour*(.019+.125*edge)*slick;
    `,
      corner,
    );
    const materials = [...(mesh.material as T.Material[])];
    materials[0] = rim;
    materials[1] = hub;
    materials[3] = tyre;
    mesh.material = materials;
  }
  // The two spares stay dry. Use the same moulded sidewall and road dust
  // without applying either to the black seals, snorkel or cabin.
  addFinish(
    mats[3],
    'spare',
    `
    bool tail=fjPoint.z>1.97 && fjPoint.y>.24 && fjPoint.x<.0;
    bool rack=fjPoint.y>1.59;
    if(tail||rack){
      vec2 centre=tail?fjPoint.xy-vec2(${FJ40_SPARE.x},${FJ40_SPARE.y}):fjPoint.xz-vec2(${FJ40_ROOF_SPARE.x},${FJ40_ROOF_SPARE.z});
      float r=length(centre);
      if(r>.201 && r<.384){
        vec4 soil=texture2D(fjSoil,centre*1.70);
        float bead=1.-smoothstep(.002,.006,min(abs(r-.245),abs(r-.322)));
        float tread=smoothstep(.332,.38,r);
        diffuseColor.rgb*=.94+.49*bead+.18*(soil.g-.5);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.138,.084,.045),
          (.065+.23*tread+.24*soil.b)*(.42+soil.r));
      }
    }
  `,
  );
  reflect(mats[3], 'spare', '');
  // Two surfaces in the source panes. Draw only the outside face so opacity
  // stays consistent at oblique angles. The driver's view hides it entirely.
  const glass = mats[2];
  glass.color.setHex(0x7696a1);
  Object.assign(glass, { side: T.FrontSide, opacity: 0.4, metalness: 0.03 });
  addFinish(
    glass,
    'windows',
    `
    vec4 film=texture2D(fjSoil,vec2(fjPoint.x+fjPoint.z,fjPoint.y)*.88);
  `,
  );
  reflect(
    glass,
    'glass',
    `
    float grazing=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.);
    vec3 sky=fjReflection(normal,vViewPosition,-.25);
    float lip=1.-smoothstep(.0,.064,min(abs(fjPoint.y-.866),abs(fjPoint.y-1.283)));
    float grime=lip*(.05+.16*film.r+.08*film.a)+film.b*.07;
    outgoingLight=vec3(.010,.018,.022)+.04*outgoingLight+sky*vec3(.59,.71,.79)*(.81+.43*grazing);
    outgoingLight=mix(outgoingLight,vec3(.32,.203,.109),grime);
    diffuseColor.a=.38+.42*grazing+.11*grime;
  `,
  );
  Object.assign(mats[11], { envMap: probe, envMapIntensity: 1.25, roughness: 0.13 });
  for (const i of [5, 6]) {
    Object.assign(mats[i], { envMap: probe, envMapIntensity: 0.53, roughness: 0.19 });
    addFinish(
      mats[i],
      'signal',
      `
      float ridge=sin(fjPoint.x*760.)*.5+.5;
      float stripe=cos(fjPoint.y*460.)*.5+.5;
      diffuseColor.rgb *= .64+.28*ridge+.16*stripe;
    `,
    );
  }
  // Bow the two headlamp highlights with the vehicle.
  const mat = mats[8];
  const { x, y, r } = LAMP;
  Object.assign(mat, { envMap: probe, envMapIntensity: 0.42, roughness: 0.26 });
  addFinish(
    mat,
    'lens',
    `
      float radius=length(fjBend);
      float flute=.5+.5*cos(fjPoint.x*338.+fjPoint.y*15.);
      float band=.5+.5*cos(fjPoint.y*137.);
      if(radius<1.05){
        float bowl=1.-smoothstep(.59,.96,radius);
        float bulb=1.-smoothstep(.095,.22,radius);
        float sky=smoothstep(-.23,.26,(fjPoint.y-${y})/${r});
        diffuseColor.rgb*=(.41+.65*bowl-.40*bulb)*mix(vec3(.57,.60,.63),vec3(.98,1.08,1.17),sky);
        diffuseColor.rgb+=.42*exp(-140.*pow(abs(radius-.76),2.))*max(0.,(${y}-fjPoint.y)/${r});
      }
      diffuseColor.rgb*=mix(.79,1.02,flute*.72+band*.28);
    `,
  );
  reflect(
    mat,
    'headlamp',
    `
      if(radius<1.){
        vec3 curve=normalize(normal+fjBend*.32);
        vec3 reflected=fjReflection(curve,vViewPosition,.45);
        outgoingLight+=reflected*(.14+.26*flute);
      }
    `,
  );
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = function (shader, renderer) {
    prev.call(this, shader, renderer);
    shader.uniforms.lampPos = { value: new T.Vector3(x, y, r) };
  };
  return { ...state, dispose: () => soil.value.dispose() };
}
