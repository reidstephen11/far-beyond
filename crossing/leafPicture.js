// The gum leaves and bark on every forest track, drawn while the track loads.
import * as T from 'three';
import { stream } from './fracture.js';

const small = () => globalThis.matchMedia?.('(pointer: coarse)').matches;

function sheet(w, h = w) {
  const a = document.createElement('canvas');
  a.width = w;
  a.height = h;
  return a.getContext('2d', { willReadFrequently: true });
}

// Thin leaves fade out as a picture shrinks with distance. Raise each smaller copy until it
// covers as much as the full picture, so far trees keep their crowns.
function shrink(data, n, cut) {
  const covered = (a, k) => {
    let c = 0;
    for (let i = 3; i < a.length; i += 4) if (a[i] * k > cut) c++;
    return c / (a.length / 4);
  };
  const goal = covered(data, 1),
    copies = [{ data, width: n, height: n }];
  while (n > 1) {
    const from = copies.at(-1).data,
      m = n / 2,
      to = new Uint8Array(m * m * 4);
    for (let y = 0; y < m; y++)
      for (let x = 0; x < m; x++) {
        const o = (y * m + x) * 4,
          p = (2 * y * n + 2 * x) * 4;
        for (let k = 0; k < 4; k++)
          to[o + k] =
            (from[p + k] + from[p + 4 + k] + from[p + n * 4 + k] + from[p + n * 4 + 4 + k] + 2) >> 2;
      }
    let lo = 0.5,
      hi = 6;
    for (let i = 0; i < 9; i++) {
      const k = (lo + hi) / 2;
      if (covered(to, k) < goal) lo = k;
      else hi = k;
    }
    for (let i = 3; i < to.length; i += 4) to[i] = Math.min(255, to[i] * hi);
    copies.push({ data: to, width: m, height: m });
    n = m;
  }
  return copies;
}

/** A spray of hanging gum leaves on fine twigs. */
export function leafPicture() {
  if (!globalThis.Image) return new T.Texture(); // The checks build the tracks without a browser.
  const n = small() ? 512 : 1024,
    size = n / 1024,
    rand = stream(8123);
  // Paint colour over solid green, and the outline on its own, so no dark rim shows round a leaf.
  const colour = sheet(n),
    outline = sheet(n);
  colour.fillStyle = '#8e8f70';
  colour.fillRect(0, 0, n, n);
  for (const c of [colour, outline]) {
    c.scale(size, size);
    c.lineCap = 'round';
  }
  outline.fillStyle = outline.strokeStyle = '#fff';
  function leaf(x, y, angle, long, wide, light) {
    const warm = rand();
    const tone = (k, a = 1) =>
      `rgba(${light * k * (warm > 0.97 ? 1.12 : 0.98)},${light * k * (warm > 0.97 ? 0.92 : 1.01)},${light * k * (warm < 0.25 ? 0.86 : 0.74)},${a})`;
    for (const c of [colour, outline]) {
      c.save();
      c.translate(x, y);
      c.rotate(angle);
      if (c === colour) {
        const g = c.createLinearGradient(0, -wide, 0, wide);
        g.addColorStop(0, tone(1.13));
        g.addColorStop(0.49, tone(1.03));
        g.addColorStop(0.52, tone(0.84));
        g.addColorStop(1, tone(0.76));
        c.fillStyle = g;
      }
      c.beginPath();
      c.moveTo(0, 0);
      c.bezierCurveTo(long * 0.22, -wide * 1.35, long * 0.7, -wide * 0.8, long, wide * 0.55);
      c.bezierCurveTo(long * 0.62, wide * 1.15, long * 0.2, wide * 1.1, 0, 0);
      c.fill();
      if (c === colour) {
        c.strokeStyle = tone(1.3, 0.7);
        c.lineWidth = 1.3;
        c.beginPath();
        c.moveTo(2, 0);
        c.quadraticCurveTo(long * 0.5, wide * 0.05, long * 0.95, wide * 0.5);
        c.stroke();
      }
      c.restore();
    }
  }
  // Clumps with sky between them. The lowest and farthest leaves are darkest, and painted first.
  const clumps = Array.from({ length: 30 }, (_, i) => {
    const a = i * 2.4 + 0.5 + 0.7 * rand(),
      reach = i ? 60 + 345 * Math.sqrt(i / 30) + 70 * (rand() - 0.5) : 0;
    return [512 + Math.cos(a) * reach, 450 + Math.sin(a) * reach * 0.92, 0.65 + 0.5 * rand()];
  });
  for (let layer = 0; layer < 3; layer++) {
    for (const [cx, cy, big] of clumps) {
      for (const c of [colour, outline]) {
        if (c === colour) c.strokeStyle = '#75664f';
        c.lineWidth = 3.5;
        c.beginPath();
        c.moveTo(512, 530);
        c.quadraticCurveTo(512 + (cx - 512) * 0.3, cy + (530 - cy) * 0.45, cx, cy);
        c.stroke();
      }
      // Each twig arches out of the clump and its leaves hang from it.
      for (let i = 0; i < 6; i++) {
        const side = (i + layer * 0.33 - 2.7) / 2.7,
          span = 118 * big;
        const x = cx + side * span + 30 * (rand() - 0.5),
          y = cy - 26 + 52 * side * side + 60 * (rand() - 0.5);
        for (const c of [colour, outline]) {
          c.lineWidth = 2.4;
          c.beginPath();
          c.moveTo(cx, cy);
          c.quadraticCurveTo(cx + side * span * 0.5, cy - 46, x, y);
          c.stroke();
        }
        for (let j = 0; j < 5; j++) {
          const t = 0.35 + 0.16 * j + 0.08 * rand(),
            u = 1 - t;
          const px = u * u * cx + 2 * u * t * (cx + side * span * 0.5) + t * t * x,
            py = u * u * cy + 2 * u * t * (cy - 46) + t * t * y;
          const angle = Math.PI / 2 - side * 0.5 + (rand() - 0.5) * 1.5;
          const long = 44 + 46 * rand();
          leaf(px, py, angle, long, long * (0.075 + 0.045 * rand()), 104 + layer * 34 + 46 * rand());
        }
      }
    }
  }
  const pixels = colour.getImageData(0, 0, n, n).data,
    mask = outline.getImageData(0, 0, n, n).data;
  const data = new Uint8Array(pixels.length);
  // Textures made from data start at the bottom row.
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const i = (y * n + x) * 4,
        o = ((n - 1 - y) * n + x) * 4;
      for (let k = 0; k < 3; k++) data[o + k] = pixels[i + k];
      data[o + 3] = mask[i + 3];
    }
  const map = new T.DataTexture(data, n, n);
  map.mipmaps = shrink(data, n, 0.42 * 255);
  map.colorSpace = T.SRGBColorSpace;
  map.magFilter = T.LinearFilter;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.anisotropy = 2;
  map.needsUpdate = true;
  return map;
}

