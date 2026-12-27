import * as T from 'three';
import { atmosphere } from '../tasmania/air.js';
import { showers } from '../tasmania/water.js';
import { grain } from '../tasmania/grain.js';
import { country } from '../expeditions/route.js';
import { tas } from '../tasmania/route.js';
import { glass, line, ends } from '../glasshouse/route.js';
import { finish, road, ground } from './drive.js';
import { mistDrift, mistOver, mistSky } from './mist.js';

// Track the ground under each mist bank, including both Glasshouse forks.
function mistBanks(banks, random) {
  if (country) {
    for (let i = 0; i < 90; i++) {
      const a = random() * 2 * Math.PI,
        r = 200 * Math.sqrt(random()),
        x = r * Math.cos(a),
        s = r * Math.sin(a);
      banks.push(x, ground(x, s) + 1.9 + random() * 2, -s, random());
    }
    return;
  }
  for (let b = 0; b < (glass ? ends.length : 1); b++) {
    const from = [-25, 155, 295][b];
    for (let s = from; s < (glass ? ends[b] : finish) + 12; s += 7) {
      const x = (glass ? line(s, b) : road(s)) + (random() - 0.5) * 19;
      banks.push(x, ground(x, s) + 1.9 + random() * 2, -s, random());
    }
  }
}

// A thin, uneven film catches diffuse skylight where the driver sees a rock
// edge-on. Keep the texture, wheel marks and contact shade below the film.
function wetSurface(material, rain) {
  const previous = material.onBeforeCompile;
  const key = material.customProgramCacheKey();
  material.customProgramCacheKey = () => key + '-wet-film';
  material.onBeforeCompile = function (shader, renderer) {
    previous.call(this, shader, renderer);
    shader.uniforms.wetFilm = { value: grain() };
    shader.uniforms.rainFilm = { value: rain };
    shader.vertexShader =
      'varying vec3 filmPoint;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nfilmPoint=position;');
    shader.fragmentShader =
      'varying vec3 filmPoint; uniform sampler2D wetFilm; uniform float rainFilm;\n' +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
        vec3 drops=texture2D(wetFilm,filmPoint.xz*.38+filmPoint.y*.12).rgb;
        float sheen=rainFilm*(.44+.56*smoothstep(.23,.79,drops.g+.24*(drops.b-.5)));
        float grazingAngle=1.-clamp(abs(dot(normal,normalize(vViewPosition))),0.,1.);
        outgoingLight*=1.-.31*sheen;
        // Level ground reflects the sky. A steep bank faces dark bush, so it shines much less.
        float skyward=dot(normal,(viewMatrix*vec4(0.,1.,0.,0.)).xyz);
        outgoingLight+=vec3(.18,.24,.28)*sheen*grazingAngle*grazingAngle*mix(.2,1.,smoothstep(.45,.95,skyward));
        #include <opaque_fragment>`,
      );
  };
}

const lighting = {
  // Horizon colour, fog density, direct light and diffuse light.
  clear: [0xc5e1f4, 0.007, 4.12, 1.84],
  overcast: [0xc8d1d4, 0.012, 1.88, 2.72],
  fog: [0xc0cece, 0.047, 1.25, 2.58],
  rain: [0xa0b3be, 0.021, 1.73, 2.41],
  storm: [0x7e949f, 0.031, 1.32, 2.12],
};

// Leave the original track lighting and animations alone without a selection.
export function weatherView(scene) {
  const weather = scene.userData.weather;
  if (!weather) return;
  const { id, rain } = weather;
  const sun = scene.children.find((o) => o.isDirectionalLight);
  const sky = scene.children.find((o) => o.isHemisphereLight);
  const [colour, density, direct, diffuse] = lighting[id];
  scene.background.copy(scene.fog.color.setHex(colour));
  // The Blackwater forest is streamed in shorter sections.
  const open = rain ? 0.13 : 0.36;
  // Quandong Station has much longer views than the other tracks.
  const base = tas ? Math.max(0.019, density) : country ? density * open : density;
  scene.fog.density = base;
  const clear = id === 'clear';
  sky.color.setHex(clear ? 0xd0e7ff : 0xe0edff);
  sky.groundColor.setHex(clear ? 0xffc59f : 0xc7bca8);
  sky.intensity = diffuse;
  sun.color.setHex(clear ? 0xffefce : 0xdfe8f2);
  sun.intensity = direct;
  // Creek water has its own shaders. Without this it stayed dark and clear while the banks faded.
  mistOver(scene, weather);
  if (id === 'fog') {
    const dome = mistSky(country ? 1300 : 280);
    scene.add(dome);
    const drift = mistDrift(sun, ground, country ? 9 : 5);
    return (t, c) => {
      dome.position.set(c.x, c.y, -c.s);
      drift(t, c);
    };
  }
  const air = atmosphere(scene, sun, sky, mistBanks, country ? 1300 : undefined);
  const drops = rain ? showers(scene, rain) : null;
  if (rain && !tas) {
    for (const mesh of scene.children)
      if (mesh.name === 'ford terrain' || mesh.name.startsWith('sandstone approach'))
        wetSurface(mesh.material, rain);
  }
  return (t, c) => {
    const squall = 0.5 + 0.32 * Math.sin(t * 0.66) + 0.18 * Math.sin(t * 1.68 + 0.3);
    scene.fog.density = base + rain * 0.008 * squall * (country ? open : 1);
    air(t, c);
    drops?.(t, c, rain * (0.23 + 0.54 * squall), squall);
  };
}
