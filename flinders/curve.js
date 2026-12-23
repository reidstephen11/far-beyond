// Smooth curves through a few points, with a quick search for the nearest place on one.
export function curve(points, step = 1.5) {
  const out = [];
  const at = (i) => points[Math.max(0, Math.min(points.length - 1, i))];
  for (let i = 0; i < points.length - 1; i++) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    const n = Math.max(2, Math.ceil(Math.hypot(c[0] - b[0], c[1] - b[1]) / step));
    for (let k = 0; k < n; k++) {
      const t = k / n;
      out.push(
        [0, 1].map(
          (j) =>
            0.5 *
            (2 * b[j] +
              (c[j] - a[j]) * t +
              (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t +
              (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t ** 3),
        ),
      );
    }
  }
  out.push(points.at(-1));
  let length = 0;
  return out.map(([x, s], i) => {
    if (i) length += Math.hypot(x - out[i - 1][0], s - out[i - 1][1]);
    return { x, s, l: length };
  });
}

const CELL = 12;
/** Index curves so the nearest one within `far` metres is found from a handful of segments. */
export function network(curves, far) {
  const cells = new Map();
  const pad = Math.ceil(far / CELL);
  curves.forEach((points, id) => {
    for (let i = 0; i + 1 < points.length; i++) {
      const a = points[i],
        b = points[i + 1];
      const segment = [a.x, a.s, b.x - a.x, b.s - a.s, a.l, b.l - a.l, id, i];
      const x = Math.floor((a.x + b.x) / 2 / CELL),
        s = Math.floor((a.s + b.s) / 2 / CELL);
      for (let u = x - pad; u <= x + pad; u++)
        for (let v = s - pad; v <= s + pad; v++) {
          const key = u * 4096 + v;
          if (!cells.has(key)) cells.set(key, []);
          cells.get(key).push(segment);
        }
    }
  });
  /** { d: distance, side: signed (right positive), l: metres along, id, i, t } or null. */
  return (x, s) => {
    const list = cells.get(Math.floor(x / CELL) * 4096 + Math.floor(s / CELL));
    if (!list) return null;
    let best = far * far,
      hit = null,
      at = 0;
    for (const g of list) {
      const dx = x - g[0],
        ds = s - g[1];
      const t = Math.min(1, Math.max(0, (dx * g[2] + ds * g[3]) / (g[2] * g[2] + g[3] * g[3])));
      const d = (dx - t * g[2]) ** 2 + (ds - t * g[3]) ** 2;
      if (d < best) {
        best = d;
        hit = g;
        at = t;
      }
    }
    if (!hit) return null;
    const d = Math.sqrt(best);
    const side = Math.sign((x - hit[0]) * hit[3] - (s - hit[1]) * hit[2]) * d;
    return { d, side, l: hit[4] + at * hit[5], id: hit[6], i: hit[7], t: at };
  };
}
