import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { IdleAnimation, SkinViewer } from 'skinview3d';
import { COSMETICS, normalizeCosmetics } from '@shared/cosmetics.mjs';
import defaultSkin from '../assets/default-skin.png';
import haloTexture from '../assets/cosmetics/halo.png';
import wingsTexture from '../assets/cosmetics/wings.png';
import crownTexture from '../assets/cosmetics/crown.png';
import auraTexture from '../assets/cosmetics/aura.png';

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
        if (!root) return;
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
    if (!root || !ready) return;
    for (const child of [...root.children]) {
      root.remove(child);
      disposeObject(child);
    }
    for (const id of normalizeCosmetics(cosmetics)) {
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
