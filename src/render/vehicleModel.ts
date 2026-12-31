import { BodyDamage } from './bodyDamage';
import { splitPanels } from './damagePanels';
import { shareVertices } from './shareVertices';
import { finishFj40 } from './fj40Finish';
import * as THREE from 'three';
import type { VehicleTuning } from '../data/vehicle';
import type { Vehicle } from '../sim/vehicle/vehicle';
import { followBody } from './followBody';
import type { TyreFault, VehicleCondition } from '../sim/vehicle/condition';
import { rimRadius } from '../data/rims';
import { flapTyre, splitWheel, type WheelParts } from './looseTyre';
import { hash2 } from '../sim/world/rng';
import { pal } from './colors';
import { patchFog } from './fog';
import { BodyZone, groupVehicleMaterials, VehicleMaterial as M } from './vehicleGeometry';
import { vehicleLooks, type VehicleLook } from './vehicleLooks';
import { PaintJob } from './paintJob';
import { StowedPlace } from './stowedBoards';
import { blurTread, TyreBlur } from './tyreMotion';
import { wheelBack, withBrake } from './wheelBack';
import { vehicles } from '../data/vehicles';
import { VehicleSuspension } from './vehicleSuspension';
import { VehicleInstruments } from './vehicleInstruments';
import { HeadlightBeams } from './headlights';
import { headlightTuning } from '../data/headlights';
export { BodyZone } from './vehicleGeometry';

/** Wheel points closer to the axle than this (m) are the rim and hub, which a flat tyre doesn't change. */
const RIM_RADIUS = 0.235;

/** How one tyre stands, for drawing it. */
export interface TyrePose {
  fault: TyreFault;
  /** Air left (0..1), and how far its corner is down (m). */
  air: number;
  drop: number;
  /** How close a loose one is to coming off (0..1), and the wheel's speed (rad/s). */
  loose: number;
  turnRate: number;
}

/** A detailed vehicle (its look picked by the tuning's id), driven by the simulation. */
export class VehicleModel {
  private finish?: ReturnType<typeof finishFj40>;
  private readonly exposures = Array.from({ length: 4 }, () => new THREE.Uniform(0));
  /** Smooth sleeves over each spinning tread. */
  readonly tyreBlurs: TyreBlur[] = [];
  useReflections(cube: THREE.Texture): void {
    this.finish = finishFj40(this, cube);
    // The detailed FJ40 finish replaces each road tyre material.
    this.wheels.forEach(({ mesh }, i) => {
      blurTread(
        (mesh.material as THREE.Material[])[M.Rubber],
        this.wheelGeo.userData.wheelFit,
        this.tuning.wheelRadius,
        this.exposures[i],
      );
    });
  }
  readonly root = new THREE.Group();
  readonly bodyGroup = new THREE.Group();
  readonly body: THREE.Mesh;
  readonly rackPlanks = new THREE.Group();
  /** The two stowed places, each holding two of the four boards (v2.51: shown one at a time). */
  readonly stowed: StowedPlace[] = [];
  readonly wheels: { pivot: THREE.Group; spin: THREE.Group; mesh: THREE.Mesh; turned: boolean }[] = [];
  readonly bodyMaterial: THREE.MeshPhysicalMaterial;
  readonly suspension: VehicleSuspension;
  readonly instruments: VehicleInstruments;
  private readonly rearLampMaterial: THREE.MeshStandardMaterial;
  private readonly headLampMaterial: THREE.MeshStandardMaterial;
  /** Needles, plates and small lenses: they light up with the headlights. */
  private readonly panelMaterial: THREE.MeshStandardMaterial;
  /** The dials' markings: lit with the headlights, each in its own colour. */
  private readonly dialMarksMaterial: THREE.MeshStandardMaterial;
  private readonly roofLampMaterial: THREE.MeshStandardMaterial;
  /** The lamps' light on the ground, made the first time it is dark (setBeams). */
  private beamLights: HeadlightBeams | null = null;
  private readonly lamps: VehicleLook['lamps'];
  private readonly frontZ: number;
  private readonly glass: THREE.MeshPhysicalMaterial;
  private readonly wheelGeo: THREE.BufferGeometry;
  private readonly damage: BodyDamage;
  private readonly baseCol: Float32Array;
  private readonly wheelBaseCol: Float32Array;
  private readonly wheelOrder: THREE.BufferAttribute;
  private readonly dirtWeight: Float32Array;
  private lastDirtKey = '';
  private readonly paintJob: PaintJob | null;
  /** Each wheel's own copy of the wheel, squashed at the bottom while its tyre is down (made when first needed). */
  private readonly flatWheels: (THREE.BufferGeometry | null)[] = [null, null, null, null];
  /** The wheel in pieces, and each loose tyre and bare rim (made when first needed). */
  private wheelParts: WheelParts | null = null;
  private readonly looseTyres: ({
    tyre: THREE.Mesh;
    liner: THREE.Mesh;
    barrel: THREE.Mesh;
    phase: number;
  } | null)[] = [null, null, null, null];

