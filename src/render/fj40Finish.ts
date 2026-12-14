import type { VehicleModel } from './vehicleModel';
import * as T from 'three';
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
          ? 'vec3(0.,.19*(position.y-.46),.028*sin(position.z*7.3))'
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
    envMapIntensity: 0.76,
    metalness: 0.06,
    roughness: 0.34,
    clearcoat: 0.84,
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
    vec3 earth=mix(vec3(.115,.047,.021),vec3(.42,.245,.131),soil.r);
    diffuseColor.rgb=mix(diffuseColor.rgb,earth,dust);
    diffuseColor.rgb*=1.-.23*wetness;
    diffuseColor.rgb*=1.+(.028+.21*dust)*(grit.g-.5)+.052*(soil.r-.5);
    // Shade around the door hardware and below the lip of the hardtop.
    if(abs(p.x)>.75 && p.y<.89 && p.z>-.50 && p.z<.55){
      vec2 handle=max(vec2(0.),abs(p.zy-vec2(.321,.654))-vec2(.073,.030));
      float hinge=length(max(vec2(0.),vec2(abs(p.z+.305)-.083,min(abs(p.y-.318),abs(p.y-.75))-.041)));
      float seam=min(abs(p.z+.312),abs(p.z-.45));
      diffuseColor.rgb*=1.-.37*(1.-smoothstep(.0,.036,length(handle)))
        -.24*(1.-smoothstep(.0,.025,hinge))-.34*(1.-smoothstep(.0,.018,seam));
    }
    // The rear can is painted steel. Keep dull paint around its pressed X
    // and collect run-off below the strap.
    if(p.z>2.015 && abs(p.x-.35)<.178 && abs(p.y-.582)<.24){
      vec2 local=p.xy-vec2(.35,.582);
      float strap=1.-smoothstep(.012,.05,abs(local.y-.023));
      float ribs=1.-smoothstep(.0,.027,abs(abs(local.x)*1.5-abs(local.y)));
      diffuseColor.rgb*=1.-.34*strap-.18*ribs+.15*(soil.a-.5);
      dust=max(dust,.48);
    }
    // Deep pressed centres on both spare wheels.
    if(fjPoint.y>1.70 && fjPoint.y<2.13) {
      vec2 v=fjPoint.xz-vec2(-.24,1.24);
      float slot=length(vec2((length(v)-.147)/.022,abs(fract(atan(v.x,v.y)*.95493+.5)-.5)/.144));
      diffuseColor.rgb*=1.-.93*(1.-smoothstep(.81,1.14,slot));
    }
    float height=fjPoint.y;
    float side=abs(fjPoint.x);
    float fore=fjPoint.z;
    // Soft shade in the roof return, along the belt crease and on the cowl.
    if(fore>-.38 && height<1.36){
      float lip=1.-smoothstep(0.,.115,1.361-height);
      float crease=1.-smoothstep(0.,.029,abs(height-.688));
      diffuseColor.rgb *= 1.-.38*lip-.21*crease;
    }
    if(fore<-.58 && fore> -1.68 && height<.705){
      float seam=1.-smoothstep(.0,.048,abs(height-.643));
      float joint=1.-smoothstep(.51,.61,side);
      diffuseColor.rgb *= 1.-seam*.41-joint*.23;
    }
    if(fore>1.86 && fore<1.922){
      float spare=length(fjPoint.xy-vec2(-.365,.78));
      float can=length(max(abs(fjPoint.xy-vec2(.35,.582))-vec2(.16,.22),vec2(0.)));
      diffuseColor.rgb *= 1.-.55*(1.-smoothstep(.26,.49,spare))-.42*(1.-smoothstep(.0,.095,can));
    }
    if(fore>2.018 && fore<2.145 && fjPoint.x<-.115){
      vec2 disc=fjPoint.xy-vec2(-.365,.78);
      float rad=length(disc);
      float vent=length(vec2((rad-.147)/.022,(abs(fract(atan(disc.x,disc.y)*.95493+.5)-.5))/.144));
      diffuseColor.rgb *= (1.-.94*(1.-smoothstep(.81,1.14,vent))) * (.46+.54*smoothstep(.062,.126,rad));
    }
  `,
  );
  // Gentle crown on the stamped panels, most visible in the sky reflection.
  addFinish(
    paint,
    'crown',
    `
    if(abs(fjPoint.x)>.765 && fjPoint.y>.12 && fjPoint.y<.84 && fjPoint.z>-.31 && fjPoint.z<1.7){
      normal=normalize(normal+fjBend);
    }
  `,
    '#include <normal_fragment_maps>',
  );
  addFinish(
    paint,
    'varnish',
    `
    material.roughness=mix(material.roughness,.86,dust);
    material.clearcoat*=1.-.94*dust;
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
    float gloss=(.085+.22*edge+.23*wetness)*(1.-.92*dust);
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
  // White pressed-steel wheels in the beige hardtop reference have a deep ring of
  // small ventilation recesses and darker manual locking hubs. Keep tyre mesh and physics.
  const hub = new T.MeshStandardMaterial({
    vertexColors: true,
    color: 0x5a5954,
    roughness: 0.47,
    metalness: 0.55,
    envMap: probe,
    envMapIntensity: 0.45,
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
      float angle = atan(fjPoint.z, fjPoint.y);
      float arc = abs(fract(angle * 0.9549297 + 0.5) - 0.5);
      float slot = length(vec2((radius-.147)/.022,arc/.144));
      float vent = 1.-smoothstep(.78,1.13,slot);
      float rimEdge = smoothstep(1.,1.15,slot)*(1.-smoothstep(1.15,1.44,slot));
      diffuseColor.rgb *= 1.+rimEdge*.28;
      float well = 1.0 - smoothstep(0.080, 0.112, radius);
      diffuseColor.rgb *= (1.0 - 0.96 * vent) * (1.0 - 0.54 * well);
      float rust=1.-smoothstep(.004,.033,abs(radius-.19));
      float soilMask=clamp(.068+.38*rust+.25*well+.44*soil.b+.35*fjDirt.w,0.,1.);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.195,.093,.036)*(soil.r+.5),
        soilMask*(1.-.58*damp)*(1.-vent));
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
      outgoingLight+=fjReflection(normal,vViewPosition,1.)*(.028+.076*damp)*(1.-vent);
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
    bool tail=fjPoint.z>1.926 && fjPoint.x<.025;
    bool rack=fjPoint.y>1.72;
    if(tail||rack){
      vec2 centre=tail?fjPoint.xy-vec2(-.365,.78):fjPoint.xz-vec2(-.24,1.24);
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
    float lip=1.-smoothstep(.0,.064,min(abs(fjPoint.y-.884),abs(fjPoint.y-1.327)));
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
  // Centre and radius of each lens pair. Transform the bowed highlight
  // with the vehicle, and leave the simulation in control of the bulbs.
  for (const [index, x, y, r] of [
    [8, 0.347, 0.515, 0.092],
    [9, 0.55, 0.78, 0.047],
  ]) {
    const mat = mats[index];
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
      'headlamp-' + index,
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
  }
  return { ...state, dispose: () => soil.value.dispose() };
}
