// main.js — wire everything together.
import * as THREE from 'three';
import { buildSky, buildTerrain, buildClouds, buildLights } from './world.js';
import { PLANE_BUILDERS } from './planes.js';
import { FlightController } from './controls.js';
import { HUD, injectEuler } from './hud.js';

injectEuler(THREE.Euler);

const canvas = document.getElementById('scene');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xb8d4e8, 800, 5500);

const camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.5, 12000);

// --- world ---
buildSky(scene);
buildTerrain(scene);
buildClouds(scene);
buildLights(scene);

// --- aircraft swap helper ---
let currentPlane = null;
let currentPlaneKey = '747';
const controller = new FlightController();
const hud = new HUD();

function loadPlane(key) {
  if (currentPlane) scene.remove(currentPlane);
  const builder = PLANE_BUILDERS[key];
  if (!builder) return;
  currentPlane = builder();
  scene.add(currentPlane);
  controller.setSpecs(currentPlane.userData.specs);
  hud.setAircraftName(currentPlane.userData.name);
  currentPlaneKey = key;
}
loadPlane('747');

// --- camera modes ---
let cameraMode = 'chase'; // 'chase' | 'cockpit' | 'orbit'
let orbitT = 0;

function updateCamera(dt, telemetry) {
  if (!currentPlane) return;
  const planePos = currentPlane.position;
  const planeQuat = currentPlane.quaternion;

  if (cameraMode === 'chase') {
    // behind & above plane in body frame
    const offset = new THREE.Vector3(0, 6, -22).applyQuaternion(planeQuat);
    const target = planePos.clone().add(offset);
    camera.position.lerp(target, Math.min(1, dt * 5));
    const lookAt = new THREE.Vector3(0, 1, 8).applyQuaternion(planeQuat).add(planePos);
    camera.lookAt(lookAt);
  } else if (cameraMode === 'cockpit') {
    // inside the nose
    const offset = new THREE.Vector3(0, 1.6, 8).applyQuaternion(planeQuat);
    camera.position.copy(planePos).add(offset);
    const lookAt = new THREE.Vector3(0, 1.4, 50).applyQuaternion(planeQuat).add(planePos);
    camera.lookAt(lookAt);
  } else if (cameraMode === 'orbit') {
    orbitT += dt * 0.4;
    const r = 35;
    camera.position.set(
      planePos.x + r * Math.cos(orbitT),
      planePos.y + 8,
      planePos.z + r * Math.sin(orbitT)
    );
    camera.lookAt(planePos);
  }
}

// --- input bindings (non-flight) ---
window.addEventListener('keydown', (e) => {
  if (e.code === 'Digit1') loadPlane('747');
  if (e.code === 'Digit2') loadPlane('A320');
  if (e.code === 'Digit3') loadPlane('B52');
  if (e.code === 'KeyC') {
    const order = ['chase', 'cockpit', 'orbit'];
    cameraMode = order[(order.indexOf(cameraMode) + 1) % order.length];
  }
  if (e.code === 'KeyR') controller.reset();
  if (e.code === 'KeyH') {
    document.getElementById('help').classList.toggle('hidden');
  }
});

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// --- main loop ---
let lastT = performance.now();
function animate(now) {
  const dt = Math.min(0.05, (now - lastT) / 1000);
  lastT = now;

  const telemetry = controller.update(dt);

  if (currentPlane) {
    currentPlane.position.copy(controller.position);
    currentPlane.quaternion.copy(controller.quaternion);
  }

  updateCamera(dt, telemetry);
  hud.update(telemetry, controller.quaternion);

  // crash flash
  if (controller.crashed) {
    document.body.style.background = '#600';
    setTimeout(() => {
      controller.reset();
      document.body.style.background = '#000';
    }, 800);
  }

  renderer.render(scene, camera);
  requestAnimationFrame(animate);
}

// hide loading screen once first frame ready
requestAnimationFrame((t) => {
  lastT = t;
  document.getElementById('loading').classList.add('hidden');
  animate(t);
});

// debug hook for QA / screenshots
window.__sim = {
  controller, camera, scene, loadPlane,
  setCameraMode: (m) => { cameraMode = m; },
  topDown: (height = 80) => {
    if (!currentPlane) return;
    cameraMode = 'manual';
    const p = currentPlane.position;
    camera.position.set(p.x, p.y + height, p.z + 0.1);
    camera.lookAt(p);
  },
  sideView: (dist = 60) => {
    if (!currentPlane) return;
    cameraMode = 'manual';
    const p = currentPlane.position;
    camera.position.set(p.x + dist, p.y + 5, p.z);
    camera.lookAt(p);
  },
  threeQtr: (dist = 60) => {
    if (!currentPlane) return;
    cameraMode = 'manual';
    const p = currentPlane.position;
    camera.position.set(p.x + dist*0.7, p.y + dist*0.4, p.z + dist*0.7);
    camera.lookAt(p);
  },
  liftToAltitude: (alt = 300) => {
    controller.position.y = alt;
    controller.velocity.set(0, 0, 0);
  },
};
