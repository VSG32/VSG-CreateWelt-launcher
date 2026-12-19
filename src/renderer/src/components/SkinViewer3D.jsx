import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { IdleAnimation, SkinViewer } from 'skinview3d';
import { COSMETICS, normalizeCosmetics } from '@shared/cosmetics.mjs';
import defaultSkin from '../assets/default-skin.png';
import haloTexture from '../assets/cosmetics/halo.png';
import wingsTexture from '../assets/cosmetics/wings.png';
import crownTexture from '../assets/cosmetics/crown.png';
import auraTexture from '../assets/cosmetics/aura.png';
import wingsDemonGeo from '../assets/cosmetics/wings_demon.geo.json';
import wingsDemonTexture from '../assets/cosmetics/wings_demon.png';
import wingsVioletGeo from '../assets/cosmetics/wings_violet.geo.json';
import wingsVioletTexture from '../assets/cosmetics/wings_violet.png';
import crownGeo from '../assets/cosmetics/crown.geo.json';
import { readCosmeticMesh } from '../lib/cosmeticMesh';

const COSMETIC_MAP = new Map(COSMETICS.map((item) => [item.id, item]));

function disposeObject(object) {
  object.traverse((child) => {
    if (child.geometry) child.geometry.dispose();
    if (child.material) {
      const materials = Array.isArray(child.material) ? child.material : [child.material];
      for (const material of materials) {
        material.dispose();
      }
    }
  });
}

const COSMETIC_TEXTURES = {
  halo: haloTexture,
  wings: wingsTexture,
  hat: crownTexture,
  aura: auraTexture
};

const textureCache = new Map();

function textureFor(shape) {
  if (textureCache.has(shape)) return textureCache.get(shape);
  const texture = new THREE.TextureLoader().load(COSMETIC_TEXTURES[shape]);
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  textureCache.set(shape, texture);
  return texture;
}

function cosmeticMaterial(shape, color, additive = false) {
  const tint = new THREE.Color(color || '#ffffff');
  if (additive) tint.multiplyScalar(2.2);
  return new THREE.MeshBasicMaterial({
    map: textureFor(shape),
    color: tint,
    transparent: true,
    opacity: 0.95,
    side: THREE.DoubleSide,
    alphaTest: 0.15,
    depthWrite: false,
    toneMapped: false,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending
  });
}

const REFERENCE_MODELS = {
  wings_cyan: { geo: wingsDemonGeo, texture: wingsDemonTexture, attach: 'body', position: [0, 13, 0], scale: [0.9, 0.9, -0.9], kind: 'wings' },
  wings_emerald: { geo: wingsDemonGeo, texture: wingsDemonTexture, attach: 'body', position: [0, 13, 0], scale: [0.9, 0.9, -0.9], kind: 'wings' },
  wings_void: { geo: wingsVioletGeo, texture: wingsVioletTexture, attach: 'body', position: [0, 22, 0], scale: [0.9, 0.9, -0.9], kind: 'wings' },
  hat_crown: { geo: crownGeo, texture: crownTexture, attach: 'head', position: [0, 12, 0], scale: [1.1, 1.1, -1.1], kind: 'hat' },
  halo_cyan: { geo: crownGeo, texture: crownTexture, attach: 'head', position: [0, 12, 0], scale: [1.2, 1.2, -1.2], kind: 'halo' },
  halo_emerald: { geo: crownGeo, texture: crownTexture, attach: 'head', position: [0, 12, 0], scale: [1.2, 1.2, -1.2], kind: 'halo' },
  halo_amber: { geo: crownGeo, texture: crownTexture, attach: 'head', position: [0, 12, 0], scale: [1.2, 1.2, -1.2], kind: 'halo' }
};

const modelTextureCache = new Map();

function modelTexture(url) {
  if (modelTextureCache.has(url)) return modelTextureCache.get(url);
  const texture = new THREE.TextureLoader().load(url);
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  texture.colorSpace = THREE.SRGBColorSpace;
  modelTextureCache.set(url, texture);
  return texture;
}

