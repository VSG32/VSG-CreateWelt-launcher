export const BODY_HEIGHT = 24;

const RAD = Math.PI / 180;
const flipY = (y) => BODY_HEIGHT - y;
const radians = (degrees) => degrees * RAD;

const FACES = [
  { face: 'north', corners: [6, 2, 0, 4] },
  { face: 'south', corners: [3, 7, 5, 1] },
  { face: 'east', corners: [7, 6, 4, 5] },
  { face: 'west', corners: [2, 3, 1, 0] },
  { face: 'up', corners: [7, 3, 2, 6] },
  { face: 'down', corners: [4, 0, 1, 5] }
];

function turnInModel(point, pivot, angles) {
  let x = point[0] - (pivot[0] || 0);
  let y = point[1] - (pivot[1] || 0);
  let z = point[2] - (pivot[2] || 0);
  let cos = Math.cos(radians(angles[0]));
  let sin = Math.sin(radians(angles[0]));
  [y, z] = [y * cos - z * sin, y * sin + z * cos];
  cos = Math.cos(radians(angles[1]));
  sin = Math.sin(radians(angles[1]));
  [x, z] = [x * cos + z * sin, -x * sin + z * cos];
  cos = Math.cos(radians(angles[2]));
  sin = Math.sin(radians(angles[2]));
  [x, y] = [x * cos - y * sin, x * sin + y * cos];
  return [x + (pivot[0] || 0), y + (pivot[1] || 0), z + (pivot[2] || 0)];
}

function boxUv(face, u, v, size) {
  const [sx, sy, sz] = [Math.abs(size[0] || 0), Math.abs(size[1] || 0), Math.abs(size[2] || 0)];
  switch (face) {
    case 'up':
      return [u + sz, v, u + sz + sx, v + sz];
    case 'down':
      return [u + sz + sx, v + sz, u + sz + sx + sx, v];
    case 'west':
      return [u, v + sz, u + sz, v + sz + sy];
    case 'north':
      return [u + sz, v + sz, u + sz + sx, v + sz + sy];
    case 'east':
      return [u + sz + sx, v + sz, u + sz + sx + sz, v + sz + sy];
    default:
      return [u + sz + sx + sz, v + sz, u + sz + sx + sz + sx, v + sz + sy];
  }
}

function fileFace(face) {
  if (face === 'east') return 'west';
  if (face === 'west') return 'east';
  return face;
}

export function faceOutside(rect, texW, texH) {
  const [u1 = 0, v1 = 0, u2 = 0, v2 = 0] = rect;
  const edge = 1e-4;
  return (
    Math.max(u1, u2) / texW <= edge ||
    Math.min(u1, u2) / texW >= 1 - edge ||
    Math.max(v1, v2) / texH <= edge ||
    Math.min(v1, v2) / texH >= 1 - edge
  );
}

function defaultExtent(face, size) {
  if (face === 'up' || face === 'down') return [size[0] || 0, size[2] || 0];
  if (face === 'east' || face === 'west') return [size[2] || 0, size[1] || 0];
  return [size[0] || 0, size[1] || 0];
}

function faceRect(cube, face) {
  const uv = cube.uv;
  if (uv && !Array.isArray(uv)) {
    const body = uv[fileFace(face)];
    if (!body || !body.uv) return null;
    const [u, v] = body.uv;
    const size = body.uv_size || defaultExtent(face, cube.size || [0, 0, 0]);
    return [u || 0, v || 0, (u || 0) + (size[0] || 0), (v || 0) + (size[1] || 0)];
  }
  const [u, v] = Array.isArray(uv) ? uv : [0, 0];
  return boxUv(face, u || 0, v || 0, cube.size || [0, 0, 0]);
}

