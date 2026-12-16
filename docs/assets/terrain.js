// Shared 3D terrain code for the ePortfolio.
// Usage:  mountTerrain(element, { src: 'path/to/model.glb', mode: 'background' | 'viewer' })
//   background: slow floating model behind the page, no mouse controls
//   viewer:     interactive model inside a box (drag to rotate, scroll/pinch to zoom)
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

export function mountTerrain(el, {
  src,
  mode = 'background',
  label = 'Port of Durban',
  labelAt = [1000, 30, 650],   // label position in model metres (harbour)
  heightBoost = 1.5,           // extra vertical exaggeration on top of the export's
} = {}) {
  const viewer = mode === 'viewer';
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---------- page elements ----------
  const status = document.createElement('div');
  status.className = 'terrain-status';
  status.textContent = 'Loading 3D model…';
  const tag = document.createElement('div');
  tag.className = 'terrain-tag';
  tag.textContent = label;
  el.append(status, tag);

  // ---------- three.js scene ----------
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  el.prepend(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 200);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x445566, 1.6));
  const sun = new THREE.DirectionalLight(0xffffff, 1.6);
  sun.position.set(-6, 10, -4);
  scene.add(sun);

  const pivot = new THREE.Group();   // turns and floats
  const holder = new THREE.Group();  // centres and scales the model
  const marker = new THREE.Object3D();
  pivot.add(holder);
  scene.add(pivot);

  // soft shadow under the floating block
  const sc = document.createElement('canvas');
  sc.width = sc.height = 128;
  const g = sc.getContext('2d');
  const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grd.addColorStop(0, 'rgba(0,0,0,.45)');
  grd.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 128, 128);
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(9, 12),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(sc), transparent: true, depthWrite: false })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = -1.6;
  scene.add(shadow);

  let controls = null;
  if (viewer) {
    controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.minDistance = 4;
    controls.maxDistance = 40;
    controls.maxPolarAngle = 1.45;
    controls.autoRotate = !still;
    controls.autoRotateSpeed = 0.6;
    controls.addEventListener('start', () => { controls.autoRotate = false; });
  }

  // ---------- load the model ----------
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  loader.load(src, gltf => {
    const m = gltf.scene;
    m.traverse(o => {
      if (!o.isMesh || o.material.map) return;
      // flattened base copy (shows through water gaps) = unlit sea; side walls = soil
      if (o.geometry.attributes.normal) {
        o.material = new THREE.MeshBasicMaterial({ color: 0x24495a, side: THREE.DoubleSide });
      } else {
        o.geometry.computeVertexNormals();
        o.material = new THREE.MeshStandardMaterial({ color: 0x6e5a48, roughness: 1, side: THREE.DoubleSide });
      }
    });
    marker.position.set(...labelAt);
    m.add(marker);
    const box = new THREE.Box3().setFromObject(m);
    const size = box.getSize(new THREE.Vector3());
    const mid = box.getCenter(new THREE.Vector3());
    const s = 10 / Math.max(size.x, size.z);
    holder.scale.set(s, s * heightBoost, s);
    holder.position.set(-mid.x * s, -box.min.y * s * heightBoost, -mid.z * s);
    holder.add(m);
    status.remove();
    tag.classList.add('on');
  }, e => {
    const mb = n => (n / 1048576).toFixed(1);
    status.textContent = `Loading 3D model… ${mb(e.loaded || 0)}${e.total ? ' / ' + mb(e.total) : ''} MB`;
  }, () => {
    status.textContent = 'The 3D model could not load.';
  });

  // ---------- layout ----------
  function home() {
    if (viewer) {
      pivot.position.set(0, 0, 0);
      const k = Math.max(1, 1.35 * el.clientHeight / (el.clientWidth || 1)); // step back on tall, narrow screens
      camera.position.set(0, 6.5 * k, 11.5 * k);
      controls.target.set(0, 0, 0);
      controls.update();
    } else {
      const wide = innerWidth > 800;
      pivot.position.x = wide ? 3 : 0;
      camera.position.set(0, 9, wide ? 15 : 21);
      camera.lookAt(0, wide ? 0 : -3.2, 0);
    }
    shadow.position.x = pivot.position.x;
  }

  function resize() {
    const w = el.clientWidth, h = el.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    if (!viewer) home();
  }
  const ro = new ResizeObserver(resize);
  ro.observe(el);
  home();
  resize();

  let px = 0, py = 0;
  if (!viewer) {
    addEventListener('pointermove', e => {
      px = e.clientX / innerWidth - 0.5;
      py = e.clientY / innerHeight - 0.5;
    });
  }

  // ---------- animation ----------
  const clock = new THREE.Clock();
  const v = new THREE.Vector3();
  function frame() {
    const t = clock.getElapsedTime();
    if (viewer) {
      controls.update();
    } else {
      pivot.rotation.y = -0.5 + (still ? 0 : t * 0.04) + scrollY * 0.0012 + px * 0.25;
      pivot.rotation.x = py * 0.08;
      pivot.position.y = still ? 0 : Math.sin(t * 0.7) * 0.12;
    }
    renderer.render(scene, camera);
    if (holder.children.length) {
      marker.getWorldPosition(v).project(camera);
      const x = (v.x * 0.5 + 0.5) * el.clientWidth;
      const y = (-v.y * 0.5 + 0.5) * el.clientHeight;
      tag.style.transform = `translate(${x - 10}px, ${y - 30}px)`;
    }
  }
  const play = () => renderer.setAnimationLoop(frame);
  const pause = () => renderer.setAnimationLoop(null);
  // save battery: stop drawing when the tab is hidden or the viewer is off screen
  document.addEventListener('visibilitychange', () => (document.hidden ? pause() : play()));
  if (viewer) {
    const io = new IntersectionObserver(([e]) => (e.isIntersecting ? play() : pause()));
    io.observe(el);
  }
  play();

  return {
    reset() {
      home();
      if (controls) controls.autoRotate = !still;
    },
  };
}