function boneGeometry(bone) {
  if (!bone.quads.length) return null;
  const positions = new Float32Array(bone.quads.length * 18);
  const uvs = new Float32Array(bone.quads.length * 12);
  let at = 0;
  let uvAt = 0;
  for (const quad of bone.quads) {
    for (const corner of [0, 1, 2, 0, 2, 3]) {
      positions[at++] = quad.positions[corner * 3];
      positions[at++] = quad.positions[corner * 3 + 1];
      positions[at++] = quad.positions[corner * 3 + 2];
      uvs[uvAt++] = quad.uvs[corner * 2];
      uvs[uvAt++] = 1 - quad.uvs[corner * 2 + 1];
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geometry.computeVertexNormals();
  return geometry;
}

function buildReferenceModel(def) {
  const mesh = readCosmeticMesh(def.geo, 0.02);
  if (!mesh) return null;
  const quads = mesh.bones.flatMap((bone) => bone.quads);
  if (!quads.length) return null;
  const positions = new Float32Array(quads.length * 18);
  const uvs = new Float32Array(quads.length * 12);
  let at = 0;
  let uvAt = 0;
  for (const quad of quads) {
    for (const corner of [0, 1, 2, 0, 2, 3]) {
      positions[at++] = quad.positions[corner * 3];
      positions[at++] = quad.positions[corner * 3 + 1];
      positions[at++] = quad.positions[corner * 3 + 2];
      uvs[uvAt++] = quad.uvs[corner * 2];
      uvs[uvAt++] = 1 - quad.uvs[corner * 2 + 1];
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geometry.computeVertexNormals();
  const material = new THREE.MeshLambertMaterial({
    map: modelTexture(def.texture),
    transparent: true,
    alphaTest: 0.05,
    side: THREE.DoubleSide
  });
  const root = new THREE.Group();
  const [sx, sy, sz] = def.scale || [1, 1, -1];
  root.scale.set(sx, sy, sz);
  root.position.set(def.position?.[0] || 0, def.position?.[1] || 0, def.position?.[2] || 0);
  root.userData.kind = def.kind;
  root.name = 'vsg-cosmetic-' + def.kind;
  root.add(new THREE.Mesh(geometry, material));
  return { object: root, attach: def.attach || 'playerObject', kind: def.kind };
}
function createHalo(item) {
  const group = new THREE.Group();
  group.userData.kind = 'halo';
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(13, 13), cosmeticMaterial('halo', '#ffffff', true));
  plane.rotation.x = -Math.PI / 2;
  plane.renderOrder = 5;
  group.add(plane);
  group.position.set(0, 17.7, 0);
  return group;
}

function createWings(item) {
  const group = new THREE.Group();
  group.userData.kind = 'wings';
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(15, 15), cosmeticMaterial('wings', '#ffffff', false));
  plane.rotation.y = Math.PI;
  plane.renderOrder = 4;
  group.add(plane);
  group.position.set(0, 3.8, -2.75);
  return group;
}

function createHat(item) {
  const group = new THREE.Group();
  group.userData.kind = 'hat';
  const geometry = new THREE.PlaneGeometry(7, 5.0);
  for (let index = 0; index < 2; index += 1) {
    const plane = new THREE.Mesh(geometry, cosmeticMaterial('hat', '#ffffff', false));
    plane.rotation.y = index * Math.PI / 2;
    plane.renderOrder = 4;
    group.add(plane);
  }
  group.position.set(0, 17.8, 0);
  return group;
}

function createAura(item) {
  const group = new THREE.Group();
  group.userData.kind = 'aura';
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(20, 20), cosmeticMaterial('aura', '#ffffff', true));
  plane.rotation.x = -Math.PI / 2;
  plane.renderOrder = 3;
  group.add(plane);
  group.position.set(0, -15.9, 0);
  return group;
}

function createCosmetic(id) {
  const item = COSMETIC_MAP.get(id);
  if (!item) return null;
  switch (item.shape) {
    case 'halo':
      return createHalo(item);
    case 'wings':
      return createWings(item);
    case 'hat':
      return createHat(item);
    case 'aura':
      return createAura(item);
    default:
      return null;
  }
}

export default function SkinViewer3D({ skin, cape, model = 'classic', cosmetics = [], className = '' }) {
  const canvasRef = useRef(null);
  const holderRef = useRef(null);
  const viewerRef = useRef(null);
  const cosmeticRootRef = useRef(null);
  const referenceObjectsRef = useRef([]);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    const holder = holderRef.current;
    if (!canvas || !holder) return undefined;
    let viewer;
    try {
      viewer = new SkinViewer({
        canvas,
        width: Math.max(240, holder.clientWidth || 320),
        height: Math.max(280, holder.clientHeight || 340),
        background: 0x0b0e14,
        enableControls: true,
        animation: new IdleAnimation(),
        fov: 42,
        zoom: 0.9
      });
    } catch (error) {
      console.warn('WebGL skin viewer unavailable:', error);
      setFailed(true);
      return undefined;
    }
    viewerRef.current = viewer;
    if (typeof window !== 'undefined') window.__VSG_SKIN_VIEWER__ = viewer;
    viewer.autoRotate = true;
    viewer.autoRotateSpeed = 0.55;
    viewer.controls.enablePan = false;
    viewer.controls.minDistance = 18;
    viewer.controls.maxDistance = 90;
    viewer.controls.target.set(0, 0, 0);
    viewer.controls.update();
    viewer.cameraLight.intensity = 0.55;
    viewer.globalLight.intensity = 2.6;
    viewer.zoom = 0.85;
    viewer.renderer.shadowMap.enabled = true;
    viewer.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const decor = new THREE.Group();
    const podium = new THREE.Mesh(
      new THREE.CylinderGeometry(9.6, 10.8, 1.4, 48),
      new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.88, metalness: 0.16 })
    );
    podium.position.y = -16.7;
    podium.receiveShadow = true;
    decor.add(podium);

    const podiumRim = new THREE.Mesh(
      new THREE.TorusGeometry(9.7, 0.16, 8, 64),
      new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.55, depthWrite: false })
    );
    podiumRim.rotation.x = Math.PI / 2;
    podiumRim.position.y = -15.9;
    decor.add(podiumRim);

    const contact = new THREE.Mesh(
      new THREE.CircleGeometry(7.8, 48),
      new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.32, depthWrite: false })
    );
    contact.rotation.x = -Math.PI / 2;
    contact.position.y = -15.88;
    decor.add(contact);
    viewer.scene.add(decor);

    const rimLight = new THREE.PointLight(0x38bdf8, 1.15, 90, 2);
    rimLight.position.set(-18, 22, -26);
    viewer.scene.add(rimLight);
    const fillLight = new THREE.PointLight(0x6366f1, 0.7, 80, 2);
    fillLight.position.set(24, 8, 18);
    viewer.scene.add(fillLight);

    const keyLight = new THREE.DirectionalLight(0xffffff, 1.4);
    keyLight.position.set(18, 44, 28);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(512, 512);
    keyLight.shadow.camera.left = -24;
    keyLight.shadow.camera.right = 24;
    keyLight.shadow.camera.top = 24;
    keyLight.shadow.camera.bottom = -24;
    viewer.scene.add(keyLight);

    viewer.playerObject.traverse((child) => {
      if (child.isMesh) {
        child.castShadow = true;
        child.receiveShadow = true;
      }
    });

    if (viewer.animation) {
      viewer.animation.speed = 0.55;
      viewer.animation.addAnimation((player, progress) => {
        const root = cosmeticRootRef.current;
        if (root) {
          for (const child of root.children) {
            switch (child.userData.kind) {
              case 'halo':
                child.rotation.y = progress * 0.45;
                break;
              case 'wings':
                child.rotation.z = Math.sin(progress * 1.6) * 0.08;
                break;
              case 'aura':
                child.rotation.y = -progress * 0.3;
                child.scale.setScalar(1 + Math.sin(progress * 1.8) * 0.025);
                break;
              case 'hat':
                child.rotation.y = Math.PI / 8 + Math.sin(progress * 0.8) * 0.12;
                break;
              default:
                break;
            }
          }
        }
        for (const item of referenceObjectsRef.current) {
          if (item.kind === 'wings') item.object.rotation.z = Math.sin(progress * 1.6) * 0.035;
          if (item.kind === 'hat' || item.kind === 'halo') item.object.rotation.y = Math.sin(progress * 0.8) * 0.06;
        }
      });
    }
    const root = new THREE.Group();
    viewer.playerObject.add(root);
    cosmeticRootRef.current = root;

    const resize = () => {
      if (!viewerRef.current || !holderRef.current) return;
      const width = Math.max(240, holderRef.current.clientWidth || 320);
      const height = Math.max(280, holderRef.current.clientHeight || 340);
      viewerRef.current.width = width;
      viewerRef.current.height = height;
    };
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(resize) : null;
    observer?.observe(holder);
    resize();
    setReady(true);

    return () => {
      observer?.disconnect();
      cosmeticRootRef.current = null;
      referenceObjectsRef.current = [];
      viewerRef.current = null;
      if (typeof window !== 'undefined' && window.__VSG_SKIN_VIEWER__ === viewer) delete window.__VSG_SKIN_VIEWER__;
      try {
        viewer.scene.remove(decor, rimLight, fillLight, keyLight);
        disposeObject(decor);
        if (keyLight.shadow?.map) keyLight.shadow.map.dispose();
        viewer.dispose();
      } catch {
        // ignore disposal errors
      }
    };
  }, []);

  useEffect(() => {
    const viewer = viewerRef.current;
    if (!viewer || !ready) return;
    try {
      Promise.resolve(viewer.loadSkin(skin || defaultSkin, { model: model === 'slim' ? 'slim' : 'default' })).catch(() => {});
      Promise.resolve(viewer.loadCape(cape || null)).catch(() => {});
    } catch {
      // keep the last valid texture
    }
  }, [skin, cape, model, ready]);

  useEffect(() => {
    const root = cosmeticRootRef.current;
    const viewer = viewerRef.current;
    if (!root || !viewer || !ready) return;
    for (const child of [...root.children]) {
      root.remove(child);
      disposeObject(child);
    }
    for (const item of referenceObjectsRef.current) {
      item.object.parent?.remove(item.object);
      disposeObject(item.object);
    }
    referenceObjectsRef.current = [];
    for (const id of normalizeCosmetics(cosmetics)) {
      const def = REFERENCE_MODELS[id];
      if (def) {
        const built = buildReferenceModel(def);
        if (built) {
          const part = built.attach === 'body' ? viewer.playerObject.skin.body : built.attach === 'head' ? viewer.playerObject.skin.head : viewer.playerObject;
          part.add(built.object);
          referenceObjectsRef.current.push(built);
          if (typeof window !== 'undefined') window.__VSG_COSMETIC_REFS__ = referenceObjectsRef.current;
          continue;
        }
      }
      const object = createCosmetic(id);
      if (object) root.add(object);
    }
  }, [cosmetics, ready]);

  if (failed) {
    return (
      <div className={`skin3d-fallback ${className}`}>
        <img src={skin || defaultSkin} alt="Скин" className="skin3d-fallback-img" />
        <span>WebGL недоступен — показано 2D-превью</span>
      </div>
    );
  }

  const activeCosmetics = normalizeCosmetics(cosmetics).join(',');

  return (
    <div ref={holderRef} className={`skin3d-shell ${className}`} data-cosmetics={activeCosmetics}>
      <canvas ref={canvasRef} className="skin3d-canvas" />
      <div className="skin3d-hint">ЛКМ — вращение · колесо — зум · авто-вращение</div>
    </div>
  );
}
