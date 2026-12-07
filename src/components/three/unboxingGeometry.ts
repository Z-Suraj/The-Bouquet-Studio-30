import * as THREE from 'three';

/**
 * Generates a subtle tileable pearl-paper / cotton linen micro-weave bump texture
 * purely on an HTML5 Canvas (zero external asset URLs).
 */
export function createPearlPaperBumpTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, size, size);

    // Cross-hatch cotton weave
    for (let y = 0; y < size; y += 3) {
      const alpha = y % 6 === 0 ? 0.08 : 0.04;
      ctx.fillStyle = `rgba(255,255,255,${alpha})`;
      ctx.fillRect(0, y, size, 1);
    }
    for (let x = 0; x < size; x += 3) {
      const alpha = x % 6 === 0 ? 0.07 : 0.035;
      ctx.fillStyle = `rgba(0,0,0,${alpha})`;
      ctx.fillRect(x, 0, 1, size);
    }

    // Subtle organic paper grain specks
    for (let i = 0; i < 1400; i++) {
      const s1 = Math.sin(i * 12.9898) * 43758.5453;
      const s2 = Math.sin(i * 78.233) * 29311.131;
      const px = Math.floor((s1 - Math.floor(s1)) * size);
      const py = Math.floor((s2 - Math.floor(s2)) * size);
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(180,150,165,0.05)';
      ctx.fillRect(px, py, 2, 1);
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(3, 3);
  texture.colorSpace = THREE.NoColorSpace;
  texture.needsUpdate = true;
  return texture;
}

/**
 * Generates directional silk-twill sheen micro-striations for the satin ribbon & bow.
 */
export function createSatinWeaveTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#828282';
    ctx.fillRect(0, 0, size, size);

    for (let y = 0; y < size; y += 2) {
      ctx.fillStyle = y % 4 === 0 ? 'rgba(255,255,255,0.13)' : 'rgba(20,10,16,0.09)';
      ctx.fillRect(0, y, size, 1);
    }
    for (let x = 0; x < size; x += 6) {
      ctx.fillStyle = 'rgba(255,255,255,0.04)';
      ctx.fillRect(x, 0, 2, size);
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(6, 2);
  texture.colorSpace = THREE.NoColorSpace;
  texture.needsUpdate = true;
  return texture;
}

/**
 * Radial soft ground contact shadow disc texture (works smoothly on both GPU & SwiftShader).
 */
export function createSoftContactShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(
      size / 2,
      size / 2,
      size * 0.08,
      size / 2,
      size / 2,
      size * 0.49
    );
    grad.addColorStop(0, 'rgba(81, 45, 59, 0.36)');
    grad.addColorStop(0.45, 'rgba(81, 45, 59, 0.16)');
    grad.addColorStop(0.78, 'rgba(81, 45, 59, 0.05)');
    grad.addColorStop(1, 'rgba(81, 45, 59, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

export function createRoundedRectShape(width: number, depth: number, radius: number): THREE.Shape {
  const shape = new THREE.Shape();
  const hw = width / 2;
  const hd = depth / 2;
  const r = Math.min(radius, hw * 0.45, hd * 0.45);

  shape.moveTo(-hw + r, -hd);
  shape.lineTo(hw - r, -hd);
  shape.quadraticCurveTo(hw, -hd, hw, -hd + r);
  shape.lineTo(hw, hd - r);
  shape.quadraticCurveTo(hw, hd, hw - r, hd);
  shape.lineTo(-hw + r, hd);
  shape.quadraticCurveTo(-hw, hd, -hw, hd - r);
  shape.lineTo(-hw, -hd + r);
  shape.quadraticCurveTo(-hw, -hd, -hw + r, -hd);

  return shape;
}

/**
 * Creates a solid beveled rounded plate extruded vertically along Y.
 */
export function createRoundedPlateGeometry(
  width: number,
  depth: number,
  radius: number,
  height: number,
  bevel = 0.025
): THREE.BufferGeometry {
  const shape = createRoundedRectShape(width, depth, radius);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.01, height - bevel * 2),
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 4,
    curveSegments: 14,
  });
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, bevel, 0);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Creates true architectural hollowed box walls (using Shape holes + ExtrudeGeometry)
 * so looking inside the open box reveals recessed velvet walls rather than a solid block.
 */
