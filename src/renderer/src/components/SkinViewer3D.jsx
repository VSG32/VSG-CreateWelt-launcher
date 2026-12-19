import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { IdleAnimation, SkinViewer } from 'skinview3d';
import { COSMETICS, normalizeCosmetics } from '@shared/cosmetics.mjs';
import defaultSkin from '../assets/default-skin.png';

const COSMETIC_MAP = new Map(COSMETICS.map((item) => [item.id, item]));

function disposeObject(object) {
  object.traverse((child) => {
    if (child.geometry) child.geometry.dispose();
    if (child.material) {
      const materials = Array.isArray(child.material) ? child.material : [child.material];
      for (const material of materials) {
        if (material.map) material.map.dispose();
        material.dispose();
      }
    }
  });
}

function createHalo(color, outer) {
  const group = new THREE.Group();
  group.userData.kind = 'halo';
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(4.3, 0.42, 8, 32),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, depthWrite: false })
  );
  ring.rotation.x = Math.PI / 2;
  group.add(ring);
  const glow = new THREE.Mesh(
    new THREE.TorusGeometry(5.0, 1.15, 6, 32),
    new THREE.MeshBasicMaterial({ color: outer, transparent: true, opacity: 0.14, depthWrite: false })
  );
  glow.rotation.x = Math.PI / 2;
  group.add(glow);
  group.position.set(0, 17.6, 0);
  return group;
}

function createWings(color, outer) {
  const group = new THREE.Group();
  group.userData.kind = 'wings';
  for (const side of [-1, 1]) {
    const shape = new THREE.Shape();
    shape.moveTo(0, 0);
    shape.lineTo(side * 2.4, 1.8);
    shape.lineTo(side * 4.4, 2.6);
    shape.lineTo(side * 6.6, 6.6);
    shape.lineTo(side * 4.6, 7.4);
    shape.lineTo(side * 3.0, 5.8);
    shape.lineTo(side * 1.5, 6.6);
    shape.lineTo(side * 0.7, 4.3);
    shape.lineTo(0, 2.1);
    shape.closePath();
    const geometry = new THREE.ExtrudeGeometry(shape, {
      depth: 0.42,
      bevelEnabled: true,
      bevelSize: 0.08,
      bevelThickness: 0.08,
      bevelSegments: 1,
      steps: 1,
      curveSegments: 4
    });
    const mesh = new THREE.Mesh(
      geometry,
      new THREE.MeshStandardMaterial({
        color,
        emissive: outer,
        emissiveIntensity: 0.35,
        metalness: 0.15,
        roughness: 0.55,
        transparent: true,
        opacity: 0.8,
        side: THREE.DoubleSide
      })
    );
    mesh.position.set(side * 1.2, 3.8, -2.6);
    mesh.rotation.y = Math.PI + side * 0.25;
    mesh.userData.side = side;
    group.add(mesh);
    const edge = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(shape.getPoints()),
      new THREE.LineBasicMaterial({ color: outer, transparent: true, opacity: 0.85 })
    );
    edge.position.copy(mesh.position);
    edge.rotation.copy(mesh.rotation);
    edge.userData.side = side;
    group.add(edge);
  }
  return group;
}

function createHat(color, outer) {
  const group = new THREE.Group();
  group.userData.kind = 'hat';
  const crown = new THREE.Mesh(
    new THREE.CylinderGeometry(3.4, 4.1, 2.4, 8, 1, false),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.95 })
  );
  group.add(crown);
  const rim = new THREE.Mesh(
    new THREE.TorusGeometry(3.9, 0.3, 6, 20),
    new THREE.MeshBasicMaterial({ color: outer, transparent: true, opacity: 0.95 })
  );
  rim.rotation.x = Math.PI / 2;
  rim.position.y = -1.2;
  group.add(rim);
  group.position.set(0, 17.8, 0);
  group.rotation.y = Math.PI / 8;
  return group;
}

function createAura(color, outer) {
  const group = new THREE.Group();
  group.userData.kind = 'aura';
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(7.2, 0.28, 6, 40),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.38, depthWrite: false })
  );
  ring.rotation.x = Math.PI / 2;
  group.add(ring);
  const glow = new THREE.Mesh(
    new THREE.TorusGeometry(7.8, 0.9, 6, 40),
    new THREE.MeshBasicMaterial({ color: outer, transparent: true, opacity: 0.12, depthWrite: false })
  );
  glow.rotation.x = Math.PI / 2;
  group.add(glow);
  group.position.y = -15.85;
  return group;
}

function createCosmetic(id) {
  const item = COSMETIC_MAP.get(id);
  if (!item) return null;
  const [color, outer] = item.colors;
  switch (item.shape) {
    case 'halo':
      return createHalo(color, outer);
    case 'wings':
      return createWings(color, outer);
    case 'hat':
      return createHat(color, outer);
    case 'aura':
      return createAura(color, outer);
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