function cubeQuads(cube, bone, pivot, texW, texH, extraInflate) {
  const origin = cube.origin || [0, 0, 0];
  const size = cube.size || [0, 0, 0];
  const inflate = (cube.inflate || 0) + (extraInflate || 0);
  const perFace = Boolean(cube.uv && !Array.isArray(cube.uv));
  const mirror = Boolean(cube.mirror || bone.mirror) && !perFace;

  let x0 = (origin[0] || 0) - inflate;
  let x1 = (origin[0] || 0) + (size[0] || 0) + inflate;
  const y0 = (origin[1] || 0) - inflate;
  const y1 = (origin[1] || 0) + (size[1] || 0) + inflate;
  const z0 = (origin[2] || 0) - inflate;
  const z1 = (origin[2] || 0) + (size[2] || 0) + inflate;
  if (mirror) {
    const swap = x0;
    x0 = x1;
    x1 = swap;
  }

  const corners = [];
  for (let xi = 0; xi < 2; xi += 1) {
    for (let yi = 0; yi < 2; yi += 1) {
      for (let zi = 0; zi < 2; zi += 1) {
        corners.push([xi === 0 ? x0 : x1, yi === 0 ? y0 : y1, zi === 0 ? z0 : z1]);
      }
    }
  }
  const spin = cube.rotation;
  if (spin && spin.some((angle) => angle)) {
    const pivotOfCube = cube.pivot || [0, 0, 0];
    for (const corner of corners) {
      const turned = turnInModel(corner, pivotOfCube, [-(spin[0] || 0), spin[1] || 0, -(spin[2] || 0)]);
      corner[0] = turned[0];
      corner[1] = turned[1];
      corner[2] = turned[2];
    }
  }
  for (const corner of corners) {
    corner[0] -= pivot[0] || 0;
    corner[1] = flipY(corner[1]) - (pivot[1] || 0);
    corner[2] -= pivot[2] || 0;
  }

  const quads = [];
  for (const { face, corners: order } of FACES) {
    const rect = faceRect(cube, face);
    if (!rect || faceOutside(rect, texW, texH)) continue;
    const [u1, v1, u2, v2] = rect;
    const uv = [
      [u2 / texW, v1 / texH],
      [u1 / texW, v1 / texH],
      [u1 / texW, v2 / texH],
      [u2 / texW, v2 / texH]
    ];
    const positions = [];
    const uvs = [];
    for (let at = 0; at < 4; at += 1) {
      const from = mirror ? 3 - at : at;
      const corner = corners[order[from]];
      positions.push(corner[0], corner[1], corner[2]);
      const pair = uv[from];
      uvs.push(pair[0], pair[1]);
    }
    quads.push({ positions, uvs });
  }
  return quads;
}

function isBoundingBox(name) {
  return typeof name === 'string' && name.startsWith('bbox_');
}

function geometryBody(source) {
  const root = source;
  if (!root || typeof root !== 'object') return null;
  const wrapped = root['minecraft:geometry'] ?? root.geometry;
  const geometry = Array.isArray(wrapped)
    ? wrapped[0]
    : wrapped && typeof wrapped === 'object' && 'minecraft:geometry' in wrapped
      ? wrapped['minecraft:geometry'][0]
      : root;
  return geometry || null;
}

export function readCosmeticMesh(source, extraInflate = 0) {
  const geometry = geometryBody(source);
  if (!geometry) return null;
  const description = geometry.description || {};
  const texW = Number(description.texture_width) || 64;
  const texH = Number(description.texture_height) || 64;
  const rawBones = geometry.bones || [];
  if (!Array.isArray(rawBones) || rawBones.length === 0) return null;

  const bones = rawBones.map((bone) => {
    const rawPivot = bone.pivot || [0, 0, 0];
    const pivot = [rawPivot[0] || 0, flipY(rawPivot[1] || 0), rawPivot[2] || 0];
    const rotation = bone.rotation || [0, 0, 0];
    return {
      name: String(bone.name || ''),
      parent: bone.parent ? String(bone.parent) : null,
      pivot,
      rotation: [rotation[0] || 0, rotation[1] || 0, rotation[2] || 0],
      quads: (isBoundingBox(bone.name) ? [] : (bone.cubes || []))
        .filter((cube) => (cube.size || []).some((side) => side !== 0))
        .flatMap((cube) => cubeQuads(cube, bone, pivot, texW, texH, extraInflate))
    };
  });
  return { textureWidth: texW, textureHeight: texH, bones };
}

const ANCHOR_BY_BONE = {
  root: 'root',
  cape: 'cape',
  head: 'head',
  body: 'body',
  arm_left: 'leftArm',
  left_arm: 'leftArm',
  arm_right: 'rightArm',
  right_arm: 'rightArm',
  leg_left: 'leftLeg',
  left_leg: 'leftLeg',
  leg_right: 'rightLeg',
  right_leg: 'rightLeg'
};

const REST = {
  root: [0, 0, 0],
  head: [0, 0, 0],
  body: [0, 0, 0],
  cape: [0, 0, 0],
  rightArm: [-5, 2, 0],
  leftArm: [5, 2, 0],
  rightLeg: [-1.9, 12, 0],
  leftLeg: [1.9, 12, 0]
};

const GROUP_SHIFT = {
  root: 0,
  head: 0,
  body: 6,
  cape: 0,
  rightArm: 0,
  leftArm: 0,
  rightLeg: 0,
  leftLeg: 0
};

function chainOf(bone, byName) {
  const chain = [];
  const seen = new Set();
  let at = bone;
  while (at && !seen.has(at.name)) {
    seen.add(at.name);
    chain.push(at);
    at = at.parent ? byName.get(at.parent) : undefined;
  }
  return chain;
}

