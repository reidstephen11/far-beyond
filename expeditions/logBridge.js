import * as T from 'three';
import { expedition as route } from './route.js';
import { stream } from '../crossing/fracture.js';

const { abs, sin, cos, min, max, PI, floor } = Math;
const tau = PI * 2;
const smooth = (a, b, v) => {
  const t = min(1, max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

function paint(n, draw) {
  const a = document.createElement('canvas');
  a.width = a.height = n;
  draw(a.getContext('2d'), n);
  const map = new T.CanvasTexture(a);
  map.colorSpace = T.SRGBColorSpace;
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.anisotropy = 8;
  return map;
}

// Bleached timber: fine grain along the log, long drying cracks and a few
// knots. Every stroke is repeated across the edges so the tile has no seam.
function weathered(relief) {
  return paint(512, (ctx, n) => {
    const rnd = stream(4187);
    ctx.fillStyle = relief ? '#a0a0a0' : '#b9b2a6';
    ctx.fillRect(0, 0, n, n);
    ctx.lineCap = 'round';
    const stroke = (x, y, length, width, colour) => {
      const lean = (rnd() - 0.5) * 9,
        bow = (rnd() - 0.5) * 7;
      ctx.strokeStyle = colour;
      ctx.lineWidth = width;
      for (const dx of [-n, 0, n])
        for (const dy of [-n, 0, n]) {
          ctx.beginPath();
          ctx.moveTo(x + dx, y + dy);
          ctx.quadraticCurveTo(x + dx + bow, y + dy + length / 2, x + dx + lean, y + dy + length);
          ctx.stroke();
        }
    };
    const tones = relief
      ? ['#8a8a8a55', '#c0c0c055', '#77777755', '#b0b0b055']
      : ['#8d827555', '#d8d2c755', '#74685a44', '#a5947d55'];
    for (let i = 0; i < 1500; i++)
      stroke(rnd() * n, rnd() * n, 40 + rnd() * 240, 0.6 + 3 * rnd() ** 2, tones[i % 4]);
    for (let i = 0; i < 46; i++) {
      const x = rnd() * n,
        y = rnd() * n,
        length = 70 + rnd() * 300,
        width = 1 + 2.6 * rnd() ** 2;
      // A crack has a worn, paler lip on one side.
      stroke(x + width, y, length, width, relief ? '#d4d4d488' : '#dcd6ca66');
      stroke(x, y, length, width, relief ? '#141414dd' : '#2f2821cc');
    }
    for (let i = 0; i < 2; i++) {
      const x = 30 + rnd() * (n - 60),
        y = 40 + rnd() * (n - 80),
        r = 5 + rnd() * 7;
      for (let ring = 4; ring >= 0; ring--) {
        ctx.fillStyle = relief
          ? ['#333', '#888', '#777', '#aaa', '#999'][ring]
          : ['#33291f', '#6d5b49', '#8a7863', '#75654f', '#a0927e'][ring];
        ctx.beginPath();
        ctx.ellipse(x, y, r * (0.3 + ring * 0.2), r * (0.45 + ring * 0.42), 0.1, 0, tau);
        ctx.fill();
      }
    }
  });
}

// Growth rings and drying splits on a sawn end.
function endGrain() {
  return paint(256, (ctx, n) => {
    const rnd = stream(911),
      c = n / 2;
    ctx.fillStyle = '#a08c72';
    ctx.fillRect(0, 0, n, n);
    for (let r = 4; r < c * 1.1; r += 3 + rnd() * 4) {
      ctx.strokeStyle = ['#6d584088', '#c4b19566', '#57452f77'][floor(rnd() * 3)];
      ctx.lineWidth = 1 + rnd() * 2;
      ctx.beginPath();
      for (let k = 0; k <= 40; k++) {
        const a = (k / 40) * tau,
          q = r * (1 + 0.05 * sin(2 * a + 0.6) + 0.03 * sin(5 * a));
        ctx.lineTo(c + 5 + q * cos(a), c - 3 + q * sin(a));
      }
      ctx.stroke();
    }
    for (let i = 0; i < 13; i++) {
      const a = rnd() * tau,
        r = c * (0.35 + 0.7 * rnd());
      ctx.fillStyle = '#251c14dd';
      ctx.beginPath();
      ctx.moveTo(c + 5, c - 3);
      ctx.lineTo(c + r * cos(a), c + r * sin(a));
      ctx.lineTo(c + r * 0.96 * cos(a + 0.05), c + r * 0.96 * sin(a + 0.05));
      ctx.fill();
    }
  });
}

/** Collects rough logs into one surface, with the cut ends as a second material. */
function timberYard() {
  const pos = [],
    normal = [],
    uv = [],
    rgb = [],
    sides = [],
    ends = [];
  const col = new T.Color(),
    p = new T.Vector3(),
    q = new T.Vector3(),
    across = new T.Vector3(),
    up = new T.Vector3(),
    along = new T.Vector3();
  const rnd = stream(2903);
  function vertex(v, u, w, c) {
    pos.push(v.x, v.y, v.z);
    normal.push(0, 0, 0);
    uv.push(u, w);
    rgb.push(c.r, c.g, c.b);
    return pos.length / 3 - 1;
  }
  /**
   * A tapering, slightly crooked log between two points. `crown(t)` holds its
   * highest point to a height, so a log in the deck never leaves its collider.
   */
  function log(
    a,
    b,
    radius,
    { sidesOf = 12, crown, wander = 0.02, colour, tint, broken = [0, 0], lump = 0.05, hollow = false },
  ) {
    const length = a.distanceTo(b),
      rings = max(2, Math.ceil(length / 0.55)),
      flip = rnd() < 0.5,
      taper = 0.06 + 0.1 * rnd(),
      phase = [rnd() * tau, rnd() * tau, rnd() * tau, rnd() * tau],
      turn = rnd(),
      shift = rnd() * 7;
    along.subVectors(b, a).normalize();
    across.set(0, 1, 0).cross(along);
    if (across.lengthSq() < 0.01) across.set(1, 0, 0);
    across.normalize();
    up.crossVectors(along, across).normalize();
    // Splinters run out from a broken end. A sawn end is cut slightly askew.
    const jag = [0, 1].map((end) =>
      Array.from({ length: sidesOf }, (_, j) =>
        broken[end] ? 0.2 * rnd() ** 2 - 0.05 : 0.02 * sin((j / sidesOf) * tau + phase[end]),
      ),
    );
    const first = pos.length / 3;
    const middles = [];
    for (let i = 0; i <= rings; i++) {
      const t = i / rings,
        size = radius * (1 + taper * (flip ? t - 0.5 : 0.5 - t) + 0.03 * sin(7 * t + phase[0]));
      const drift =
          wander * (sin(3.1 * t * length * 0.4 + phase[1]) + 0.5 * sin(1.9 * t * length + phase[2])) * 0.67,
        ring = [];
      for (let j = 0; j <= sidesOf; j++) {
        const k = j % sidesOf,
          angle = (k / sidesOf) * tau;
        const r =
          size *
          (1 + lump * (sin(2 * angle + phase[1] + t) + 0.6 * sin(3 * angle + phase[2] + 2.3 * t * length)));
        const out = i === 0 ? -jag[0][k] : i === rings ? jag[1][k] : 0;
        ring.push(
          new T.Vector3()
            .lerpVectors(a, b, t)
            .addScaledVector(across, r * cos(angle) + drift)
            .addScaledVector(up, r * sin(angle))
            .addScaledVector(along, out),
        );
      }
      if (crown) {
        // Shallow dips only: the tyre runs on the flat collider above them.
        const dip = 0.004 + 0.005 * (1 + sin(5 * t * length + phase[3]));
        const lift = crown(t) - dip - max(...ring.map((v) => v.y));
        for (const v of ring) v.y += lift;
      }
      middles.push(
        ring
          .slice(0, sidesOf)
          .reduce((m, v) => m.add(v), new T.Vector3())
          .divideScalar(sidesOf),
      );
      for (const [j, v] of ring.entries()) {
        col.copy(colour);
        // Hollows and undersides stay darker than the bleached top.
        col.multiplyScalar(0.9 + 0.13 * sin(2.7 * t * length + phase[2] + 2 * sin((j / sidesOf) * tau)));
        tint?.(col, v, middles[i]);
        vertex(v, turn + (j / sidesOf) * max(1, Math.round(radius * 7)), shift + (t * length) / 2.7, col);
      }
    }
    const stride = sidesOf + 1;
    for (let i = 0; i < rings; i++)
      for (let j = 0; j < sidesOf; j++) {
        const k = first + i * stride + j;
        sides.push(k, k + 1, k + stride, k + 1, k + stride + 1, k + stride);
      }
    for (const end of [0, 1]) {
      const row = first + (end ? rings * stride : 0);
      col
        .copy(colour)
        .lerp(new T.Color(0xa88b68), broken[end] ? 0.45 : 0.1)
        .multiplyScalar(broken[end] ? 0.8 : 0.92);
      p.copy(middles[end ? rings : 0]).addScaledVector(along, (end ? -1 : 1) * (broken[end] ? 0.09 : 0.004));
      if (hollow && !end) {
        // Termites and rot leave a thin shell around a dark pipe.
        const pipe = col.clone().multiplyScalar(0.16);
        const rings3 = [
          [1, 0, col],
          [0.74, 0, col],
          [0.66, 0.5, pipe],
          [0.2, 1.3, pipe],
        ].map(([scale, inward, shade]) =>
          Array.from({ length: sidesOf + 1 }, (_, j) => {
            q.fromArray(pos, (row + j) * 3)
              .sub(middles[0])
              .multiplyScalar(scale)
              .add(middles[0]);
            q.addScaledVector(along, inward);
            const angle = (j / sidesOf) * tau;
            return vertex(q, 0.5 + 0.48 * scale * cos(angle), 0.5 + 0.48 * scale * sin(angle), shade);
          }),
        );
        for (let i = 0; i < 3; i++)
          for (let j = 0; j < sidesOf; j++) {
            const [m, n] = [rings3[i], rings3[i + 1]];
            ends.push(m[j], n[j], m[j + 1], m[j + 1], n[j], n[j + 1]);
          }
        continue;
      }
      const hub = vertex(p, 0.5, 0.5, col);
      const rim = [];
      for (let j = 0; j <= sidesOf; j++) {
        const angle = (j / sidesOf) * tau;
        q.fromArray(pos, (row + j) * 3);
        rim.push(vertex(q, 0.5 + 0.48 * cos(angle), 0.5 + 0.48 * sin(angle), col));
      }
      for (let j = 0; j < sidesOf; j++)
        ends.push(...(end ? [hub, rim[j], rim[j + 1]] : [hub, rim[j + 1], rim[j]]));
    }
  }
  function mesh() {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new T.Float32BufferAttribute(normal, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    g.setAttribute('color', new T.Float32BufferAttribute(rgb, 3));
    g.setIndex([...sides, ...ends]);
    g.addGroup(0, sides.length, 0);
    g.addGroup(sides.length, ends.length, 1);
    g.computeVertexNormals();
    const relief = weathered(true);
    relief.colorSpace = T.NoColorSpace;
    const out = new T.Mesh(g, [
      new T.MeshLambertMaterial({
        map: weathered(false),
        bumpMap: relief,
        bumpScale: 2.2,
        vertexColors: true,
      }),
      new T.MeshLambertMaterial({ map: endGrain(), vertexColors: true, side: T.DoubleSide }),
    ]);
    out.name = 'log bridge';
    out.castShadow = out.receiveShadow = true;
    return out;
  }
  return { log, mesh, rnd };
}

const greys = [0xd6d2ce, 0xaaa19a, 0xc4b6a6, 0x857d78, 0xe4e0da, 0xb5a596].map((c) => new T.Color(c));
const sand = new T.Color(0xe9c3a0),
  damp = new T.Color(0x3b3a2c),
  char = new T.Color(0x54443a);

function sandMap() {
  return paint(256, (ctx, n) => {
    const rnd = stream(733);
    ctx.fillStyle = '#e4ddd4';
    ctx.fillRect(0, 0, n, n);
    for (let i = 0; i < 5200; i++) {
      ctx.fillStyle = ['#cbbfae66', '#fffaf088', '#a8968255', '#7d685644'][i % 4];
      const r = 0.4 + 2.2 * rnd() ** 3;
      ctx.beginPath();
      ctx.ellipse(rnd() * n, rnd() * n, r, r * (0.6 + rnd()), rnd() * PI, 0, tau);
      ctx.fill();
    }
  });
}

/**
 * Draw the crossing after photos of the real one: loose bush logs laid along
 * the track, sand packed between them and drifted over their ends, a hollow log
 * down the left edge and fallen ones in the gully. `creeks.js` holds the solid
 * shapes, so every height and hole here comes from there.
 */
export function drawBridge(scene, { deck, frame, height, holeAt, fillTop }) {
  const { from, to, half } = route.bridge,
    centre = route.line(from),
    level = route.nearest(from).level;
  const { log, mesh, rnd } = timberYard();
  const at = (x, y, s) => new T.Vector3(x, y, -s);
  const pick = () => greys[floor(rnd() * greys.length)].clone().multiplyScalar(0.72 + 0.34 * rnd());

  // Tyres polish the crowns pale and leave sand in every hollow.
  const deckTint = (dark, phase) => (col, v, middle) => {
    const s = -v.z,
      rise = v.y - middle.y,
      top = smooth(-0.02, 0.14, rise),
      bank = max(1 - smooth(0, 3.4, s - from), 1 - smooth(0, 3.4, to - s));
    const strip = smooth(0.1, 0.5, sin(1.1 * s + phase) + 0.5 * sin(2.9 * s + 2 * phase) - 0.6 * top);
    col.lerp(char, dark * strip * 0.8);
    col.lerp(sand, (0.12 + 0.6 * bank) * (1 - 0.55 * top) + 0.12 * bank);
    col.multiplyScalar(0.36 + 0.64 * smooth(-0.02, 0.15, rise));
  };
  for (const piece of deck) {
    const lo = piece.s - piece.d / 2,
      hi = piece.s + piece.d / 2,
      r = piece.w / 2,
      crown = piece.y + r;
    // Uneven ends run on under the sand past both banks.
    const start = lo === from ? from - 0.2 - 1.3 * rnd() : lo,
      finish = hi === to ? to + 0.2 + 1.3 * rnd() : hi;
    const cuts = [start];
    if (finish - start > 10) cuts.push(piece.row % 3 ? from + 7.55 : from + 2.35);
    cuts.push(finish);
    for (let i = 0; i + 1 < cuts.length; i++) {
      const [a, b] = [cuts[i], cuts[i + 1]];
      // Loose logs lie askew. Those beside a slot stay close to its solid edges.
      const loose = [0, 1, 6, 7].includes(piece.row) ? 0.2 : 0.08;
      const skew = () => (rnd() - 0.5) * loose;
      log(at(piece.x + skew(), 0, a - (i ? 0.12 : 0)), at(piece.x + skew(), 0, b), r * (0.8 + 0.14 * rnd()), {
        crown: (t) => {
          const s = a + (b - a) * t;
          return crown - 0.13 * smooth(0, 1.4, max(from - s, s - to));
        },
        colour: pick(),
        tint: deckTint(rnd() < 0.45 ? 1 : 0.2, rnd() * tau),
        wander: 0.03,
        lump: 0.085,
        broken: [i === 0 && lo > from, i + 2 === cuts.length && hi < to],
      });
    }
  }

  const wet = (col, v) => {
    col.multiplyScalar(0.55 + 0.35 * smooth(-1.8, 0, v.y));
    col.lerp(damp, 0.85 * (1 - smooth(level + 0.05, level + 0.6, v.y + 0.07 * sin(9 * v.x + 7 * v.z))));
  };
  for (const { part, from: a, to: b, r } of frame) {
    const edge = part === 'edge';
    log(a, b, r, {
      colour: edge ? new T.Color(0xc9beb2) : pick(),
      tint: edge ? undefined : wet,
      wander: edge ? 0.05 : 0.06,
      lump: 0.08,
      hollow: edge,
      broken: [part === 'fallen', part === 'fallen'],
    });
  }
  // The lower layer that holds the sand up. It shows from the side.
  for (let a = -half + 0.14; a < half; a += 0.31) {
    // None lies under a slot, where you can see down to the water.
    if (route.bridge.holes.some(([, , l, h]) => a + 0.12 > l && a - 0.12 < h)) continue;
    log(at(centre + a, -0.2, from), at(centre + a, -0.2, to), 0.125, {
      sidesOf: 7,
      colour: pick().multiplyScalar(0.6),
      wander: 0.02,
    });
  }

  // Loose sand over the lower logs, open at the slots and feathered at the sides.
  const across = 90,
    along = floor((to - from + 2) / 0.17);
  const points = [],
    tints = [],
    uvs = [],
    faces = [],
    col = new T.Color();
  for (let j = 0; j <= along; j++)
    for (let i = 0; i <= across; i++) {
      const a = (i / across - 0.5) * 2 * (half + 0.12),
        s = from - 1 + (j / along) * (to - from + 2);
      const x = centre + a,
        noise = sin(5.1 * x + 2.3 * s) + 0.7 * sin(9.7 * x - 3.9 * s) + 0.5 * sin(1.7 * s);
      const outside = max(from - s, s - to);
      const y =
        outside > 0
          ? min(fillTop(from), height(x, s)) - 0.03
          : fillTop(s) -
            0.018 -
            0.07 * smooth(1, 3.5, min(s - from, to - s)) +
            0.012 * noise -
            0.09 * smooth(half - 0.25, half + 0.12, abs(a));
      points.push(x, y, -s);
      uvs.push(x / 1.3, s / 1.3);
      const over = smooth(1, 4, min(s - from, to - s));
      col
        .copy(sand)
        .multiplyScalar(0.98 + 0.05 * noise - 0.3 * over)
        .lerp(char, 0.12 * over * (1 + 0.5 * noise));
      tints.push(col.r, col.g, col.b);
      if (!i || !j) continue;
      const mid = (i - 0.5) / across - 0.5;
      const t = ((j - 0.5) / along) * (to - from + 2) - 1;
      // The ends of each slot are uneven, where the sand is still crumbling away.
      const crumble = 0.13 * sin(19 * mid * 4.5) + 0.07 * sin(47 * mid * 4.5);
      if (holeAt(mid * 2 * (half + 0.12), t + crumble)) continue;
      const k = j * (across + 1) + i;
      faces.push(k - across - 2, k - across - 1, k - 1, k - across - 1, k, k - 1);
    }
  const drift = new T.BufferGeometry();
  drift.setAttribute('position', new T.Float32BufferAttribute(points, 3));
  drift.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2));
  drift.setAttribute('color', new T.Float32BufferAttribute(tints, 3));
  drift.setIndex(faces);
  drift.computeVertexNormals();
  const packed = new T.Mesh(
    drift,
    new T.MeshLambertMaterial({ map: sandMap(), vertexColors: true, side: T.DoubleSide }),
  );
  packed.name = 'log bridge sand';
  packed.receiveShadow = true;

  // Sticks, bark strips and gum leaves caught between the logs.
  const leaves = [],
    shade = [],
    leaf = new T.Color();
  for (let i = 0; i < 420; i++) {
    const a = (rnd() - 0.5) * 2 * (half - 0.1),
      t = rnd() * (to - from - 1);
    const s = from + t,
      x = centre + a,
      y = fillTop(s) - 0.055;
    if (holeAt(a, t) || holeAt(a, t + 0.8) || holeAt(a, t - 0.2)) continue;
    // Tyres keep the wheel paths clear. Most of it gathers on the left.
    if (abs(abs(a) - 0.76) < 0.25 || (a > -1.1 && i % 3)) continue;
    if (i % 4 === 0) {
      log(at(x, y, s), at(x + 0.2 * (rnd() - 0.5), y + 0.01, s + 0.3 + 0.5 * rnd()), 0.008 + 0.014 * rnd(), {
        sidesOf: 5,
        colour: pick().multiplyScalar(0.75),
        wander: 0.02,
      });
      continue;
    }
    const turn = rnd() * tau,
      long = 0.04 + 0.05 * rnd(),
      wide = 0.012 + 0.012 * rnd();
    const corner = (u, w, lift) => [
      x + u * sin(turn) + w * cos(turn),
      y + lift,
      -s - u * cos(turn) + w * sin(turn),
    ];
    const tip = corner(long, 0, 0.012),
      right = corner(0, wide, 0.004),
      tail = corner(-long, 0, 0.01),
      left = corner(0, -wide, 0);
    leaves.push(...tip, ...left, ...tail, ...tip, ...tail, ...right);
    leaf.set([0x9a6a3c, 0x7a5231, 0xb58f55, 0x6f6a3c][i % 4]).multiplyScalar(0.7 + 0.5 * rnd());
    for (let j = 0; j < 6; j++) shade.push(leaf.r, leaf.g, leaf.b);
  }
  const litter = new T.BufferGeometry();
  litter.setAttribute('position', new T.Float32BufferAttribute(leaves, 3));
  litter.setAttribute('color', new T.Float32BufferAttribute(shade, 3));
  litter.computeVertexNormals();
  const scattered = new T.Mesh(litter, new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }));
  scattered.name = 'log bridge litter';
  scattered.receiveShadow = true;
  scene.add(packed, scattered, mesh());
}
