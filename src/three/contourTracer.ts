import * as THREE from 'three';

export interface Point2D {
  x: number;
  y: number;
}

export interface ContourTraceOptions {
  threshold?: number;
  blurPasses?: number;
  simplifyEpsilon?: number;
  smoothIterations?: number;
  cornerPreserveCos?: number;
  minArea?: number;
}

/**
 * Separable 3-tap Gaussian blur [1, 2, 1] / 4 on a padded scalar mask field
 * so Marching Squares produces sub-pixel smooth curves without stair-stepping.
 */
function smoothField(field: Float32Array, w: number, h: number, passes: number): Float32Array {
  let src: Float32Array = field;
  let dst: Float32Array = new Float32Array(w * h);

  for (let p = 0; p < passes; p++) {
    // Horizontal pass
    for (let y = 0; y < h; y++) {
      const row = y * w;
      dst[row] = src[row];
      dst[row + w - 1] = src[row + w - 1];
      for (let x = 1; x < w - 1; x++) {
        dst[row + x] = (src[row + x - 1] + 2 * src[row + x] + src[row + x + 1]) * 0.25;
      }
    }
    // Vertical pass
    const tmp = src;
    src = dst;
    dst = tmp;

    for (let x = 0; x < w; x++) {
      dst[x] = src[x];
      dst[(h - 1) * w + x] = src[(h - 1) * w + x];
      for (let y = 1; y < h - 1; y++) {
        const i = y * w + x;
        dst[i] = (src[i - w] + 2 * src[i] + src[i + w]) * 0.25;
      }
    }
    const swap = src;
    src = dst;
    dst = swap;
  }

  return src;
}

function signedArea(pts: Point2D[]): number {
  let a = 0;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    const q = pts[(i + 1) % pts.length];
    a += p.x * q.y - q.x * p.y;
  }
  return a * 0.5;
}

