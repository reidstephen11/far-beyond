import * as T from 'three';
import { grain } from '../tasmania/grain.js';

/** Towards the sun: late in the afternoon, low over the open water in the west-north-west. */
export const sunward = new T.Vector3(-0.86, 0.43, -0.32).normalize();
export const haze = new T.Color(0xdccfc4);

/** The sky without the sun itself. The lake carries the same picture. Needs `grit`, `sun` and `haze`. */
export const openSky = `
  vec3 openSky(vec3 d) {
    float up=max(d.y,0.), toSun=max(0.,dot(d,sun));
    vec3 c=mix(vec3(.36,.53,.72),vec3(.055,.17,.42),pow(up,.55));
    // A band of rose sits above the horizon, bluer opposite the sun, gold beneath it.
    float low=exp(-up*5.5);
    float away=max(0.,-dot(normalize(d.xz),normalize(sun.xz)));
    vec3 rim=mix(vec3(.80,.60,.54),vec3(.52,.50,.62),away*.6);
    rim=mix(rim,vec3(1.,.72,.42),.85*pow(toSun,3.5));
    c=mix(c,rim,low*.86);
    c=mix(c,haze,exp(-up*26.));
    vec2 p=d.xz/(up+.16);
    float thread=texture2D(grit,p*vec2(.17,.050)+.21).r*.62+texture2D(grit,p*vec2(.46,.15)+.4).g*.38;
    float wisp=smoothstep(.55,.78,thread)*smoothstep(.04,.22,up)*smoothstep(.36,.62,texture2D(grit,p*.03+.13).r);
    vec3 lit=mix(vec3(.88,.80,.80),vec3(1.,.86,.66),pow(toSun,2.));
    c=mix(c,lit,wisp*.72);
    return c;
  }`;

/** A wide, clean sky. Dust turns the horizon pink and gold, and a few high clouds catch the light. */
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
      ${openSky}
      void main(){
        vec3 d=normalize(ray);
        float toSun=max(0.,dot(d,sun));
        vec3 c=openSky(d);
        c+=vec3(1.,.74,.42)*(.20*pow(toSun,9.)+.6*pow(toSun,150.)+7.*pow(toSun,3200.));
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