export function createHollowRoundedWallGeometry(
  outerW: number,
  outerD: number,
  outerRadius: number,
  wallThickness: number,
  height: number,
  bevel = 0.018
): THREE.BufferGeometry {
  const outer = createRoundedRectShape(outerW, outerD, outerRadius);
  const innerW = Math.max(0.2, outerW - wallThickness * 2);
  const innerD = Math.max(0.2, outerD - wallThickness * 2);
  const innerR = Math.max(0.04, outerRadius - wallThickness * 0.85);

  const hole = new THREE.Path();
  const hw = innerW / 2;
  const hd = innerD / 2;
  hole.moveTo(-hw + innerR, -hd);
  hole.lineTo(-hw, -hd + innerR);
  hole.lineTo(-hw, hd - innerR);
  hole.quadraticCurveTo(-hw, hd, -hw + innerR, hd);
  hole.lineTo(hw - innerR, hd);
  hole.quadraticCurveTo(hw, hd, hw, hd - innerR);
  hole.lineTo(hw, -hd + innerR);
  hole.quadraticCurveTo(hw, -hd, hw - innerR, -hd);
  hole.lineTo(-hw + innerR, -hd);

  outer.holes.push(hole);

  const geo = new THREE.ExtrudeGeometry(outer, {
    depth: Math.max(0.02, height - bevel * 2),
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel * 0.7,
    bevelSegments: 3,
    curveSegments: 14,
  });
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, bevel, 0);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a sculptural 3D satin ribbon strip swept along a 3D CatmullRomCurve3,
 * with realistic flat width, soft edge camber, optional V-notch swallowtail end,
 * and automatic pinch near the knot center.
 */