/** Light a crown as one soft shape. Lit card by card, it looks like cut paper. */
export function softLeaves(material) {
  material.alphaToCoverage = !small() && !globalThis.tvConvoy;
  // The soft edge decides how much of each dot is covered. Keep it out of the finished picture, or the
  // page behind the game shows through distant leaves as pale specks.
  if (material.alphaToCoverage)
    Object.assign(material, {
      blending: T.CustomBlending,
      blendSrc: T.OneFactor,
      blendDst: T.ZeroFactor,
      blendSrcAlpha: T.ZeroFactor,
      blendDstAlpha: T.OneFactor,
    });
  const previous = material.onBeforeCompile;
  material.customProgramCacheKey = () => 'soft-leaves';
  material.onBeforeCompile = function (shader, renderer) {
    previous.call(this, shader, renderer);
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <normal_fragment_maps>',
      `#include <normal_fragment_maps>
      normal=normalize(normal*.6+(viewMatrix*vec4(0.,.75,0.,0.)).xyz);`,
    );
  };
  return material;
}

/** Fibrous bark with long cracks and a few peeling strips. */
export function barkPicture() {
  if (!globalThis.Image) return new T.Texture();
  const w = small() ? 256 : 512,
    h = w * 2,
    ctx = sheet(w, h),
    rand = stream(4471);
  const image = ctx.createImageData(w, h);
  // Noise that wraps, stretched along the trunk.
  const noise = (cols, rows) => {
    const a = Float32Array.from({ length: cols * rows }, () => rand());
    return (x, y) => {
      const u = ((x / w) * cols + cols * 4) % cols,
        v = ((y / h) * rows + rows * 4) % rows,
        i = u | 0,
        j = v | 0;
      const s = u - i,
        t = v - j,
        p = s * s * (3 - 2 * s),
        q = t * t * (3 - 2 * t),
        i2 = (i + 1) % cols,
        j2 = (j + 1) % rows;
      return (
        (a[j * cols + i] * (1 - p) + a[j * cols + i2] * p) * (1 - q) +
        (a[j2 * cols + i] * (1 - p) + a[j2 * cols + i2] * p) * q
      );
    };
  };
  const warp = noise(5, 9),
    ridge = noise(15, 2),
    strand = noise(56, 7),
    fibre = noise(170, 20),
    patch = noise(6, 6),
    fleck = noise(200, 200);
  const height = new Float32Array(w * h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const bent = x + (warp(x, y) - 0.5) * w * 0.055;
      const r = 1 - Math.abs(2 * ridge(bent, y) - 1),
        s = strand(bent, y),
        crack = Math.min(1, Math.max(0, (r - 0.84) * 6)) * (0.45 + 0.35 * s);
      height[y * w + x] =
        0.5 * s + 0.24 * fibre(bent, y) + 0.12 * fleck(x, y) + 0.2 * patch(x, y) - 0.62 * crack;
    }
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x,
        v = height[i];
      // Light from one side, so the strips stand off the trunk.
      const edge = v - height[y * w + ((x + 2) % w)];
      const tone = Math.min(1.12, Math.max(0.2, 0.52 + 0.62 * v + 1.15 * edge));
      const grey = patch(x + w / 3, y);
      image.data.set([222 * tone, (211 - 7 * grey) * tone, (196 - 26 * grey) * tone, 255], i * 4);
    }
  ctx.putImageData(image, 0, 0);
  const map = new T.CanvasTexture(ctx.canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.anisotropy = 4;
  return map;
}

/** Repeat the bark along each trunk and branch by its real size, so long trunks don't stretch it. */
export function barkByLength(material) {
  const previous = material.onBeforeCompile;
  material.customProgramCacheKey = () => 'bark-by-length';
  material.onBeforeCompile = function (shader, renderer) {
    previous.call(this, shader, renderer);
    shader.vertexShader = shader.vertexShader.replace(
      '#include <uv_vertex>',
      `#include <uv_vertex>
      #ifdef USE_INSTANCING
        vMapUv=vec2(uv.x*max(1.,floor(length(instanceMatrix[0].xyz)*7.+.5)),
          uv.y*length(instanceMatrix[1].xyz)*.62+fract(instanceMatrix[3].x*.37+instanceMatrix[3].z*.73));
      #endif`,
    );
  };
  return material;
}
