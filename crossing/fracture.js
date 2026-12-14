import { ground } from './drive.js';

export function stream(seed) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
}

// Clip one side of a joint. Both neighbours start with exactly the same cut.
function cut(poly, a, b, c) {
  const out = [];
  for (let i = 0; i < poly.length; i++) {
    const [x, y] = poly[i],
      [u, v] = poly[(i + 1) % poly.length];
    const p = x * a + y * b - c,
      q = u * a + v * b - c;
    if (p <= 0) out.push([x, y]);
    if (q <= 0 !== p <= 0) {
      const t = p / (p - q);
      out.push([x + (u - x) * t, y + (v - y) * t]);
    }
  }
  return out;
}

// Fracture a tilted bed in plan. Compress the along-strike coordinate during
// clipping so the resulting pieces are longer along the common bedding.
export function fracture(name, boundary, seeds, seed, strike = 0.35, stretch = 1.55) {
  const rng = stream(seed),
    pieces = [];
  for (const site of seeds) {
    const [u, v, height, anchor = false] = site;
    let poly = boundary;
    for (const other of seeds) {
      if (site === other) continue;
      const [p, q] = other;
      const b = q - v - strike * (p - u),
        a = (p - u) / (stretch * stretch) - strike * b;
      poly = cut(poly, a, b, (a * (p + u) + b * (q + v)) / 2);
    }
    if (poly.length < 3 || height === null) continue;
    const x = poly.reduce((t, p) => t + p[0], 0) / poly.length;
    const s = poly.reduce((t, p) => t + p[1], 0) / poly.length;
    // Remove wedges at selected corners. The widest gaps are on the broken ends.
    const outline = [];
    const gap = 0.012 + 0.113 * rng() ** 2;
    for (let i = 0; i < poly.length; i++) {
      const [X, S] = poly[i],
        len = Math.hypot(X - x, S - s);
      const k = 1 - Math.min(0.18, gap / Math.max(0.01, len));
      const split = rng() < 0.72;
      for (const dir of split ? [-1, 1] : [1]) {
        const [U, V] = poly[(i + dir + poly.length) % poly.length];
        const f = split ? 0.045 + 0.23 * rng() : 0;
        outline.push([x + k * (X - x + (U - X) * f), s + k * (S - s + (V - S) * f)]);
      }
    }
    const crag = name === 'near' ? x < -0.7 : x < 2.15 || x > 6.34;
    const roll = crag ? 0.51 : 0.2;
    const dip = (name === 'near' ? -0.115 : 0.105) + roll * (rng() - 0.5);
    const cross = (name === 'near' ? -0.072 : -0.047) + roll * (rng() - 0.5);
    const cap = (X, S) => height + dip * (S - v) + cross * (X - u);
    pieces.push(
      chunk(name + '-' + pieces.length, outline, cap, rng, { anchor, tone: Math.floor(rng() * 4) }),
    );
  }
  return pieces;
}

// A single point cloud is fed to the renderer and Rapier. Keep the three rings
// in the same order for contact shade. An off-level shoulder and a raised spine
// break up the top surface without changing its height at the centre.
export function chunk(id, outline, cap, rng, { anchor = false, tone, bed = false }) {
  const n = outline.length;
  const x = outline.reduce((t, p) => t + p[0], 0) / n;
  const s = outline.reduce((t, p) => t + p[1], 0) / n;
  const topY = cap(x, s),
    crown = [],
    edge = [],
    foot = [];
  const r = Math.max(...outline.map(([X, S]) => Math.hypot(X - x, S - s)));
  const exposure = Math.max(0, topY - ground(x, s));
  const relief = bed
    ? Math.min(0.108, r * 0.36)
    : Math.min(0.52, exposure * 0.66 + 0.06, r * (0.17 + rng() * 0.37));
  const weather = bed ? 0.3 : 0.41 + 0.36 * rng();
  const high = !bed && exposure > 0.53;
  const skirt = [];
  for (const [X, S] of outline) {
    const k = weather + (rng() - 0.5) * 0.31;
    const U = x + (X - x) * k,
      V = s + (S - s) * k;
    crown.push([U, cap(U, V) - relief * (0.065 + rng() ** 2 * 0.52), -V]);
    edge.push([X, cap(X, S) - relief * (0.48 + 0.8 * rng()), -S]);
    // A wider buried foot and an offset break at the waterline interrupt
    // long vertical faces on the taller, unprotected ends of each ridge.
    const t = (high ? 1.03 : 0.82) + 0.17 * rng();
    if (high) {
      const q = 1.02 + 0.14 * Math.sin(X * 8 + S * 6);
      const dx = x + (X - x) * q,
        ds = s + (S - s) * q;
      const low = ground(dx, ds);
      skirt.push([
        dx,
        Math.min(cap(dx, ds) - 0.25, low + exposure * (0.23 + 0.16 * Math.cos(X * 3 + S * 5))),
        -ds,
      ]);
    }
    const a = x + (X - x) * t,
      b = s + (S - s) * t;
    foot.push([a, Math.min(ground(a, b) - 0.13, cap(a, b) - relief - 0.17), -b]);
  }
  const vertices = new Float32Array([...crown, ...edge, ...foot, ...skirt, [x, topY, -s]].flat());
  return { id, x, s, r: high ? r * 1.2 : r, tone, rock: true, anchor, bed, vertices, topY, ring: n };
}

export function rubble(clusters, seed) {
  const rng = stream(seed),
    out = [];
  for (const [cx, cs, length, width, count] of clusters) {
    for (let i = 0; i < count; i++) {
      const t = (rng() + rng() - 1) * length;
      const x = cx + t,
        s = cs + t * 0.34 + (rng() + rng() - 1) * width;
      const r = 0.025 + 0.165 * rng() ** 2;
      out.push({
        x,
        y: ground(x, s) - r * 0.11,
        z: -s,
        r,
        angle: -0.37 + (rng() - 0.5) * 1.2,
        tone: Math.floor(rng() * 4),
      });
    }
  }
  return out;
}
