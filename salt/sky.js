import * as T from 'three';
import { grain } from '../tasmania/grain.js';

/** Towards the sun: the middle of the afternoon, high in the north-west. */
export const sunward = new T.Vector3(-0.62, 0.62, -0.48).normalize();
export const haze = new T.Color(0xd3dfe8);

/** The sky without the sun itself. The lake carries the same picture. Needs `grit`, `sun` and `haze`. */
export const openSky = `
  vec3 openSky(vec3 d) {
    float up=max(d.y,0.), toSun=max(0.,dot(d,sun));
    vec3 c=mix(vec3(.27,.47,.78),vec3(.030,.115,.36),pow(up,.5));
    // Paler towards the horizon and round the sun.
    float low=exp(-up*5.5);
    float away=max(0.,-dot(normalize(d.xz),normalize(sun.xz)));
    vec3 rim=mix(vec3(.56,.70,.86),vec3(.46,.62,.82),away*.6);
    rim=mix(rim,vec3(.92,.93,.92),.5*pow(toSun,3.5));
    c=mix(c,rim,low*.7);
    c=mix(c,haze,exp(-up*34.));
    vec2 p=d.xz/(up+.16);
    float thread=texture2D(grit,p*vec2(.17,.050)+.21).r*.62+texture2D(grit,p*vec2(.46,.15)+.4).g*.38;
    float wisp=smoothstep(.55,.78,thread)*smoothstep(.04,.22,up)*smoothstep(.36,.62,texture2D(grit,p*.03+.13).r);
    vec3 lit=mix(vec3(.90,.93,.97),vec3(1.,.98,.94),pow(toSun,2.));
    c=mix(c,lit,wisp*.5);
    return c;
  }`;

/** The deep blue sky of the inland, with a few thin high clouds. */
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
        c+=vec3(1.,.95,.86)*(.10*pow(toSun,9.)+.6*pow(toSun,150.)+7.*pow(toSun,3200.));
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
