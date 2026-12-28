import * as T from 'three';
import { grain } from '../tasmania/grain.js';

/** Towards the sun: low in the west-south-west, late in the afternoon. */
export const sunward = new T.Vector3(-0.95, 0.6, 0.31).normalize();
export const haze = new T.Color(0xc3cfdc);

// The CC0 cloud photograph from the Moab track, turned to put its bright patch on our sun and
// lowered towards the horizon. The colours run from deep blue to dusty gold.
export function sky(scene, toSun = sunward) {
  const map = new T.TextureLoader().load(import.meta.env.BASE_URL + 'moab/sky.jpg');
  map.colorSpace = T.SRGBColorSpace;
  map.wrapS = T.RepeatWrapping;
  map.generateMipmaps = false;
  map.minFilter = T.LinearFilter;
  const mat = new T.ShaderMaterial({
    side: T.BackSide,
    depthWrite: false,
    uniforms: {
      clouds: { value: map },
      sun: { value: toSun },
      haze: { value: haze },
      grit: { value: grain() },
      time: { value: 0 },
    },
    vertexShader:
      'varying vec3 ray;void main(){ray=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec3 ray;uniform sampler2D clouds;uniform vec3 sun,haze;
    void main(){
      vec3 d=normalize(ray);
      float up=max(d.y,0.);
      float high=asin(clamp(up,0.,1.))/1.5708;
      // The photograph's sun sits at 39 degrees. Ours is lower.
      float v=.5+.5*pow(high,.78);
      float turn=(atan(d.z,d.x)-atan(sun.z,sun.x))/6.2832;
      // Hide the join in the picture's bearing, which is behind the sun.
      vec3 photo=textureLod(clouds,vec2(.6+turn,v),0.).rgb;
      float light=dot(photo,vec3(.3,.5,.2));
      float cloud=smoothstep(.02,.20,photo.r-photo.b*.42);
      vec3 blue=mix(vec3(.36,.56,.80),vec3(.045,.17,.46),pow(high,.55));
      float toSun=max(0.,dot(d,sun));
      blue=mix(blue,vec3(.92,.80,.62),.55*pow(toSun,5.)*(1.-high));
      vec3 lit=mix(vec3(.50,.53,.61),vec3(.98,.90,.80),smoothstep(.16,.78,light));
      
      vec3 c=mix(blue,lit,cloud*.92*smoothstep(.0,.10,high));
      c+=vec3(1.,.72,.40)*(.1*pow(toSun,18.)+.7*pow(toSun,260.)+6.*pow(toSun,3200.));
      vec3 low=mix(haze,vec3(.93,.80,.66),.6*pow(toSun,3.));
      c=mix(low,c,smoothstep(-.01,.22,d.y));
      gl_FragColor=vec4(c,1.);
      #include <colorspace_fragment>
    }`,
  });
  const dome = new T.Mesh(new T.SphereGeometry(1300, 48, 24), mat);
  // After the ground, so only the sky that shows is painted. The plants follow.
  dome.renderOrder = 1.8;
  dome.frustumCulled = false;
  scene.add(dome);
  return dome;
}
