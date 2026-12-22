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
    { sidesOf = 12, crown, wander = 0.02, colour, tint, broken = [0, 0], lump = 0.05 },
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

const greys = [0xd9d6d2, 0xaaa59f, 0xc9bca8, 0x8b857f, 0xe6e2dc, 0xb3a08a].map((c) => new T.Color(c));
const soil = new T.Color(0xa8713f),
  rubber = new T.Color(0x6d6257),
  damp = new T.Color(0x3b3a2c),
  bark = new T.Color(0x54443a),
  rust = new T.Color(0x5b3a28);

/**
 * Draw the bridge as rough bush timber. The colliders from `logs` and
 * `supports` set every height and every gap. Only the look is decided here.
 */
export function drawBridge(scene, deck, frame) {
  const { from, to } = route.bridge,
    level = route.nearest(from).level;
  const { log, mesh, rnd } = timberYard();
  const at = (x, y, s) => new T.Vector3(x, y, -s);
  const pick = () => greys[floor(rnd() * greys.length)].clone().multiplyScalar(0.78 + 0.34 * rnd());

  // Join the colliders in each row into unbroken runs between the holes.
  const rows = new Map();
  for (const piece of deck) {
    if (!rows.has(piece.x)) rows.set(piece.x, []);
    const runs = rows.get(piece.x),
      lo = piece.s - piece.d / 2,
      hi = piece.s + piece.d / 2,
      last = runs.at(-1);
    if (last && lo - last.hi < 0.01) {
      last.hi = hi;
      last.pieces.push(piece);
    } else runs.push({ lo, hi, pieces: [piece] });
  }
  // Red dirt carried on by tyres fades out from each bank. Two darker,
  // smoother paths show where the wheels have run.
  const deckTint = (col, v, middle) => {
    const s = -v.z,
      top = smooth(-0.02, 0.1, v.y - middle.y),
      bank = max(1 - smooth(0.2, 4.6, s - from), 1 - smooth(0.2, 4.6, to - s));
    const wheel = 1 - smooth(0.16, 0.5, abs(abs(v.x - route.line(s)) - 0.76));
    const patch = 0.5 + 0.5 * sin(3.1 * v.x + 1.7 * s) * cos(1.3 * s - 5 * v.x);
    col.lerp(rubber, 0.42 * wheel * top);
    col.lerp(soil, (0.74 * bank + 0.2 * wheel * patch) * (0.4 + 0.6 * top));
    col.multiplyScalar(0.52 + 0.48 * smooth(-0.12, 0.09, v.y - middle.y));
  };
  // Some logs still wear strips of dark bark, mostly low on their sides.
  const barked = (amount, phase) => (col, v, middle) => {
    const s = -v.z,
      flank = 1 - smooth(0.02, 0.13, v.y - middle.y),
      strip = smooth(0.1, 0.35, sin(1.1 * s + phase) + 0.5 * sin(2.9 * s + 2 * phase) + 0.4 * flank - 0.2);
    col.lerp(bark, amount * strip * (0.35 + 0.65 * flank));
    deckTint(col, v, middle);
  };
  for (const [x, runs] of rows)
    for (const { lo, hi, pieces } of runs) {
      const top = (s) => {
        const piece = pieces.find((p) => s <= p.s + p.d / 2 + 0.001) ?? pieces.at(-1);
        return piece.y + piece.h / 2;
      };
      // Different log lengths keep the joints out of line across the deck.
      const cuts = [lo];
      while (hi - cuts.at(-1) > 10) cuts.push(cuts.at(-1) + 5 + 3.6 * rnd());
      cuts.push(hi);
      for (let i = 0; i + 1 < cuts.length; i++) {
        const [a, b] = [cuts[i], cuts[i + 1]];
        const hole = [a, b].map((s) => (s === lo || s === hi) && s > from + 0.01 && s < to - 0.01);
        const radius = 0.116 + 0.052 * rnd();
        log(at(x, -0.07, a + (i ? 0.015 : 0)), at(x, -0.07, b), radius, {
          crown: (t) => top(a + (b - a) * t),
          colour: pick(),
          tint: barked(rnd() < 0.38 ? 0.5 + 0.5 * rnd() : 0, rnd() * tau),
          wander: 0.045,
          lump: 0.075,
          broken: hole.map((h) => h && rnd() < 0.72),
        });
      }
    }

  const wet = (col, v) => {
    // Shade under the deck, then a dark slimy band at the waterline.
    const y = v.y + 0.07 * sin(9 * v.x + 7 * v.z);
    col.multiplyScalar(0.62 + 0.2 * smooth(-1.6, -0.5, v.y));
    col.lerp(damp, 0.85 * (1 - smooth(level + 0.12, level + 0.62, y)));
  };
  for (const { part, x, y, s, w, h, d } of frame) {
    const colour = pick();
    if (part === 'rail')
      log(at(x, y, s - d / 2 + 0.03), at(x, y, s + d / 2 - 0.03), 0.112, {
        sidesOf: 7,
        colour: colour.multiplyScalar(0.62),
        wander: 0.015,
      });
    if (part === 'beam')
      log(at(x - w / 2 - 0.05 - 0.22 * rnd(), y, s), at(x + w / 2 + 0.05 + 0.22 * rnd(), y, s), 0.175, {
        colour,
        tint: wet,
        wander: 0.012,
      });
    if (part === 'pile') {
      const side = Math.sign(x - route.line(s));
      log(at(x + side * 0.07, y - h / 2, s), at(x, y + h / 2, s), 0.155 + 0.02 * rnd(), {
        colour,
        tint: wet,
        wander: 0.03,
        lump: 0.07,
      });
      // Old fencing wire and a rusty spike hold each pile to its crossbeam.
      for (let k = 0; k < 4; k++) {
        const lift = -0.76 - 0.035 * k;
        for (let j = 0; j < 8; j++) {
          const point = (a) => at(x + 0.18 * cos(a), lift + 0.015 * sin(a + k), s + 0.18 * sin(a));
          log(point((j / 8) * tau), point(((j + 1) / 8) * tau), 0.009, {
            sidesOf: 4,
            colour: rust,
            wander: 0,
          });
        }
      }
    }
  }
  // One leaning brace between each pair of piles, alternating direction.
  frame
    .filter((part) => part.part === 'beam')
    .forEach(({ x, s }, i) => {
      const side = i % 2 ? 1 : -1;
      log(at(x - side * 1.72, -0.85, s + 0.2), at(x + side * 1.72, -2.05, s + 0.2), 0.07, {
        sidesOf: 8,
        colour: pick(),
        tint: wet,
        wander: 0.03,
      });
    });
  // Fallen sticks and gum leaves collect in the grooves between the logs.
  const xs = [...rows.keys()].sort((a, b) => a - b);
  const leaves = [],
    shade = [],
    leaf = new T.Color();
  for (let i = 0; i < 520; i++) {
    const k = floor(rnd() * (xs.length - 1)),
      x = (xs[k] + xs[k + 1]) / 2 + (rnd() - 0.5) * 0.09;
    // Thickest beside the banks, thin over the water.
    const near = 7 * rnd() ** 2,
      s = rnd() < 0.7 ? (rnd() < 0.5 ? from + near : to - near) : from + (to - from) * rnd();
    const under = [xs[k], xs[k + 1]].map((row) =>
      rows.get(row).find((run) => s > run.lo + 0.8 && s < run.hi - 0.8),
    );
    if (!under[0] || !under[1]) continue;
    const y = min(...under.map(({ pieces }) => pieces[0].y + pieces[0].h / 2)) - 0.045 - 0.03 * rnd();
    if (i % 13 === 0) {
      const length = 0.25 + 0.5 * rnd();
      log(at(x, y, s), at(x + 0.04 * (rnd() - 0.5), y + 0.01, s + length), 0.008 + 0.009 * rnd(), {
        sidesOf: 5,
        colour: pick().multiplyScalar(0.6),
        wander: 0.012,
      });
      continue;
    }
    const turn = (rnd() - 0.5) * 1.5,
      long = 0.045 + 0.05 * rnd(),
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
  scene.add(scattered, mesh());
}
