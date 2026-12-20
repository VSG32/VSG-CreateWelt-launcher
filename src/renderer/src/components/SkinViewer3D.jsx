import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { IdleAnimation, SkinViewer } from 'skinview3d';
import { COSMETICS, normalizeCosmetics } from '@shared/cosmetics.mjs';
import defaultSkin from '../assets/default-skin.png';
import { cosmeticRig, sample } from '../lib/cosmeticMesh.mjs';

const models = import.meta.glob('../assets/cosmetics/*.geo.json', { eager: true, import: 'default' });
const textures = import.meta.glob('../assets/cosmetics/*.png', { eager: true, import: 'default' });
const catalog = new Map(COSMETICS.map(item => [item.id, item]));

function disposeObject(object) {
  object.traverse((child) => {
    if (child.geometry && !child.isSprite) child.geometry.dispose();
    if (child.material) {
      const materials = Array.isArray(child.material) ? child.material : [child.material];
      for (const material of materials) {
        material.dispose();
      }
    }
  });
}

function loadTexture(model) {
  const texture = new THREE.TextureLoader().load(textures['../assets/cosmetics/' + model + '.png']);
  texture.magFilter = texture.minFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  // SkinViewer disables Three color management and renders its skin atlas without conversion.
  texture.colorSpace = THREE.NoColorSpace;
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

function attachItem(player, item) {
  const map = loadTexture(item.model);
  const object = new THREE.Group();
  object.name = item.id;
  const dispose = () => {
    object.removeFromParent();
    disposeObject(object);
    map.dispose();
  };
  if (item.slot === 'aura') {
    // Simulate alternating footsteps on the stand. In game the trail stays in world space.
    const stars = Array.from({ length: 12 }, () => {
      const spark = new THREE.Sprite(new THREE.SpriteMaterial({
        map, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending
      }));
      spark.renderOrder = 3;
      object.add(spark);
      return spark;
    });
    player.add(object);
    return {
      dispose,
      animate(seconds) {
        object.position.y = -player.position.y;
        stars.forEach((star, i) => {
          const step = Math.floor(i / 3);
          const phase = (seconds / 1.12 + step / 4) % 1;
          const side = step % 2 ? 1 : -1;
          const drift = i % 3;
          star.position.set(side * (2.6 + drift * 1.6 + phase * 2), -15.4 + phase * (3 + drift * 2), 3 - phase * 10);
          star.scale.setScalar((drift === 1 ? 3.8 : 2.6) * (1 - 0.6 * phase));
          star.material.opacity = Math.min(1, phase * 10) * (1 - phase * phase);
        });
      }
    };
  }

  const source = models['../assets/cosmetics/' + item.model + '.geo.json'];
  const { bones, duration } = cosmeticRig(source, item.slot);
  const material = new THREE.MeshLambertMaterial({ map, transparent: true, alphaTest: 0.05, side: THREE.DoubleSide });
  // skinview3d centres the body six pixels below the neck. Minecraft uses the neck as origin.
  const head = item.slot === 'hat';
  object.position.y = head ? 0 : 6;
  object.scale.set(1, -1, -1);
  (head ? player.skin.head : player.skin.body).add(object);
  const mount = new THREE.Group();
  object.add(mount);

  const joints = [];
  const animated = [];
  for (const bone of bones) {
    const joint = new THREE.Group();
    joint.name = bone.name;
    joint.position.fromArray(bone.offset);
    joint.rotation.set(...bone.rotation.map(THREE.MathUtils.degToRad), 'ZYX');
    (joints[bone.parent] || mount).add(joint);
    joints.push(joint);
    if (bone.turn.length || bone.move.length) animated.push({ joint, bone, rest: joint.quaternion.clone() });
    const geometry = boneGeometry(bone);
    if (geometry) {
      const part = new THREE.Mesh(geometry, material);
      part.castShadow = part.receiveShadow = true;
      joint.add(part);
    }
  }
  return {
    dispose,
    animate(seconds, lift, shift, tilt) {
      if (head) {
        mount.position.set(shift, -8.55 - lift, 0);
        mount.rotation.z = THREE.MathUtils.degToRad(tilt);
      }
      if (!duration) return;
      const t = seconds % duration;
      for (const { joint, bone, rest } of animated) {
        joint.position.y = bone.offset[1] - sample(bone.move, t, 1) + (head && bone.parent < 0 ? 8 : 0);
        joint.quaternion.copy(rest);
        joint.rotateY(THREE.MathUtils.degToRad(sample(bone.turn, t, 1)));
      }
    }
  };
}

function frame(viewer, width, height, wide) {
  viewer.width = width;
  viewer.height = height;
  const half = wide ? 36 : 13;
  const targetY = 4;
  viewer.controls.target.set(0, targetY, 0);
  viewer.camera.position.y -= targetY;
  viewer.zoom = Math.min(0.54, 16.5 * width / (half * height));
  viewer.camera.position.y += targetY;
  viewer.controls.update();
}

export default function SkinViewer3D({ skin, cape, model = 'classic', cosmetics = [], className = '' }) {
  const canvasRef = useRef(null);
  const holderRef = useRef(null);
  const viewerRef = useRef(null);
  const attachments = useRef([]);
  const motionRef = useRef({ mode: 'idle', start: 0 });
  const [motion, setMotion] = useState('idle');
  const wide = useRef(false);
  const [rotating, setRotating] = useState(!window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const selection = normalizeCosmetics(cosmetics).join(',');
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [skinError, setSkinError] = useState(false);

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
        background: 0x101825,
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
    viewer.autoRotate = rotating;
    viewer.autoRotateSpeed = 0.55;
    viewer.controls.enablePan = false;
    viewer.controls.addEventListener('start', () => {
      viewer.autoRotate = false;
      setRotating(false);
    });
    viewer.controls.minDistance = 18;
    viewer.controls.maxDistance = 185;
    viewer.controls.target.set(0, 4, 0);
    viewer.controls.update();
    viewer.cameraLight.intensity = 0.55;
    viewer.globalLight.intensity = 2.75;
    viewer.camera.position.set(13, 7, 54);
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

    viewer.animation.speed = 0.55;
    viewer.animation.addAnimation(player => {
      const now = performance.now() / 1000;
      const mode = motionRef.current.mode;
      const elapsed = now - motionRef.current.start;
      const run = mode === 'run';
      const moving = run || mode === 'walk';
      const stride = moving ? Math.sin(elapsed * (run ? 13 : 8)) : 0;
      const jumpTime = mode === 'jump' ? elapsed % 1.65 : 0;
      const airborne = Math.min(1, jumpTime / 0.72);
      const jump = Math.sin(airborne * Math.PI);
      const swing = stride * (run ? 0.94 : 0.48) + jump * 0.36;
      player.skin.leftLeg.rotation.x = swing;
      player.skin.rightLeg.rotation.x = -swing;
      player.skin.leftArm.rotation.x = -swing;
      player.skin.rightArm.rotation.x = swing;
      player.position.y = jump * 4.4 + (moving ? Math.abs(stride) * 0.42 : 0);
      const impact = jumpTime > 0.72 && jumpTime < 1.04 ? Math.sin((jumpTime - 0.72) / 0.32 * Math.PI) : 0;
      const lift = (moving ? 0.12 + stride * stride * 0.4 : 0)
        + Math.max(0, Math.sin(Math.min(1, jumpTime / 0.52) * Math.PI)) * 1.55 + impact * 0.52;
      const shift = (run ? 0.68 : 0) + stride * 0.16;
      const tilt = (run ? 5.5 : 0) + stride * 2.1;
      for (const part of attachments.current) part.animate?.(now, lift, shift, tilt);
    });

    const resize = () => {
      if (!viewerRef.current || !holderRef.current) return;
      const width = Math.max(240, holderRef.current.clientWidth || 320);
      const height = Math.max(280, holderRef.current.clientHeight || 340);
      frame(viewer, width, height, wide.current);
    };
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(resize) : null;
    observer?.observe(holder);
    resize();
    setReady(true);

    return () => {
      observer?.disconnect();
      for (const part of attachments.current) part.dispose();
      attachments.current = [];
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
    let active = true;
    setSkinError(false);
    try {
      Promise.resolve(viewer.loadSkin(skin || defaultSkin, { model: model === 'slim' ? 'slim' : 'default' })).catch(() => { if (active) setSkinError(true); });
      Promise.resolve(viewer.loadCape(cape || null)).then(() => {
        if (wide.current) viewer.playerObject.cape.visible = false;
      }).catch(() => {});
    } catch {
      setSkinError(true);
    }
    return () => { active = false; };
  }, [skin, cape, model, ready]);

  useEffect(() => {
    const viewer = viewerRef.current;
    const holder = holderRef.current;
    if (!viewer || !ready || !holder) return;
    if (!selection) {
      motionRef.current = { mode: 'idle', start: 0 };
      setMotion('idle');
    }
    const items = selection ? selection.split(',').map(id => catalog.get(id)) : [];
    attachments.current = items.map(item => attachItem(viewer.playerObject, item));
    const wings = items.some(item => item.slot === 'wings');
    if (wings !== wide.current) {
      wide.current = wings;
      frame(viewer, holder.clientWidth, holder.clientHeight, wings);
    }
    viewer.playerObject.cape.visible = Boolean(cape) && !wings;
    return () => {
      for (const part of attachments.current) part.dispose();
      attachments.current = [];
    };
  }, [selection, ready, cape]);

  function view(angle) {
    const viewer = viewerRef.current;
    if (!viewer) return;
    viewer.autoRotate = false;
    viewer.playerWrapper.rotation.y = 0;
    setRotating(false);
    const distance = viewer.camera.position.distanceTo(viewer.controls.target);
    viewer.camera.position.set(Math.sin(angle), 0.08, Math.cos(angle)).setLength(distance).add(viewer.controls.target);
    viewer.controls.update();
  }

  if (failed) {
    return (
      <div className={`skin3d-fallback ${className}`}>
        <img src={skin || defaultSkin} alt="Скин" className="skin3d-fallback-img" />
        <span>WebGL недоступен — показано 2D-превью</span>
      </div>
    );
  }

  return (
    <div ref={holderRef} className={`skin3d-shell ${className}`} data-cosmetics={selection}>
      <canvas ref={canvasRef} className="skin3d-canvas" />
      {skinError && <div role="alert" className="absolute top-2 inset-x-2 text-center text-xs text-amber-300">Не удалось загрузить скин. Проверьте размер PNG.</div>}
      {selection && (
        <div className="view-controls motion-controls" aria-label="Движение персонажа">
          {[['idle','Покой'],['walk','Ходьба'],['run','Бег'],['jump','Прыжок']].map(([mode,label]) => (
            <button type="button" key={mode} aria-pressed={motion === mode} onClick={() => {
              motionRef.current = { mode, start: performance.now() / 1000 };
              setMotion(mode);
            }}>{label}</button>
          ))}
        </div>
      )}
      <div className="view-controls camera-controls">
        <button type="button" onClick={() => view(0)}>Спереди</button>
        <button type="button" onClick={() => view(Math.PI / 2)}>Сбоку</button>
        <button type="button" onClick={() => view(Math.PI)}>Сзади</button>
        <button type="button" aria-pressed={rotating} onClick={() => {
          viewerRef.current.autoRotate = !rotating;
          setRotating(!rotating);
        }}>360°</button>
      </div>
    </div>
  );
}
