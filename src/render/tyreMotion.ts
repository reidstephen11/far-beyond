import * as T from 'three';
import type { WheelFit } from './wheelBack';

// Soften the changing highlights on the tread blocks as the wheel spins.
// The sidewall retains its original colour and surface detail.
export function blurTread(material: T.Material, fit: WheelFit, radius: number, exposure: T.Uniform<number>) {
  const previous = material.onBeforeCompile;
  const key = material.customProgramCacheKey();
  material.customProgramCacheKey = () => key + '|tyre-motion';
  material.onBeforeCompile = function (shader, renderer) {
    previous.call(this, shader, renderer);
    shader.uniforms.tyreFit = new T.Uniform(new T.Vector2(fit.bead, radius));
    shader.uniforms.tyreExposure = exposure;
    shader.vertexShader =
      'varying vec3 tyreRadial;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\ntyreRadial = normalMatrix * vec3(0., position.yz);',
      );
    shader.fragmentShader =
      'varying vec3 tyreRadial; uniform vec2 tyreFit; uniform float tyreExposure;\n' +
      shader.fragmentShader.replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        float wall = (length(tyreRadial) - tyreFit.x) / (tyreFit.y - tyreFit.x);
        float rollBlur = smoothstep(0.09, 0.52, tyreExposure) * smoothstep(0.72, 0.96, wall);
        vec3 radial = normalize(tyreRadial + vec3(1e-7));
        normal = normalize(mix(normal, radial, 0.58 * rollBlur));`,
      );
  };
}

/**
 * A smooth sleeve over the tread that fades in as the wheel spins up. Repeating
 * tread blocks alias at display frame rates: when a block moves about one pitch
 * per frame, the tread appears to crawl even though the rim is turning fast. A
 * real camera smears the blocks into a band. The sleeve is round, so it shows no
 * rotation of its own and the rim still shows the true wheel speed.
 */
export class TyreBlur {
  readonly mesh: T.Mesh<T.LatheGeometry, T.MeshStandardMaterial>;
  private readonly rubber = new T.Color();

  constructor(wheel: T.BufferGeometry, fit: WheelFit, radius: number, rubberSlot: number) {
    const p = wheel.getAttribute('position');
    const slot = wheel.getAttribute('materialSlot');
    const colour = wheel.getAttribute('color');
    // Rubber above the middle of the sidewall: the tread and its shoulder blocks.
    const floor = fit.bead + 0.45 * (radius - fit.bead);
    const points: [number, number][] = [];
    let n = 0;
    for (let i = 0; i < p.count; i++) {
      if (slot.getX(i) !== rubberSlot) continue;
      const r = Math.hypot(p.getY(i), p.getZ(i));
      if (r < floor) continue;
      points.push([p.getX(i), r]);
      this.rubber.r += colour.getX(i);
      this.rubber.g += colour.getY(i);
      this.rubber.b += colour.getZ(i);
      n++;
    }
    this.rubber.multiplyScalar(1 / n);
    // Upper convex hull in (x, radius): the outline the spinning blocks sweep.
    points.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const hull: [number, number][] = [];
    for (let i = points.length - 1; i >= 0; i--) {
      const q = points[i];
      while (hull.length > 1) {
        const [a, b] = [hull[hull.length - 2], hull[hull.length - 1]];
        if ((b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0]) > 0) break;
        hull.pop();
      }
      hull.push(q);
    }
    hull.reverse();
    const [left, right] = [hull[0][0], hull[hull.length - 1][0]];
    const mid = (left + right) / 2,
      half = (right - left) / 2;
    // Stand clear of the blocks so they never poke through, and run the
    // sides down to the middle of the sidewall.
    const outline = [
      [left, floor] as [number, number],
      ...hull,
      [right, floor] as [number, number],
    ].map(([x, r]) => new T.Vector2(r + 0.006, x + 0.006 * Math.sign(x - mid) * Math.min(1, Math.abs(x - mid) / half)));
    // Lathe height becomes the axle (x) once turned. Listed from the inner side,
    // the faces and normals point outward.
    const geometry = new T.LatheGeometry(outline, 72);
    geometry.rotateZ(-Math.PI / 2);
    const material = new T.MeshStandardMaterial({
      color: this.rubber,
      roughness: 0.96,
      transparent: true,
      depthWrite: false,
      opacity: 0,
    });
    // Smeared blocks leave fine rings of lighter and darker rubber, as in a
    // photo of a spinning tyre, rather than a slick surface.
    material.onBeforeCompile = (shader) => {
      shader.vertexShader =
        'varying vec3 sleevePoint;\n' +
        shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nsleevePoint = position;');
      shader.fragmentShader =
        'varying vec3 sleevePoint;\nfloat sleeveHash(float n) { return fract(sin(n) * 43758.5453); }\n' +
        shader.fragmentShader.replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          float ring = length(sleevePoint.yz) * 160. + abs(sleevePoint.x) * 90.;
          float cell = floor(ring);
          float streak = mix(sleeveHash(cell), sleeveHash(cell + 1.), smoothstep(0., 1., fract(ring)));
          diffuseColor.rgb *= 0.62 + 0.42 * streak;`,
        );
    };
    this.mesh = new T.Mesh(geometry, material);
    this.mesh.name = 'tyre blur';
    this.mesh.visible = false;
    // Draw before every water surface. Drawn later, the sleeve would cover the water above it.
    this.mesh.renderOrder = -0.5;
  }

  /** `exposure`: radians the wheel turns in 1/40 s. */
  set(exposure: number, shown: boolean): void {
    const k = Math.min(1, Math.max(0, (exposure - 0.05) / 0.15));
    const opacity = 0.94 * k * k * (3 - 2 * k);
    this.mesh.material.opacity = opacity;
    // Once it reads as solid, it hides the water behind it like the tyre does.
    this.mesh.material.depthWrite = opacity > 0.5;
    this.mesh.visible = shown && opacity > 0.01;
  }

  /** Follow the tyre's caked mud. */
  dirty(soil: T.Color, amount: number): void {
    this.mesh.material.color.copy(this.rubber).lerp(soil, amount);
  }
}