function throughEmptyGroups(bone, byName) {
  let name = bone.parent;
  for (let depth = 0; depth < 16 && name && name.toLowerCase() !== 'root'; depth += 1) {
    const parent = byName.get(name);
    if (!parent || parent.quads.length) return false;
    name = parent.parent;
  }
  return true;
}

function anchorOfBone(bone, byName) {
  const own = ANCHOR_BY_BONE[bone.name.toLowerCase()];
  if (!own) return null;
  const parent = bone.parent ? bone.parent.toLowerCase() : null;
  if (!parent || parent === 'root') return own;
  return own === 'cape' && throughEmptyGroups(bone, byName) ? own : null;
}

function anchorOf(bone, byName) {
  for (const link of chainOf(bone, byName)) {
    const anchor = anchorOfBone(link, byName);
    if (anchor) return anchor;
  }
  return null;
}

export const anchorRest = (anchor) => REST[anchor];
export const anchorShift = (anchor) => GROUP_SHIFT[anchor];

export function buildRig(mesh) {
  const byName = new Map(mesh.bones.map((bone) => [bone.name, bone]));
  const indexByName = new Map();
  const bones = [];
  for (const bone of mesh.bones) {
    const own = anchorOfBone(bone, byName);
    const parentBone = bone.parent ? byName.get(bone.parent) : undefined;
    const parentIndex = own || !parentBone ? -1 : (indexByName.get(parentBone.name) ?? -1);
    const anchor = own ?? (parentIndex < 0 ? (anchorOf(bone, byName) ?? 'root') : null);
    const base =
      parentIndex >= 0 && parentBone
        ? [bone.pivot[0] - parentBone.pivot[0], bone.pivot[1] - parentBone.pivot[1], bone.pivot[2] - parentBone.pivot[2]]
        : [bone.pivot[0], bone.pivot[1], bone.pivot[2]];
    const rest = anchor ? REST[anchor] : [0, 0, 0];
    const offset =
      parentIndex >= 0
        ? base
        : [base[0] - (rest[0] || 0), base[1] - (rest[1] || 0), base[2] - (rest[2] || 0)];
    indexByName.set(bone.name, bones.length);
    bones.push({
      name: bone.name,
      parent: parentIndex,
      anchor: parentIndex >= 0 ? null : anchor,
      offset,
      rotation: [bone.rotation[0], bone.rotation[1], bone.rotation[2]],
      quads: bone.quads
    });
  }
  return { bones };
}

function keyframes(track) {
  return Object.entries(track || {}).map(([t, vector]) => [Number(t), ...vector]).sort((a, b) => a[0] - b[0]);
}

// The same 2.12 s stroke for every pair. The shoulder starts the motion and
// the outer joint follows. Deflection is limited by each model's rest angle.
const FLAP = {
  demon_left: [1, 0.63], demon_right: [-1, 0.63],
  wings_neon_2: [1, 0.60], 'wings neon 1': [-1, 0.60],
  shoulder_left: [1, 0.77], shoulder_right: [-1, 0.77],
  fan_left: [1, 0.37], fan_right: [-1, 0.37]
};
const stroke = [[0,-33.5],[0.12,-29],[0.28,-17],[0.48,11.62],[0.72,15.75],
  [0.96,12.49],[1.2,3.38],[1.52,-12.46],[1.76,-24.04],[1.96,-32.2],[2.12,-33.5]];
const follow = [[0,1.26],[0.2,-6.5],[0.36,-8.62],[0.6,2],[0.84,12.68],
  [1.12,17.14],[1.36,17.56],[1.6,11.71],[1.92,5.6],[2.12,1.26]];

function flap(name) {
  const pattern = FLAP[name];
  if (!pattern) return [];
  const [side, amplitude] = pattern;
  const frames = name.startsWith('fan_') ? follow : stroke;
  return frames.map(([time, angle]) => [time, 0, angle * side * amplitude, 0]);
}

export function cosmeticRig(source, slot) {
  const mesh = readCosmeticMesh(source, slot === 'hat' ? 0.04 : 0.01);
  const rig = buildRig(mesh);
  const animation = Object.values(source.animations || {})[0];
  for (const bone of rig.bones) {
    const clip = animation?.bones?.[bone.name];
    bone.turn = clip?.rotation ? keyframes(clip.rotation) : flap(bone.name);
    bone.move = keyframes(clip?.position);
  }
  return { bones: rig.bones, duration: animation?.animation_length || (slot === 'wings' ? 2.12 : 0) };
}

// Current Bedrock clips only animate yaw and vertical position.
export function sample(track, t, axis) {
  if (!track.length) return 0;
  for (let i = 1; i < track.length; i++) {
    const a = track[i - 1], b = track[i];
    if (t <= b[0]) return a[axis + 1] + (b[axis + 1] - a[axis + 1]) * (t - a[0]) / (b[0] - a[0]);
  }
  return track.at(-1)[axis + 1];
}
