// Wear away the corners of selected stones. Work on the points before the
// visible hull and the solid hull are built, so the same curve lifts a tyre.
const mix = (a, b, t) => a.map((x, k) => x + (b[k] - x) * t);
const arc = (a, b, c, t) => mix(mix(a, b, t), mix(b, c, t), t);

export function weatherEdges(rocks) {
  for (const rock of rocks) {
    // A separate pattern keeps the layout, cracks, scree and trees unchanged.
    const hash = Math.sin(rock.x * 17.31 + rock.s * 43.77) * 1379.27;
    const wear = hash - Math.floor(hash);
    if (wear > (rock.id.startsWith('slab-') ? 0.62 : 0.38)) continue;
    const n = rock.ring,
      source = rock.vertices;
    const ring = (index) =>
      Array.from({ length: n }, (_, i) => {
        const j = (index * n + i) * 3;
        return [source[j], source[j + 1], source[j + 2]];
      });
    const crown = ring(0),
      rim = ring(1),
      foot = ring(2);
    const skirt = source.length > (3 * n + 1) * 3 ? ring(3) : [];
    const lower = skirt.length ? skirt : foot;
    const rounded = [],
      shoulder = [],
      curve = [];
    const radius = Math.min(0.29, rock.r * (0.19 + 0.18 * wear));
    // In plan, cut back both sides of a corner without crossing a short joint.
    function corner(row, i, t) {
      const p = row[i];
      const cut = (q) =>
        mix(p, q, Math.min(0.41, radius / Math.max(0.01, Math.hypot(q[0] - p[0], q[2] - p[2]))));
      return arc(cut(row[(i + n - 1) % n]), p, cut(row[(i + 1) % n]), t);
    }
    for (let i = 0; i < n; i++) {
      // Round the upper rim down the face too. Leave the buried foot, the
      // summit and any low shelf intact. The second ring still carries scree.
      for (const t of [0, 0.5, 1]) {
        const high = corner(crown, i, t),
          edge = corner(rim, i, t),
          low = corner(lower, i, t);
        const start = mix(high, edge, 0.22);
        const stop = mix(edge, low, Math.min(0.61, (radius + 0.05) / Math.max(0.05, edge[1] - low[1])));
        const middle = arc(start, edge, stop, 0.52);
        if (t === 0.5) {
          rounded.push(high);
          shoulder.push(middle);
        } else {
          curve.push(high, middle);
        }
        curve.push(arc(start, edge, stop, 0.21), arc(start, edge, stop, 0.82), stop);
      }
    }
    rock.vertices = new Float32Array(
      [...rounded, ...shoulder, ...foot, ...skirt, ...curve, [rock.x, rock.topY, -rock.s]].flat(),
    );
  }
  return rocks;
}
