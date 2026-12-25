import * as T from 'three';
import { grain } from '../tasmania/grain.js';

/** Towards the sun: an hour or so after sunrise, in the east-north-east. It lights the western cliffs. */
export const sunward = new T.Vector3(0.84, 0.46, -0.3).normalize();
export const haze = new T.Color(0xc9dbe6);

/** A clear dry-season morning, with a few threads of high cloud. */
export function sky(scene) {
  const dome = new T.Mesh(
    new T.SphereGeometry(1300, 48, 24),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      uniforms: { sun: { value: sunward }, haze: { value: haze }, grit: { value: grain() } },
      vertexShader:
        'varying vec3 ray;void main(){ray=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `varying vec3 ray; uniform sampler2D grit; uniform vec3 sun, haze;
      void main(){
        vec3 d=normalize(ray);
        float up=max(d.y,0.), toSun=max(0.,dot(d,sun));
        vec3 c=mix(vec3(.30,.55,.84),vec3(.035,.17,.52),pow(up,.62));
        // Warm air low down, warmest under the sun, with a breath of rose opposite it.
        float low=exp(-up*7.5);
        vec3 rim=mix(haze,vec3(1.,.80,.56),.85*pow(toSun,3.));
        rim=mix(rim,vec3(.86,.72,.74),.34*max(0.,-dot(normalize(d.xz),normalize(sun.xz))));
        c=mix(c,rim,low);
        vec2 p=d.xz/(up+.22);
        float thread=texture2D(grit,p*vec2(.055,.21)+.3).r*.6+texture2D(grit,p*vec2(.16,.5)+.1).g*.4;
        float wisp=smoothstep(.56,.80,thread)*smoothstep(.06,.3,up)*texture2D(grit,p*.035+.6).r;
        c=mix(c,vec3(.96,.94,.92),wisp*.62);
        c+=vec3(1.,.80,.50)*(.16*pow(toSun,10.)+.5*pow(toSun,180.)+7.*pow(toSun,3400.));
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }`,
    }),
  );
  // After the ground, so only the sky that shows is painted.
  dome.renderOrder = 1.8;
  dome.frustumCulled = false;
  scene.add(dome);
  return dome;
}