function pointInPolygon(pt: Point2D, poly: Point2D[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x;
    const yi = poly[i].y;
    const xj = poly[j].x;
    const yj = poly[j].y;
    const intersect =
      yi > pt.y !== yj > pt.y &&
      pt.x < ((xj - xi) * (pt.y - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function rdpOpen(pts: Point2D[], epsSq: number): Point2D[] {
  if (pts.length <= 2) return pts;
  const first = pts[0];
  const last = pts[pts.length - 1];
  const dx = last.x - first.x;
  const dy = last.y - first.y;
  const lenSq = dx * dx + dy * dy;

  let maxDistSq = -1;
  let splitIdx = 0;
  for (let i = 1; i < pts.length - 1; i++) {
    const p = pts[i];
    let distSq: number;
    if (lenSq < 1e-12) {
      distSq = (p.x - first.x) ** 2 + (p.y - first.y) ** 2;
    } else {
      const t = Math.max(0, Math.min(1, ((p.x - first.x) * dx + (p.y - first.y) * dy) / lenSq));
      const projX = first.x + t * dx;
      const projY = first.y + t * dy;
      distSq = (p.x - projX) ** 2 + (p.y - projY) ** 2;
    }
    if (distSq > maxDistSq) {
      maxDistSq = distSq;
      splitIdx = i;
    }
  }

  if (maxDistSq > epsSq) {
    const left = rdpOpen(pts.slice(0, splitIdx + 1), epsSq);
    const right = rdpOpen(pts.slice(splitIdx), epsSq);
    return left.slice(0, -1).concat(right);
  }
  return [first, last];
}

function simplifyClosedLoop(pts: Point2D[], epsilon: number): Point2D[] {
  if (pts.length < 6 || epsilon <= 0) return pts;
  const epsSq = epsilon * epsilon;
  // Split loop at farthest pair of vertices for symmetric closed simplification
  let farIdx = Math.floor(pts.length / 2);
  let maxD = -1;
  for (let i = 1; i < pts.length; i++) {
    const d = (pts[i].x - pts[0].x) ** 2 + (pts[i].y - pts[0].y) ** 2;
    if (d > maxD) {
      maxD = d;
      farIdx = i;
    }
  }
  const halfA = rdpOpen(pts.slice(0, farIdx + 1), epsSq);
  const halfB = rdpOpen(pts.slice(farIdx).concat([pts[0]]), epsSq);
  const merged = halfA.slice(0, -1).concat(halfB.slice(0, -1));
  return merged.length >= 3 ? merged : pts;
}

/**
 * Angle-preserving Chaikin subdivision: smooths curved runs into silky organic splines
 * while keeping intentional sharp corners (e.g. letter vertices, mane tips) crisp.
 */
function smoothClosedLoop(
  pts: Point2D[],
  iterations: number,
  cornerPreserveCos: number,
): Point2D[] {
  let curr = pts;
  for (let iter = 0; iter < iterations; iter++) {
    const n = curr.length;
    if (n < 3) break;
    const next: Point2D[] = [];
    for (let i = 0; i < n; i++) {
      const prev = curr[(i - 1 + n) % n];
      const p = curr[i];
      const nxt = curr[(i + 1) % n];

      const v1x = p.x - prev.x;
      const v1y = p.y - prev.y;
      const v2x = nxt.x - p.x;
      const v2y = nxt.y - p.y;
      const l1 = Math.hypot(v1x, v1y);
      const l2 = Math.hypot(v2x, v2y);
      const cosAngle = l1 > 1e-6 && l2 > 1e-6 ? (v1x * v2x + v1y * v2y) / (l1 * l2) : 1;

      // Keep sharp corners un-rounded (smaller cosAngle = sharper turn)
      if (cosAngle < cornerPreserveCos) {
        next.push(p);
      } else {
        next.push({
          x: 0.25 * prev.x + 0.75 * p.x,
          y: 0.25 * prev.y + 0.75 * p.y,
        });
        next.push({
          x: 0.75 * p.x + 0.25 * nxt.x,
          y: 0.75 * p.y + 0.25 * nxt.y,
        });
      }
    }
    curr = next;
  }
  return curr;
}

/**
 * Extracts smooth closed THREE.Shape[] (with interior holes automatically nested)
 * from a 2D grayscale field using sub-pixel Marching Squares + spline smoothing.
 * Coordinates are returned in [0..1] normalized image space (Y flipped up for Three.js).
 */
export function traceFieldToShapes(
  rawField: Float32Array,
  srcW: number,
  srcH: number,
  options: ContourTraceOptions = {},
): THREE.Shape[] {
  const threshold = options.threshold ?? 0.5;
  const blurPasses = options.blurPasses ?? 2;
  const simplifyEpsilon = options.simplifyEpsilon ?? 0.65;
  const smoothIterations = options.smoothIterations ?? 2;
  const cornerPreserveCos = options.cornerPreserveCos ?? -0.15;
  const minArea = options.minArea ?? 14;

  // Pad by 2px of zeros on every edge so every contour closes cleanly
  const pad = 2;
  const w = srcW + pad * 2;
  const h = srcH + pad * 2;
  const padded = new Float32Array(w * h);
  for (let y = 0; y < srcH; y++) {
    const srcOff = y * srcW;
    const dstOff = (y + pad) * w + pad;
    for (let x = 0; x < srcW; x++) {
      padded[dstOff + x] = rawField[srcOff + x];
    }
  }

  const field = blurPasses > 0 ? smoothField(padded, w, h, blurPasses) : padded;

  // Marching squares: collect directed edges (keyed by quantized start vertex)
  interface Edge {
    ax: number;
    ay: number;
    bx: number;
    by: number;
    used: boolean;
  }

  const edges: Edge[] = [];
  const startMap = new Map<string, number[]>();

  const quantKey = (x: number, y: number) =>
    `${Math.round(x * 256)},${Math.round(y * 256)}`;

  const addSeg = (ax: number, ay: number, bx: number, by: number) => {
    if (Math.hypot(bx - ax, by - ay) < 1e-4) return;
    const idx = edges.length;
    edges.push({ ax, ay, bx, by, used: false });
    const key = quantKey(ax, ay);
    const list = startMap.get(key);
    if (list) list.push(idx);
    else startMap.set(key, [idx]);
  };

  const interp = (v0: number, v1: number) => {
    const d = v1 - v0;
    if (Math.abs(d) < 1e-6) return 0.5;
    return Math.max(0.01, Math.min(0.99, (threshold - v0) / d));
  };

  for (let y = 0; y < h - 1; y++) {
    for (let x = 0; x < w - 1; x++) {
      const vTL = field[y * w + x];
      const vTR = field[y * w + x + 1];
      const vBR = field[(y + 1) * w + x + 1];
      const vBL = field[(y + 1) * w + x];

      const code =
        (vTL >= threshold ? 8 : 0) |
        (vTR >= threshold ? 4 : 0) |
        (vBR >= threshold ? 2 : 0) |
        (vBL >= threshold ? 1 : 0);

      if (code === 0 || code === 15) continue;

      // Edge midpoints interpolated along cell borders
      const topX = x + interp(vTL, vTR);
      const topY = y;
      const rightX = x + 1;
      const rightY = y + interp(vTR, vBR);
      const botX = x + interp(vBL, vBR);
      const botY = y + 1;
      const leftX = x;
      const leftY = y + interp(vTL, vBL);

      // Consistent winding (interior on right in screen coords => CCW after Y flip)
      switch (code) {
        case 1:
          addSeg(leftX, leftY, botX, botY);
          break;
        case 2:
          addSeg(botX, botY, rightX, rightY);
          break;
        case 3:
          addSeg(leftX, leftY, rightX, rightY);
          break;
        case 4:
          addSeg(rightX, rightY, topX, topY);
          break;
        case 5: {
          const center = (vTL + vTR + vBR + vBL) * 0.25;
          if (center >= threshold) {
            addSeg(leftX, leftY, topX, topY);
            addSeg(rightX, rightY, botX, botY);
          } else {
            addSeg(leftX, leftY, botX, botY);
            addSeg(rightX, rightY, topX, topY);
          }
          break;
        }
        case 6:
          addSeg(botX, botY, topX, topY);
          break;
        case 7:
          addSeg(leftX, leftY, topX, topY);
          break;
        case 8:
          addSeg(topX, topY, leftX, leftY);
          break;
        case 9:
          addSeg(topX, topY, botX, botY);
          break;
        case 10: {
          const center = (vTL + vTR + vBR + vBL) * 0.25;
          if (center >= threshold) {
            addSeg(topX, topY, rightX, rightY);
            addSeg(botX, botY, leftX, leftY);
          } else {
            addSeg(topX, topY, leftX, leftY);
            addSeg(botX, botY, rightX, rightY);
          }
          break;
        }
        case 11:
          addSeg(topX, topY, rightX, rightY);
          break;
        case 12:
          addSeg(rightX, rightY, leftX, leftY);
          break;
        case 13:
          addSeg(rightX, rightY, botX, botY);
          break;
        case 14:
          addSeg(botX, botY, leftX, leftY);
          break;
      }
    }
  }

  // Trace closed loops by following directed segments
  const rawLoops: Point2D[][] = [];
  for (let i = 0; i < edges.length; i++) {
    if (edges[i].used) continue;
    const loop: Point2D[] = [];
    let curIdx = i;
    let guard = 0;
    while (curIdx !== -1 && guard < edges.length + 2) {
      guard++;
      const e = edges[curIdx];
      if (e.used) break;
      e.used = true;
      loop.push({ x: e.ax, y: e.ay });

      const nextList = startMap.get(quantKey(e.bx, e.by));
      let found = -1;
      if (nextList) {
        for (const candidate of nextList) {
          if (!edges[candidate].used) {
            found = candidate;
            break;
          }
        }
      }
      curIdx = found;
    }

    if (loop.length >= 4 && Math.abs(signedArea(loop)) >= minArea) {
      rawLoops.push(loop);
    }
  }

  // Simplify, smooth, and transform pixel coordinates -> normalized [0..1] (Y flipped up)
  const processedLoops: { pts: Point2D[]; absArea: number }[] = [];
  for (const loop of rawLoops) {
    const simp = simplifyClosedLoop(loop, simplifyEpsilon);
    const smoothed = smoothClosedLoop(simp, smoothIterations, cornerPreserveCos);
    if (smoothed.length < 3) continue;
    const normalized = smoothed.map((p) => ({
      x: (p.x - pad) / srcW,
      y: 1 - (p.y - pad) / srcH,
    }));
    const a = Math.abs(signedArea(normalized));
    if (a > 1e-5) {
      processedLoops.push({ pts: normalized, absArea: a });
    }
  }

  // Sort largest area first so outer shapes precede holes
  processedLoops.sort((a, b) => b.absArea - a.absArea);

  // Determine parent containment depth for every loop
  const parentOf = new Int32Array(processedLoops.length).fill(-1);
  const depthOf = new Int32Array(processedLoops.length).fill(0);

  for (let i = 0; i < processedLoops.length; i++) {
    const samplePt = processedLoops[i].pts[0];
    for (let j = i - 1; j >= 0; j--) {
      if (pointInPolygon(samplePt, processedLoops[j].pts)) {
        parentOf[i] = j;
        depthOf[i] = depthOf[j] + 1;
        break;
      }
    }
  }

  // Build THREE.Shape objects (even depth = outer CCW; odd depth = hole CW attached to parent)
  const shapeByLoopIndex = new Map<number, THREE.Shape>();
  const shapes: THREE.Shape[] = [];

  for (let i = 0; i < processedLoops.length; i++) {
    let pts = processedLoops[i].pts;
    const area = signedArea(pts);
    const isOuter = depthOf[i] % 2 === 0;

    if (isOuter) {
      if (area < 0) pts = [...pts].reverse(); // Enforce CCW
      const shape = new THREE.Shape();
      shape.moveTo(pts[0].x, pts[0].y);
      for (let k = 1; k < pts.length; k++) {
        shape.lineTo(pts[k].x, pts[k].y);
      }
      shape.closePath();
      shapeByLoopIndex.set(i, shape);
      shapes.push(shape);
    } else {
      const parentShape = shapeByLoopIndex.get(parentOf[i]);
      if (parentShape) {
        if (area > 0) pts = [...pts].reverse(); // Enforce CW for holes
        const hole = new THREE.Path();
        hole.moveTo(pts[0].x, pts[0].y);
        for (let k = 1; k < pts.length; k++) {
          hole.lineTo(pts[k].x, pts[k].y);
        }
        hole.closePath();
        parentShape.holes.push(hole);
      }
    }
  }

  return shapes;
}
