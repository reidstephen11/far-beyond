import * as T from 'three';
import { MeshBuilder } from '../src/render/lowpoly.ts';
import { drawBoard } from '../src/render/boards.ts';
import { boardKindOf, boardKinds } from '../src/data/tools.ts';
import { Groups, groups } from '../src/sim/physics.ts';
import { SurfaceId } from '../src/data/surfaces.ts';
import { boardCollider } from '../src/sim/tools/planks.ts';
import { seatMaxtrax } from './maxtrax.js';
import { ground as height } from '../crossing/drive.js';

// Sample the actual wheel surface, including sandstone, but skip tree trunks,
// other boards and vehicles. Only the moulded boards give under load.
function layBoards(kit, v, physics) {
  const top = v.body.translation().y + 2;
  const mask = groups(Groups.DYNAMIC, Groups.TERRAIN | Groups.STATIC);
  const ray = new physics.R.Ray({ x: 0, y: top, z: 0 }, { x: 0, y: -1, z: 0 });
  const solid = (col) => physics.colliderSurface.get(col.handle) !== SurfaceId.Wood;
  const probe = (x, z) => {
    ray.origin.x = x;
    ray.origin.z = z;
    const hit = physics.world.castRay(ray, 12, true, undefined, mask, undefined, undefined, solid);
    return hit ? top - hit.timeOfImpact : height(x, -z);
  };
  kit.place(v, physics, probe, (pose, board) => {
    if (board === boardKinds.maxtrax) return seatMaxtrax(v, pose, board, probe);
    const { x, z, yaw, pitch } = pose;
    const half = board.width / 2;
    // Match the cross slope as well as the climb. The local +X axis points
    // across the board and +Z along it, even when reversing.
    const side = half * Math.cos(yaw),
      back = -half * Math.sin(yaw);
    const cross = (probe(x + side, z + back) - probe(x - side, z - back)) / board.width;
    const roll = Math.atan(Math.max(-0.8, Math.min(0.8, cross)) * Math.cos(pitch));
    const rotation = new T.Quaternion().setFromEuler(new T.Euler(-pitch, yaw, roll, 'YXZ'));
    // Find the lowest position that clears the high points under the board.
    // A few millimetres of bite keep the teeth bedded into the track.
    const p = new T.Vector3();
    let y = -Infinity;
    for (let i = -4; i <= 4; i++)
      for (const u of [-half, 0, half]) {
        p.set(u, -board.thickness / 2, (i * board.length) / 8).applyQuaternion(rotation);
        y = Math.max(y, probe(x + p.x, z + p.z) - p.y);
      }
    return { y: y - 0.006, rotation };
  });
}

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
    // Bogged again in the salt just past the boards, the driver walks back for them.
    if (kit.placed.length && v.env.crust && v.wheels.some((w) => w.bog > 0.5)) {
      kit.recall(physics);
      return 'Walked back for the boards';
    }
    return kit.placed.length ? 'Drive within 4 m to collect' : 'All boards on board';
  }
  if (!kit.carried) return 'Collect the boards first';
  kit.setBehind(key === 'behind');
  layBoards(kit, v, physics);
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
    // Use the same planted board positions for every truck in the room.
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
            boardCollider(physics.R, size)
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