export function createSweptRibbonGeometry(
  controlPoints: [number, number, number][],
  options: {
    width?: number;
    segmentsU?: number;
    segmentsV?: number;
    closed?: boolean;
    pinchEnds?: boolean;
    swallowtail?: boolean;
    camber?: number;
    twistAngles?: number[];
  } = {}
): THREE.BufferGeometry {
  const {
    width = 0.24,
    segmentsU = 56,
    segmentsV = 6,
    closed = false,
    pinchEnds = false,
    swallowtail = false,
    camber = 0.016,
  } = options;

  const curve = new THREE.CatmullRomCurve3(
    controlPoints.map((p) => new THREE.Vector3(p[0], p[1], p[2])),
    closed,
    'catmullrom',
    0.5
  );

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const upHint = new THREE.Vector3(0, 1, 0);
  const tangent = new THREE.Vector3();
  const side = new THREE.Vector3();
  const normal = new THREE.Vector3();
  const point = new THREE.Vector3();

  for (let i = 0; i <= segmentsU; i++) {
    const u = i / segmentsU;
    curve.getPointAt(u, point);
    curve.getTangentAt(u, tangent).normalize();

    // Stable ribbon orientation perpendicular to tangent
    if (Math.abs(tangent.dot(upHint)) > 0.94) {
      side.set(1, 0, 0).cross(tangent).normalize();
    } else {
      side.crossVectors(upHint, tangent).normalize();
    }
    normal.crossVectors(tangent, side).normalize();

    // Pinch width near knot (u=0 or u=1) for bow loops, or widen gracefully toward tails
    let widthFactor = 1;
    if (pinchEnds) {
      widthFactor = 0.28 + 0.72 * Math.sin(u * Math.PI);
    } else if (swallowtail && u < 0.2) {
      widthFactor = 0.45 + (u / 0.2) * 0.55;
    }

    for (let j = 0; j <= segmentsV; j++) {
      const vNorm = j / segmentsV; // 0..1 across width
      const vCentered = vNorm - 0.5; // -0.5..0.5

      // Swallowtail V-cut notch on the trailing end
      let uShift = 0;
      if (swallowtail && u > 0.88) {
        const tailFade = (u - 0.88) / 0.12;
        uShift = -tailFade * (1 - Math.abs(vCentered) * 2) * 0.14;
      }

      const arch = (1 - 4 * vCentered * vCentered) * camber;
      const vx =
        point.x + side.x * vCentered * width * widthFactor + normal.x * arch + tangent.x * uShift;
      const vy =
        point.y + side.y * vCentered * width * widthFactor + normal.y * arch + tangent.y * uShift;
      const vz =
        point.z + side.z * vCentered * width * widthFactor + normal.z * arch + tangent.z * uShift;

      positions.push(vx, vy, vz);
      uvs.push(u, vNorm);
    }
  }

  const row = segmentsV + 1;
  for (let i = 0; i < segmentsU; i++) {
    for (let j = 0; j < segmentsV; j++) {
      const a = i * row + j;
      const b = (i + 1) * row + j;
      const c = (i + 1) * row + (j + 1);
      const d = i * row + (j + 1);
      indices.push(a, b, d, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a pinched satin knot pillow around the center of the bow using LatheGeometry.
 */
export function createBowKnotGeometry(): THREE.BufferGeometry {
  const pts: THREE.Vector2[] = [];
  for (let i = 0; i <= 12; i++) {
    const t = i / 12;
    const y = (t - 0.5) * 0.24;
    const pinch = 0.085 + 0.055 * Math.sin(t * Math.PI);
    pts.push(new THREE.Vector2(pinch, y));
  }
  const geo = new THREE.LatheGeometry(pts, 20);
  geo.scale(1.25, 0.9, 0.85);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Sculpted cupped rose petal geometry used for both emerging blooms and floating petals.
 */
export function createCuppedRosePetalGeometry(): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(0.28, 0.34, 5, 6);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const normY = (y + 0.17) / 0.34; // 0..1 base to tip
    const widthScale = Math.sin(normY * Math.PI * 0.86 + 0.2) * (0.45 + normY * 0.72);
    const sx = x * widthScale;
    const cupZ =
      Math.sin(normY * Math.PI) * 0.065 - (sx * sx) * 2.1 - Math.pow(normY - 0.6, 2) * 0.09;
    pos.setXYZ(i, sx, y + 0.17, cupZ);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Sculpted sage/eucalyptus floral leaf with natural midrib crease.
 */
export function createFloralLeafGeometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.bezierCurveTo(0.14, 0.14, 0.13, 0.42, 0, 0.56);
  shape.bezierCurveTo(-0.13, 0.42, -0.14, 0.14, 0, 0);

  const geo = new THREE.ShapeGeometry(shape, 10);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const bend = Math.sin((y / 0.56) * Math.PI) * 0.055 - Math.abs(x) * 0.24;
    pos.setZ(i, bend);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Pleated radial silk tissue collar nested inside the luxury gift box.
 */
export function createPleatedTissueGeometry(): THREE.BufferGeometry {
  const radialSegs = 48;
  const ringSegs = 6;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let r = 0; r <= ringSegs; r++) {
    const rn = r / ringSegs; // 0..1 inner to outer
    const radius = 0.25 + rn * 0.78;
    for (let a = 0; a <= radialSegs; a++) {
      const an = a / radialSegs;
      const theta = an * Math.PI * 2;
      const squareBoost = 1 + 0.1 * Math.cos(theta * 4);
      const pleatWave = Math.sin(theta * 18) * 0.055 * rn;
      const y = -0.14 + rn * 0.24 + pleatWave;
      positions.push(
        Math.cos(theta) * radius * squareBoost,
        y,
        Math.sin(theta) * radius * squareBoost
      );
      uvs.push(an, rn);
    }
  }

  const row = radialSegs + 1;
  for (let r = 0; r < ringSegs; r++) {
    for (let a = 0; a < radialSegs; a++) {
      const p0 = r * row + a;
      const p1 = (r + 1) * row + a;
      const p2 = (r + 1) * row + (a + 1);
      const p3 = r * row + (a + 1);
      indices.push(p0, p1, p3, p1, p2, p3);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}
