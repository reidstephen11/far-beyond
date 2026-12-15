import * as T from 'three';
import { MeshBuilder } from '../src/render/lowpoly.ts';
import { drawBoard } from '../src/render/boards.ts';
import { boardKindOf, boardKinds } from '../src/data/tools.ts';
import { Groups, groups } from '../src/sim/physics.ts';
import { SurfaceId } from '../src/data/surfaces.ts';
import { height } from './route.js';

export function recovery(c, key) {
  const {
    vehicle: v,
    physics,
    tools: { planks: kit },
  } = c;
  if (Math.abs(v.speed) > 0.45) return 'Stop before handling boards';
  if (key === 'collect') {
    const n = kit.pickUp(v, physics);
    if (n) return n + ' picked up · ' + kit.carried + ' on board';
    if (kit.canRecall(v)) {
      kit.recall(physics);
      return 'Boards recovered';
    }
    return kit.placed.length ? 'Drive within 4 m to collect' : 'All boards on board';
  }
  if (!kit.carried) return 'Collect the boards first';
  kit.setBehind(key === 'behind');
  kit.place(v, physics, (x, z) => height(x, -z));
  return kit.behind ? 'Reverse onto the boards' : 'Drive onto the boards';
}
export function targets(c) {
  const v = c.vehicle,
    m = v.tuning.winchMount,
    p = v.localToWorld(m.x, m.y, m.z),
    f = v.forward();
  return c.anchors
    .flatMap((anchor) => {
      const dx = anchor.point.x - p.x,
        dz = anchor.point.z - p.z;
      if (Math.abs(dz) > 31 || Math.abs(dx) > 31) return [];
      const d = Math.hypot(dx, dz, anchor.point.y - p.y);
      if (d > 29.65 || d < 1.2 || dx * f.x + dz * f.z < 0) return [];
      const side = -dx * f.z + dz * f.x;
      return [
        {
          anchor,
          d,
          label:
            anchor.label + ' · ' + Math.round(d) + ' m ' + (Math.abs(side) < 1 ? '↑' : side > 0 ? '↗' : '↖'),
        },
      ];
    })
    .sort((a, b) => Number(b.anchor.kind === 'vehicle') - Number(a.anchor.kind === 'vehicle') || a.d - b.d);
}

const geometries = new Map(),
  material = new T.MeshLambertMaterial({ vertexColors: true });
export function boards(scene, id) {
  const kind = boardKindOf(id),
    size = boardKinds[kind];
  if (!geometries.has(kind)) {
    const b = new MeshBuilder();
    drawBoard(b, kind);
    geometries.set(kind, b.build());
  }
  const meshes = Array.from({ length: 4 }, () => {
    const m = new T.Mesh(geometries.get(kind), material);
    m.visible = false;
    m.receiveShadow = true;
    scene.add(m);
    return m;
  });
  let world;
  const shapes = [];
  return {
    local(kit) {
      meshes.forEach((m, i) => {
        const board = kit.placed[i];
        m.visible = !!board;
        if (board) {
          m.position.copy(board.body.translation());
          m.quaternion.copy(board.body.rotation());
        }
      });
    },
    // Only the owner simulates moving boards. Other trucks can drive over their latest poses.
    receive(physics, poses) {
      if (physics.world !== world) {
        world = physics.world;
        shapes.length = 0;
      }
      meshes.forEach((m, i) => {
        const a = poses[i];
        m.visible = Array.isArray(a) && a.length === 7 && a.every(Number.isFinite);
        if (!m.visible) {
          if (shapes[i]) {
            physics.colliderSurface.delete(shapes[i].handle);
            world.removeCollider(shapes[i], true);
            shapes[i] = null;
          }
          return;
        }
        m.position.fromArray(a);
        m.quaternion.fromArray(a, 3).normalize();
        if (!shapes[i]) {
          shapes[i] = world.createCollider(
            physics.R.ColliderDesc.cuboid(size.colliderWidth / 2, size.thickness / 2, size.length / 2)
              .setCollisionGroups(groups(Groups.DYNAMIC, 0xffff))
              .setFriction(size.friction),
          );
          physics.colliderSurface.set(shapes[i].handle, SurfaceId.Board);
        }
        shapes[i].setTranslation(m.position);
        shapes[i].setRotation(m.quaternion);
      });
    },
    remove(physics) {
      this.receive(physics, []);
      scene.remove(...meshes);
    },
  };
}
export function pack(kit) {
  return kit.placed.map(({ body }) => {
    const p = body.translation(),
      q = body.rotation();
    return [p.x, p.y, p.z, q.x, q.y, q.z, q.w].map((n) => Math.round(n * 1000) / 1000);
  });
}