  /**
   * `beams`: it's dark enough for the headlights to light the ground (dusk and night).
   * `colour`: a hex colour to paint it. Null is its own colour, ready for `repaint`. Leave it
   * out for a vehicle that will only ever be its own colour.
   */
  constructor(
    private readonly tuning: VehicleTuning,
    beams = false,
    colour?: string | null,
  ) {
    const look = vehicleLooks[tuning.id];
    this.root.name = look.name;
    const paint = new THREE.MeshPhysicalMaterial({ vertexColors: true, ...look.paint });
    this.paintJob = colour === undefined ? null : new PaintJob(tuning.id, colour);
    const finish = () => look.finish?.(paint);
    if (this.paintJob) this.paintJob.inColour(finish);
    else finish();
    this.bodyMaterial = patchFog(paint, look.finish ? look.name : '');
    const glass = patchFog(
      new THREE.MeshPhysicalMaterial({
        vertexColors: true,
        roughness: 0.09,
        metalness: 0.16,
        clearcoat: 1,
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    );
    glass.forceSinglePass = true;
    this.glass = glass;
    this.rearLampMaterial = patchFog(
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.25,
        emissive: '#AB291A',
        emissiveIntensity: 0.13,
      }),
    );
    const lampLens = () =>
      patchFog(
        new THREE.MeshStandardMaterial({
          vertexColors: true,
          roughness: 0.2,
          metalness: 0.08,
          emissive: '#D9CE9F',
          emissiveIntensity: headlightTuning.lensGlow.off,
        }),
      );
    this.headLampMaterial = lampLens();
    this.roofLampMaterial = lampLens();
    this.panelMaterial = lampLens();
    this.dialMarksMaterial = dialMarks();
    // These trucks share the paint texture with their backlit instrument faces.
    if (
      ['shortie', 'willys', 'rangie', 'bronco', 'bigbronco', 'f150', 'prado', 'xlt', 'sooty80'].includes(
        tuning.id,
      )
    )
      this.dialMarksMaterial.map = this.dialMarksMaterial.emissiveMap = paint.map;
    // The Rodeo's headlamp glass is drawn on the same sheet.
    if (tuning.id === 'rodeo') this.headLampMaterial.map = this.headLampMaterial.emissiveMap = paint.map;
    const materials: THREE.Material[] = [
      this.bodyMaterial,
      patchFog(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.36, metalness: 0.72 })),
      glass,
      patchFog(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.98 })),
      this.panelMaterial,
      this.rearLampMaterial,
      patchFog(
        new THREE.MeshStandardMaterial({
          vertexColors: true,
          roughness: 0.28,
          emissive: '#B76E19',
          emissiveIntensity: 0.1,
        }),
      ),
      patchFog(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 })),
      this.headLampMaterial,
      this.roofLampMaterial,
      this.dialMarksMaterial,
      patchFog(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.2, metalness: 0.8 })),
    ];
    // Every wheel is drawn with its nuts and hub cap on the outer face (to +x) and its real
    // inner side in: the barrel, the back of the disc and, on the road wheels, the brake.
    const build = () => {
      const spare = wheelBack(look.wheel(tuning));
      return { spare, geometry: look.body(tuning, spare), wheel: withBrake(spare) };
    };
    const { spare, geometry, wheel } = this.paintJob ? this.paintJob.marked(build) : build();
    this.wheelGeo = wheel;
    const faceRadius = splitPanels(geometry);
    this.paintJob?.mask(geometry);
    this.paintJob?.mask(this.wheelGeo);
    this.body = new THREE.Mesh(geometry, materials);
    this.body.name = 'body-cabin-and-equipment';
    this.body.castShadow = true;
    this.body.receiveShadow = true;
    this.bodyGroup.add(this.body);
    this.root.add(this.bodyGroup);
    geometry.computeBoundingBox();
    this.lamps = look.lamps;
    this.frontZ = geometry.boundingBox!.min.z;
    this.damage = new BodyDamage(geometry, materials, this.lamps, faceRadius, tuning.willysStyle);
    if (beams) this.setBeams(true);
    const basePos = geometry.getAttribute('position').array;
    this.baseCol = Float32Array.from(geometry.getAttribute('color').array);
    this.dirtWeight = new Float32Array(basePos.length / 3);
    for (let i = 0; i < this.dirtWeight.length; i++) {
      const y = basePos[i * 3 + 1];
      const patch = hash2(Math.floor(basePos[i * 3] * 4), Math.floor(basePos[i * 3 + 2] * 4), 5);
      this.dirtWeight[i] = Math.min(1, Math.max(0.1, 1.15 - (y + 0.1) / 1.4) * (0.65 + 0.5 * patch));
    }
    for (let i = 0; i < 2; i++) {
      const mesh = new THREE.Mesh(look.plank(i), materials);
      mesh.castShadow = true;
      this.stowed.push(new StowedPlace(mesh));
      this.rackPlanks.add(mesh);
    }
    this.bodyGroup.add(this.rackPlanks);
    this.instruments = new VehicleInstruments(tuning, vehicles[tuning.id].cabin, materials);
    this.bodyGroup.add(this.instruments.group);
    groupVehicleMaterials(this.wheelGeo);
    this.wheelOrder = this.wheelGeo.index!.clone();
    shareVertices(this.wheelGeo);
    this.wheelBaseCol = Float32Array.from(this.wheelGeo.getAttribute('color').array);
    for (const wheel of tuning.wheels) {
      const pivot = new THREE.Group();
      const x = tuning.drawnWheels ? Math.sign(wheel.x) * tuning.drawnWheels.halfTrack : wheel.x;
      pivot.position.set(x, 0, wheel.z);
      const spin = new THREE.Group();
      const wheelMaterials = materials.slice();
      const rubber = patchFog(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.98 }));
      blurTread(rubber, spare.userData.wheelFit, tuning.wheelRadius, this.exposures[this.wheels.length]);
      wheelMaterials[M.Rubber] = rubber;
      const mesh = new THREE.Mesh(this.wheelGeo, wheelMaterials);
      mesh.castShadow = true;
      // The wheel is drawn outer face to +x: turn the left ones so theirs faces out too.
      const turned = x < 0;
      if (turned) mesh.rotation.y = Math.PI;
      const blur = new TyreBlur(this.wheelGeo, spare.userData.wheelFit, tuning.wheelRadius, M.Rubber);
      patchFog(blur.mesh.material, 'tyre-blur');
      mesh.add(blur.mesh);
      this.tyreBlurs.push(blur);
      spin.add(mesh);
      pivot.add(spin);
      this.root.add(pivot);
      this.wheels.push({ pivot, spin, mesh, turned });
    }
    this.suspension = new VehicleSuspension(tuning, materials, look.springs, look.suspension);
    this.poseWheels([0, 0, 0, 0]);
    this.root.add(this.suspension.group);
  }

  /** Call after moving any of the body's triangles to another material. */
  regroupBody(): void {
    this.damage.regroup();
  }

  /** Change the colour of a clean vehicle, as in the garage. Null is its own colour. */
  repaint(colour: string | null): void {
    if (!this.paintJob) return;
    this.paintJob.spray(colour);
    this.baseCol.set(this.body.geometry.getAttribute('color').array);
    this.wheelBaseCol.set(this.wheelGeo.getAttribute('color').array);
    this.damage.share();
    shareVertices(this.wheelGeo, this.wheelOrder);
    // Some signs are printed on the body colour, and the Army enamel looks for its own.
    const { finish } = vehicleLooks[this.tuning.id];
    if (!finish || !['jeep', 'willys', 'perentie'].includes(this.tuning.id)) return;
    const fresh = new THREE.MeshPhysicalMaterial();
    this.paintJob.inColour(() => finish(fresh));
    this.bodyMaterial.userData.coat?.copy(fresh.userData.coat);
    if (fresh.map) {
      const old = this.bodyMaterial.map;
      if (this.dialMarksMaterial.map === old)
        this.dialMarksMaterial.map = this.dialMarksMaterial.emissiveMap = fresh.map;
      this.bodyMaterial.map = fresh.map;
      old?.dispose();
    }
    fresh.dispose();
  }

  private dirtShader?: { levels: Float32Array; colour: THREE.Color };

  /** Bind each vertex to a dirt zone once, before the first render. On phones this
   * avoids walking and re-uploading the entire truck on a splash or a rinse. */
  useDirtShader(): void {
    if (this.dirtShader) return;
    const levels = new Float32Array(7),
      colour = new THREE.Color();
    this.dirtShader = { levels, colour };
    const body = this.body.geometry;
    const tags = body.getAttribute('tag');
    const pickup = new THREE.BufferAttribute(new Float32Array(tags.count * 2), 2);
    for (let i = 0; i < tags.count; i++) pickup.setXY(i, tags.getX(i), this.dirtWeight[i]);
    body.setAttribute('soilPickup', pickup);
    const tyres = new THREE.BufferAttribute(
      new Float32Array(this.wheelGeo.getAttribute('position').count * 2),
      2,
    );
    for (let i = 0; i < tyres.count; i++) tyres.setXY(i, 6, 1);
    this.wheelGeo.setAttribute('soilPickup', tyres);
    // The instruments, planks and springs share these materials. Their missing
    // vec2 attribute defaults to (0,0), so their original colours stay intact.
    const materials = new Set([this.body.material, ...this.wheels.map((w) => w.mesh.material)].flat());
    for (const mat of materials) {
      const before = mat.onBeforeCompile,
        key = mat.customProgramCacheKey();
      mat.customProgramCacheKey = () => key + '|zone-dirt';
      mat.onBeforeCompile = function (shader, renderer) {
        before.call(this, shader, renderer);
        shader.uniforms.soilLevels = { value: levels };
        shader.uniforms.soilColour = { value: colour };
        shader.vertexShader =
          'attribute vec2 soilPickup; uniform float soilLevels[7]; uniform vec3 soilColour;\n' +
          shader.vertexShader.replace(
            '#include <color_vertex>',
            `
            #include <color_vertex>
            #ifdef USE_COLOR
              float soilMix = min(.85, soilLevels[int(soilPickup.x)] * soilPickup.y);
              vColor.rgb = mix(vColor.rgb, soilColour, soilMix);
            #endif
          `,
          );
      };
    }
  }

  /** Blend in dirt and push in dents from the vehicle's condition (cheap when unchanged). With a
   * `budget` (ms), dents take a few frames to appear instead of holding one up. */
  applyCondition(c: VehicleCondition, budget?: number): void {
    const d = c.dirt;
    if (this.dirtShader) {
      const { colour, levels } = this.dirtShader;
      colour.copy(pal('dirtTrack')).lerp(pal('mud'), c.mudShare);
      const avg = (d.front + d.sides + d.rear) / 3;
      levels[BodyZone.Front] = d.front;
      levels[BodyZone.Sides] = d.sides;
      levels[BodyZone.Rear] = d.rear;
      levels[BodyZone.Roof] = d.sides * 0.25;
      levels[BodyZone.Trim] = avg * 0.8;
      levels[BodyZone.Glass] = avg * 0.45;
      levels[6] = Math.min(0.8, d.wheels * 0.8);
    } else this.applyDirt(c);
    const soil = pal('dirtTrack').clone().lerp(pal('mud'), c.mudShare);
    for (const blur of this.tyreBlurs) blur.dirty(soil, Math.min(0.8, d.wheels * 0.8));
    this.applyBodyDamage(c.dents, budget);
  }

  /** Other drivers share their damage separately from the wheel pose. */
  applyBodyDamage(dents: VehicleCondition['dents'], budget?: number): void {
    const before = this.damage.shown;
    this.damage.apply(dents, budget);
    if (this.damage.shown !== before) for (const place of this.stowed) place.settle(this.damage.shown);
    this.beams?.working(this.damage.head, this.damage.roof);
    this.glass.visible = !this.damage.cockpit.value || this.damage.cracked;
  }

  private applyDirt(c: VehicleCondition): void {
    const d = c.dirt;
    const dirtKey = [d.front, d.sides, d.rear, d.wheels, c.mudShare].map((x) => Math.round(x * 50)).join(',');
    if (dirtKey !== this.lastDirtKey) {
      this.lastDirtKey = dirtKey;
      const dirtCol = pal('dirtTrack').clone().lerp(pal('mud'), c.mudShare);
      const col = this.body.geometry.getAttribute('color') as THREE.BufferAttribute;
      const tags = this.body.geometry.getAttribute('tag') as THREE.BufferAttribute;
      const arr = col.array as Float32Array;
      const avg = (d.front + d.sides + d.rear) / 3;
      for (let i = 0; i < col.count; i++) {
        const tag = tags.getX(i);
        const level =
          tag === BodyZone.Front
            ? d.front
            : tag === BodyZone.Rear
              ? d.rear
              : tag === BodyZone.Roof
                ? d.sides * 0.25
                : tag === BodyZone.Glass
                  ? avg * 0.45
                  : tag === BodyZone.Trim
                    ? avg * 0.8
                    : d.sides;
        const k = Math.min(0.85, level * this.dirtWeight[i]);
        arr[i * 3] = this.baseCol[i * 3] + (dirtCol.r - this.baseCol[i * 3]) * k;
        arr[i * 3 + 1] = this.baseCol[i * 3 + 1] + (dirtCol.g - this.baseCol[i * 3 + 1]) * k;
        arr[i * 3 + 2] = this.baseCol[i * 3 + 2] + (dirtCol.b - this.baseCol[i * 3 + 2]) * k;
      }
      col.needsUpdate = true;
      const wcol = this.wheelGeo.getAttribute('color') as THREE.BufferAttribute;
      const warr = wcol.array as Float32Array;
      const kw = Math.min(0.8, d.wheels * 0.8);
      for (let i = 0; i < warr.length; i += 3) {
        warr[i] = this.wheelBaseCol[i] + (dirtCol.r - this.wheelBaseCol[i]) * kw;
        warr[i + 1] = this.wheelBaseCol[i + 1] + (dirtCol.g - this.wheelBaseCol[i + 1]) * kw;
        warr[i + 2] = this.wheelBaseCol[i + 2] + (dirtCol.b - this.wheelBaseCol[i + 2]) * kw;
      }
      wcol.needsUpdate = true;
    }
  }

  /**
   * Wheel `i`'s squashed copy for a tyre `drop` metres down (and `flat`, 0..1, out of air),
   * turned `angle` about its axle. The tyre is pressed flat `drop` above the bottom of the
   * round tyre, where the ground is, and the rubber pushed out of the way bulges sideways;
   * the rim is left as it is.
   */
  private squashWheel(i: number, angle: number, drop: number, flat: number): THREE.BufferGeometry {
    let geo = this.flatWheels[i];
    if (!geo) {
      geo = new THREE.BufferGeometry();
      for (const [name, attr] of Object.entries(this.wheelGeo.attributes))
        geo.setAttribute(name, name === 'position' ? attr.clone() : attr);
      geo.setIndex(this.wheelGeo.index);
      for (const g of this.wheelGeo.groups) geo.addGroup(g.start, g.count, g.materialIndex);
      this.wheelGeo.computeBoundingSphere();
      geo.boundingSphere = this.wheelGeo.boundingSphere!.clone();
      this.flatWheels[i] = geo;
    }
    const base = this.wheelGeo.getAttribute('position').array as Float32Array;
    const pos = geo.getAttribute('position') as THREE.BufferAttribute;
    const out = pos.array as Float32Array;
    const ground = -(this.tuning.wheelRadius - drop);
    const halfWidth = (this.tuning.drawnWheels?.width ?? this.tuning.wheelWidth) / 2;
    const [c, s] = [Math.cos(angle), Math.sin(angle)];
    for (let k = 0; k < out.length; k += 3) {
      const [x, y, z] = [base[k], base[k + 1], base[k + 2]];
      out[k] = x;
      out[k + 1] = y;
      out[k + 2] = z;
      // Height in the wheel's own (unspun) frame; the rim and hub stay round.
      if (y * y + z * z < RIM_RADIUS * RIM_RADIUS) continue;
      const h = y * c - z * s;
      const under = ground - h;
      if (under < -0.1) continue;
      const bulge =
        Math.min(0.07, 0.03 * flat * (1 - Math.max(0, -under) / 0.1) + 0.4 * Math.max(0, under)) *
        Math.min(1, Math.abs(x) / halfWidth);
      out[k] = x + Math.sign(x) * bulge;
      if (under <= 0) continue;
      // Pressed up to the ground, keeping a sliver of its order so faces don't fight.
      const lift = under * 0.88;
      out[k + 1] = y + lift * c;
      out[k + 2] = z - lift * s;
    }
    pos.needsUpdate = true;
    return geo;
  }

  private parts(): WheelParts {
    return (this.wheelParts ??= splitWheel(
      this.wheelGeo,
      this.tuning.wheelRadius,
      rimRadius[this.tuning.id],
    ));
  }

  /** Whether wheel `i` has lost its tyre. */
  isBare(i: number): boolean {
    const loose = this.looseTyres[i];
    return !!loose && loose.barrel.visible && !loose.tyre.visible;
  }

  /** The tyre that has come off wheel `i`, to lie on the ground, in the wheel's own frame. */
  lostTyre(i: number): THREE.Mesh {
    const own = this.wheels[i].mesh.material as THREE.Material[];
    const materials = own.map((from) => {
      const m = from.clone();
      // A copy leaves out the shader changes. With the same ones it needs no compiling.
      m.onBeforeCompile = from.onBeforeCompile;
      m.customProgramCacheKey = from.customProgramCacheKey;
      // Off the truck, so plants in front of it stay as they are.
      m.stencilWrite = false;
      return m;
    });
    const mesh = new THREE.Mesh(this.parts().tyre, materials);
    mesh.name = 'lost tyre';
    mesh.add(new THREE.Mesh(this.parts().liner, materials[M.Fabric]));
    return mesh;
  }

  /** Draw wheel `i` with its tyre sound, squashed, flapping loose or gone. */
  poseTyre(i: number, p: TyrePose, dt: number): void {
    const wheel = this.wheels[i];
    // A turned wheel's own z points the other way, so its axle angle is the other sign.
    const angle = wheel.turned ? -wheel.spin.rotation.x : wheel.spin.rotation.x;
    const off = p.fault === 'gone' || (p.fault === 'rim' && p.air < 0.5);
    let loose = this.looseTyres[i];
    if (loose) loose.tyre.visible = loose.barrel.visible = off;
    if (!off) {
      // A tyre going down squashes flat where it meets the ground and bulges out at the sides.
      wheel.mesh.geometry = p.drop > 0.004 ? this.squashWheel(i, angle, p.drop, 1 - p.air) : this.wheelGeo;
      return;
    }
    const parts = this.parts();
    if (!loose) {
      const geometry = new THREE.BufferGeometry();
      for (const [name, attribute] of Object.entries(parts.tyre.attributes))
        geometry.setAttribute(name, name === 'position' ? attribute.clone() : attribute);
      geometry.setIndex(parts.tyre.index);
      for (const g of parts.tyre.groups) geometry.addGroup(g.start, g.count, g.materialIndex);
      geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), this.tuning.wheelRadius * 1.5);
      const materials = wheel.mesh.material as THREE.Material[];
      loose = this.looseTyres[i] = {
        tyre: new THREE.Mesh(geometry, materials),
        liner: new THREE.Mesh(parts.liner.clone(), materials[M.Fabric]),
        barrel: new THREE.Mesh(parts.barrel, materials[M.Fabric]),
        phase: i * 1.7,
      };
      loose.liner.geometry.boundingSphere = geometry.boundingSphere;
      loose.tyre.add(loose.liner);
      wheel.mesh.add(loose.tyre, loose.barrel);
      for (const part of [loose.tyre, loose.liner, loose.barrel]) part.renderOrder = wheel.mesh.renderOrder;
    }
    wheel.mesh.geometry = parts.rim;
    loose.tyre.visible = p.fault === 'rim';
    if (!loose.tyre.visible) return;
    loose.phase += p.turnRate * dt * 0.37;
    const pace = Math.abs(p.turnRate) * this.tuning.wheelRadius;
    const flap = { angle, drop: p.drop, swing: Math.min(1, pace / 8), loose: p.loose, phase: loose.phase };
    for (const [mesh, points, base] of [
      [loose.tyre, parts, this.wheelGeo],
      [loose.liner, parts.lining, parts.liner],
    ] as const) {
      const position = mesh.geometry.getAttribute('position') as THREE.BufferAttribute;
      const from = base.getAttribute('position').array as Float32Array;
      flapTyre(points, parts.bead, from, position.array as Float32Array, this.tuning.wheelRadius, flap);
      position.needsUpdate = true;
    }
  }

  /** Free the GPU buffers and materials (when swapping to another vehicle). */
  dispose(): void {
    this.finish?.dispose();
    this.damage.dispose();
    for (const geo of this.flatWheels) geo?.dispose();
    this.wheelParts?.tyre.dispose();
    this.wheelParts?.rim.dispose();
    this.wheelParts?.liner.dispose();
    const materials = new Set<THREE.Material>();
    this.root.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      o.geometry.dispose();
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) materials.add(m);
    });
    for (const m of materials) m.dispose();
  }

  /** The lamps' light on the ground while it is dark (dusk and night), or null by day. */
  get beams(): HeadlightBeams | null {
    return this.beamLights?.group.parent === this.bodyGroup ? this.beamLights : null;
  }

  /**
   * Add the lamps' light on the ground (dusk and night) or take it away, on this same model
   * (v1.46: dusk used to build the whole car again). The two spot lights are only in the
   * scene while it is dark, so daylight frames don't light every pixel for lamps that are
   * off; the caller warms the shaders for them first (GameRenderer.showLights).
   */
  setBeams(on: boolean): HeadlightBeams | null {
    if (!on) {
      this.beamLights?.group.removeFromParent();
      return null;
    }
    this.beamLights ??= new HeadlightBeams(this.lamps, this.frontZ);
    this.beamLights.working(this.damage.head, this.damage.roof);
    this.bodyGroup.add(this.beamLights.group);
    return this.beamLights;
  }

  /** From the driver's seat the tinted glass would fill the view; leave the windows clear. */
  setCockpitView(on: boolean): void {
    if (this.tuning.willysStyle === 'down') return;
    this.damage.cockpit.value = on;
    this.glass.visible = !on || this.damage.cracked;
  }

  /**
   * Each carried board shows on the vehicle and goes when it is laid, one at a time (v2.51;
   * a pair at a time before): the second place empties first, its upper board first.
   */
  setPlanksOnRack(count: number): void {
    this.rackPlanks.visible = count > 0;
    this.stowed.forEach((place, index) => {
      const n = Math.min(2, Math.max(0, count - 2 * index)) as 0 | 1 | 2;
      if (n !== place.boards || n > 0 !== place.mesh.visible) place.show(n);
    });
  }

  /** Fixed-length beams carry both hubs and tyre camber; steering turns inside that frame. */
  poseWheels(heights: readonly number[], steering?: readonly number[]): void {
    this.suspension.update(heights);
    for (let i = 0; i < this.wheels.length; i++) {
      const pivot = this.wheels[i].pivot;
      pivot.position.copy(this.suspension.hubs[i]);
      pivot.rotation.set(0, -(steering?.[i] ?? 0), this.suspension.rolls[i], 'ZYX');
    }
  }

  turnWheel(i: number, angle: number, radiansPerSecond: number): void {
    this.wheels[i].spin.rotation.x = -angle;
    // Fixed 1/40 s exposure independent of display frame rate.
    this.exposures[i].value = Math.min(1.8, Math.abs(radiansPerSecond) / 40);
    // A squashed tyre no longer matches the round sleeve.
    this.tyreBlurs[i].set(this.exposures[i].value, this.wheels[i].mesh.geometry === this.wheelGeo);
  }

  update(v: Vehicle, alpha: number, dt: number): void {
    this.finish?.update(v, dt);
    followBody(this.root, v, alpha);
    const t = this.tuning;
    this.poseWheels(
      v.wheels.map((w, i) => t.wheels[i].y - THREE.MathUtils.lerp(w.prevDrawn, w.drawn, alpha)),
      v.wheels.map((w) => w.steer),
    );
    for (let i = 0; i < 4; i++) {
      const w = v.wheels[i];
      const c = v.condition;
      this.turnWheel(i, w.rotation, dt > 0 ? w.turnRate : 0);
      this.poseTyre(
        i,
        {
          fault: c.tyreFault[i],
          air: c.tyres[i],
          drop: v.tyreDown[i],
          loose: c.loose[i],
          turnRate: w.turnRate,
        },
        dt,
      );
    }
    this.instruments.update(v, dt);
    // Torque reaction: the body rocks on its springs with a lumpy idle.
    this.bodyGroup.rotation.z = this.instruments.lope.rock;
    const H = headlightTuning;
    const lit = v.lights !== 'off';
    const braking = v.brake > 0.1;
    this.rearLampMaterial.emissiveIntensity = braking
      ? lit
        ? H.tailGlow.brakeWithLights
        : H.tailGlow.brake
      : lit
        ? H.tailGlow.on
        : H.tailGlow.off;
    this.headLampMaterial.emissiveIntensity = H.lensGlow[v.lights];
    this.panelMaterial.emissiveIntensity = lit ? H.panelGlow.on : H.panelGlow.off;
    this.dialMarksMaterial.emissiveIntensity = lit ? H.dialGlow.on : H.dialGlow.off;
    this.roofLampMaterial.emissiveIntensity = v.lights === 'high' ? H.roofLensGlow.on : H.roofLensGlow.off;
    this.beams?.set(v.lights);
  }
}

/** Dial markings glow in their own colour (ivory, or red at the redline) when lit. */
function dialMarks(): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.4,
    emissive: '#FFFFFF',
    emissiveIntensity: 0,
  });
  m.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      '#include <emissivemap_fragment>\n  totalEmissiveRadiance *= vColor.rgb;',
    );
  };
  return patchFog(m, 'dial-marks');
}
