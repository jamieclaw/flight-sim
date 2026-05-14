// Flight Sim — Three.js, mobile-friendly
// Controls:
//   Desktop: WASD pitch/roll, QE yaw, ArrowUp/Down throttle, R reset, C camera
//   Mobile:  left joystick = pitch/roll, right joystick = throttle/yaw, tap = camera
import * as THREE from 'three';

// ---------- Setup ----------
const app = document.getElementById('app');
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x87b8e8);
scene.fog = new THREE.Fog(0xbfd9ff, 800, 5500);

const camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.5, 8000);

const renderer = new THREE.WebGLRenderer({ antialias: window.devicePixelRatio < 2, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = false; // perf: skip shadows on mobile
app.appendChild(renderer.domElement);

// ---------- Lights ----------
const sun = new THREE.DirectionalLight(0xfff4e0, 1.1);
sun.position.set(500, 800, 300);
scene.add(sun);
scene.add(new THREE.HemisphereLight(0xbfd9ff, 0x4a6b3a, 0.6));

// ---------- Sky dome (gradient) ----------
{
  const skyGeo = new THREE.SphereGeometry(6000, 32, 16);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    uniforms: {
      top:    { value: new THREE.Color(0x2b6dc4) },
      bottom: { value: new THREE.Color(0xc9e4ff) },
    },
    vertexShader: `varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }`,
    fragmentShader: `uniform vec3 top; uniform vec3 bottom; varying vec3 vP; void main(){ float h = normalize(vP).y * 0.5 + 0.5; gl_FragColor = vec4(mix(bottom, top, smoothstep(0.0, 0.7, h)), 1.); }`,
  });
  scene.add(new THREE.Mesh(skyGeo, skyMat));
}

// ---------- Ground (procedural terrain) ----------
const TERRAIN_SIZE = 8000;
const TERRAIN_SEG = 128;
function makeTerrain() {
  const geo = new THREE.PlaneGeometry(TERRAIN_SIZE, TERRAIN_SIZE, TERRAIN_SEG, TERRAIN_SEG);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    // Multi-octave hills, but flatten near the runway so the plane sits on ground level
    const distToRunway = Math.max(0, Math.sqrt(x*x + Math.max(0, Math.abs(z) - 320) ** 2) - 120);
    const flatten = THREE.MathUtils.smoothstep(distToRunway, 0, 400);
    const h = (Math.sin(x * 0.003) * 18 + Math.cos(z * 0.0024) * 22 + Math.sin((x + z) * 0.006) * 8 + Math.cos(x * 0.011 + z * 0.009) * 4) * flatten;
    pos.setY(i, h);
  }
  geo.computeVertexNormals();

  // Vertex colors based on height with grass near runway
  const colors = new Float32Array(pos.count * 3);
  const cGrass = new THREE.Color(0x6b9b4a);
  const cGrassDark = new THREE.Color(0x4d7a3a);
  const cRock  = new THREE.Color(0x8a8076);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const y = pos.getY(i);
    const t = THREE.MathUtils.smoothstep(y, 8, 35);
    const c = new THREE.Color().lerpColors(cGrass, cRock, t);
    // Slight darkening on slopes / lower areas
    if (y < 2) c.lerp(cGrassDark, 0.3);
    // Tiny color variation for visual texture
    const n = (Math.sin(x * 0.05) * Math.cos(z * 0.07)) * 0.04;
    c.r = THREE.MathUtils.clamp(c.r + n, 0, 1);
    c.g = THREE.MathUtils.clamp(c.g + n, 0, 1);
    c.b = THREE.MathUtils.clamp(c.b + n, 0, 1);
    colors[i*3] = c.r; colors[i*3+1] = c.g; colors[i*3+2] = c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, flatShading: false });
  return new THREE.Mesh(geo, mat);
}
scene.add(makeTerrain());

// ---------- Runway ----------
{
  // Grass apron around runway (slightly raised over terrain to prevent z-fight)
  const apron = new THREE.Mesh(
    new THREE.PlaneGeometry(280, 800),
    new THREE.MeshLambertMaterial({ color: 0x6b9b4a })
  );
  apron.rotation.x = -Math.PI / 2;
  apron.position.y = 0.15;
  scene.add(apron);

  const rw = new THREE.Mesh(
    new THREE.PlaneGeometry(40, 600),
    new THREE.MeshLambertMaterial({ color: 0x5a5a64 })
  );
  rw.rotation.x = -Math.PI / 2;
  rw.position.y = 0.3;
  scene.add(rw);

  // Centerline dashes
  for (let i = -280; i <= 280; i += 40) {
    const dash = new THREE.Mesh(
      new THREE.PlaneGeometry(1.2, 18),
      new THREE.MeshBasicMaterial({ color: 0xfff8d0 })
    );
    dash.rotation.x = -Math.PI / 2;
    dash.position.set(0, 0.4, i);
    scene.add(dash);
  }
}

// ---------- Clouds ----------
function makeClouds() {
  const grp = new THREE.Group();
  const mat = new THREE.MeshLambertMaterial({ color: 0xffffff, transparent: true, opacity: 0.85 });
  for (let i = 0; i < 40; i++) {
    const cloud = new THREE.Group();
    const puffs = 4 + Math.floor(Math.random() * 4);
    for (let j = 0; j < puffs; j++) {
      const r = 14 + Math.random() * 18;
      const m = new THREE.Mesh(new THREE.SphereGeometry(r, 8, 6), mat);
      m.position.set((Math.random() - 0.5) * 40, (Math.random() - 0.5) * 8, (Math.random() - 0.5) * 40);
      cloud.add(m);
    }
    cloud.position.set((Math.random() - 0.5) * 6000, 200 + Math.random() * 400, (Math.random() - 0.5) * 6000);
    grp.add(cloud);
  }
  return grp;
}
scene.add(makeClouds());

// ---------- Trees ----------
function makeTrees() {
  const grp = new THREE.Group();
  const trunkMat = new THREE.MeshLambertMaterial({ color: 0x4a3520 });
  const leafMat  = new THREE.MeshLambertMaterial({ color: 0x2d5a2a });
  const trunkGeo = new THREE.CylinderGeometry(0.6, 0.9, 4, 5);
  const leafGeo  = new THREE.ConeGeometry(3.5, 9, 6);
  // Use instanced meshes for perf
  const N = 600;
  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, N);
  const leaves = new THREE.InstancedMesh(leafGeo, leafMat, N);
  const m = new THREE.Matrix4();
  let placed = 0;
  for (let i = 0; i < N; i++) {
    const x = (Math.random() - 0.5) * 5000;
    const z = (Math.random() - 0.5) * 5000;
    // Skip near runway
    if (Math.abs(x) < 60 && Math.abs(z) < 320) continue;
    const s = 0.7 + Math.random() * 0.7;
    m.makeScale(s, s, s);
    m.setPosition(x, 2 * s, z);
    trunks.setMatrixAt(placed, m);
    m.makeScale(s, s, s);
    m.setPosition(x, 8 * s, z);
    leaves.setMatrixAt(placed, m);
    placed++;
  }
  trunks.count = placed;
  leaves.count = placed;
  trunks.instanceMatrix.needsUpdate = true;
  leaves.instanceMatrix.needsUpdate = true;
  grp.add(trunks, leaves);
  return grp;
}
scene.add(makeTrees());

// ---------- Plane ----------
function makePlane() {
  const g = new THREE.Group();
  const body = new THREE.MeshLambertMaterial({ color: 0xe8e8ec });
  const accent = new THREE.MeshLambertMaterial({ color: 0xc8202a });
  const dark = new THREE.MeshLambertMaterial({ color: 0x1a1a1f });

  // Fuselage
  const fus = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.5, 7, 12), body);
  fus.rotation.z = Math.PI / 2;
  g.add(fus);

  // Nose cone
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.7, 1.5, 12), accent);
  nose.rotation.z = -Math.PI / 2;
  nose.position.x = 4.25;
  g.add(nose);

  // Cockpit
  const cock = new THREE.Mesh(new THREE.SphereGeometry(0.6, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0x2b3a55, transparent: true, opacity: 0.7 }));
  cock.position.set(1.0, 0.5, 0);
  g.add(cock);

  // Main wings
  const wing = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.18, 11), body);
  wing.position.set(0.2, 0.0, 0);
  g.add(wing);
  // Wing accents
  for (const sgn of [-1, 1]) {
    const tip = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.22, 0.6), accent);
    tip.position.set(0.2, 0.0, sgn * 5.2);
    g.add(tip);
  }

  // Tail vertical
  const tailV = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.6, 0.2), body);
  tailV.position.set(-3, 0.9, 0);
  g.add(tailV);
  // Tail horizontal
  const tailH = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.15, 3.4), body);
  tailH.position.set(-3, 0.4, 0);
  g.add(tailH);
  // Tail accent
  const tailAcc = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.6, 0.22), accent);
  tailAcc.position.set(-3.1, 1.3, 0);
  g.add(tailAcc);

  // Propeller
  const propHub = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.3, 8), dark);
  propHub.rotation.z = Math.PI / 2;
  propHub.position.x = 5.05;
  g.add(propHub);
  const prop = new THREE.Mesh(new THREE.BoxGeometry(0.12, 3.4, 0.25), dark);
  prop.position.x = 5.15;
  g.add(prop);
  prop.userData.isProp = true;

  // Landing gear (just stubs)
  for (const sgn of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.8, 6), dark);
    leg.position.set(0.5, -0.7, sgn * 1.4);
    g.add(leg);
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.2, 10), dark);
    wheel.rotation.x = Math.PI / 2;
    wheel.position.set(0.5, -1.05, sgn * 1.4);
    g.add(wheel);
  }
  const tailWheelLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.4, 6), dark);
  tailWheelLeg.position.set(-3.5, -0.4, 0);
  g.add(tailWheelLeg);

  return g;
}
const plane = makePlane();
scene.add(plane);

// ---------- Flight model ----------
const state = {
  pos: new THREE.Vector3(0, 1.2, 200),
  // Quaternion-based orientation. Plane forward = +X in local space.
  quat: new THREE.Quaternion(),
  // Angular rates (rad/s) in body frame: x=roll(+right), y=yaw(+left), z=pitch(+up)
  angVel: new THREE.Vector3(),
  speed: 0,           // m/s along forward
  throttle: 0.0,      // 0..1
  onGround: true,
};

// Initial heading: nose pointing -Z (towards runway end)
state.quat.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI);

// Input: pitch / roll / yaw / throttleDelta in [-1,1]
const input = { pitch: 0, roll: 0, yaw: 0, thr: 0 };

// ---------- Keyboard ----------
const keys = {};
window.addEventListener('keydown', (e) => {
  keys[e.code] = true;
  if (e.code === 'KeyR') resetPlane();
  if (e.code === 'KeyC') cycleCamera();
});
window.addEventListener('keyup', (e) => { keys[e.code] = false; });

function readKeyboard() {
  let p = 0, r = 0, y = 0, t = 0;
  if (keys['KeyW']) p -= 1;
  if (keys['KeyS']) p += 1;
  if (keys['KeyA']) r -= 1;
  if (keys['KeyD']) r += 1;
  if (keys['KeyQ']) y += 1;
  if (keys['KeyE']) y -= 1;
  if (keys['ArrowUp'])   t += 1;
  if (keys['ArrowDown']) t -= 1;
  return { p, r, y, t };
}

// ---------- Touch joysticks ----------
function setupJoystick(el, onMove) {
  const nub = el.querySelector('.nub');
  let active = null;
  const rect = () => el.getBoundingClientRect();
  const reset = () => { nub.style.transform = 'translate(-50%,-50%)'; el.classList.remove('active'); onMove(0, 0); };

  el.addEventListener('pointerdown', (e) => {
    if (active !== null) return;
    active = e.pointerId;
    el.setPointerCapture(e.pointerId);
    el.classList.add('active');
    handle(e);
  });
  el.addEventListener('pointermove', (e) => { if (e.pointerId === active) handle(e); });
  const end = (e) => { if (e.pointerId === active) { active = null; reset(); } };
  el.addEventListener('pointerup', end);
  el.addEventListener('pointercancel', end);

  function handle(e) {
    const r = rect();
    const cx = r.left + r.width / 2;
    const cy = r.top  + r.height / 2;
    const dx = e.clientX - cx;
    const dy = e.clientY - cy;
    const max = r.width / 2 - 12;
    const m = Math.sqrt(dx*dx + dy*dy);
    const k = m > max ? max / m : 1;
    const x = dx * k, y = dy * k;
    nub.style.transform = `translate(calc(-50% + ${x}px), calc(-50% + ${y}px))`;
    onMove(x / max, y / max);
  }
}

const touch = { lp: 0, lr: 0, rt: 0, ry: 0 };
setupJoystick(document.getElementById('joy-l'), (x, y) => { touch.lr = x; touch.lp = y; });
setupJoystick(document.getElementById('joy-r'), (x, y) => { touch.ry = x; touch.rt = -y; });

// Tap-on-empty-canvas (not on UI) cycles camera — desktop fallback only,
// since mobile users have the dedicated 📷 button.
let touchStart = null;
window.addEventListener('pointerdown', (e) => {
  if (e.target.closest('#help')) return;
  if (e.target.closest('.joy')) return;
  if (e.target.closest('.btn')) return;
  if (e.target.closest('#btns')) return;
  touchStart = { x: e.clientX, y: e.clientY, t: performance.now() };
});
window.addEventListener('pointerup', (e) => {
  if (!touchStart) return;
  const dt = performance.now() - touchStart.t;
  const dx = e.clientX - touchStart.x;
  const dy = e.clientY - touchStart.y;
  // Only treat as a camera-cycle tap on truly empty area, short tap, no drag
  if (dt < 250 && Math.hypot(dx, dy) < 10 && document.body.classList.contains('desktop')) {
    cycleCamera();
  }
  touchStart = null;
});

// ---------- Camera modes ----------
const camModes = ['chase', 'cockpit', 'orbit'];
let camMode = 0;
function cycleCamera() { camMode = (camMode + 1) % camModes.length; }

// ---------- Reset ----------
function resetPlane() {
  state.pos.set(0, 1.2, 200);
  state.quat.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI);
  state.angVel.set(0, 0, 0);
  state.speed = 0;
  state.throttle = 0;
  state.onGround = true;
}

// ---------- Help panel + buttons ----------
const help = document.getElementById('help');
const loading = document.getElementById('loading');
document.getElementById('start-btn').addEventListener('click', () => {
  help.classList.add('hidden');
});
loading.classList.add('hidden');

// Top-right buttons (mobile + desktop)
document.getElementById('btn-cam').addEventListener('click', (e) => {
  e.stopPropagation();
  cycleCamera();
});
document.getElementById('btn-reset').addEventListener('click', (e) => {
  e.stopPropagation();
  resetPlane();
});

// ---------- HUD ----------
const hudSpd = document.getElementById('hud-spd');
const hudAlt = document.getElementById('hud-alt');
const hudHdg = document.getElementById('hud-hdg');
const throttleBar = document.getElementById('throttle-bar');
const throttleBarFill = throttleBar; // ::before pseudo, drive via inline style on bar via CSS var trick
// We'll drive throttle visually via a CSS custom property
function setThrottleVisual(pct) {
  // pct 0..100
  throttleBar.style.setProperty('--pct', pct);
  // Drive ::before height via setting on the element directly
  throttleBar.dataset.pct = String(Math.round(pct));
  // Use a child element approach: create on demand
  if (!throttleBar._fill) {
    const f = document.createElement('div');
    f.style.cssText = 'position:absolute;left:0;right:0;bottom:0;background:linear-gradient(to top,#7fc8ff,#5fa3ff);box-shadow:0 0 8px rgba(127,200,255,.6);transition:height .1s ease-out;border-radius:0 0 3px 3px';
    throttleBar.appendChild(f);
    throttleBar._fill = f;
  }
  throttleBar._fill.style.height = pct + '%';
}

// ---------- Resize ----------
function onResize() {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
}
window.addEventListener('resize', onResize);
window.addEventListener('orientationchange', () => setTimeout(onResize, 100));

// ---------- Main loop ----------
const clock = new THREE.Clock();
const _fwd = new THREE.Vector3();
const _up  = new THREE.Vector3();
const _right = new THREE.Vector3();
const _tmpQ = new THREE.Quaternion();
const _camOffset = new THREE.Vector3();
const _camTarget = new THREE.Vector3();

let propAngle = 0;

function tick() {
  const dt = Math.min(clock.getDelta(), 0.05);

  // ----- Read input -----
  const kb = readKeyboard();
  // Combine kb and touch (touch dominates if non-zero)
  input.pitch = touch.lp !== 0 ? touch.lp    : kb.p;
  input.roll  = touch.lr !== 0 ? touch.lr    : kb.r;
  input.yaw   = touch.ry !== 0 ? touch.ry    : kb.y;
  input.thr   = touch.rt !== 0 ? touch.rt    : kb.t;

  // ----- Throttle -----
  state.throttle = THREE.MathUtils.clamp(state.throttle + input.thr * dt * 0.4, 0, 1);

  // ----- Body axes -----
  _fwd.set(1, 0, 0).applyQuaternion(state.quat);   // forward
  _up.set(0, 1, 0).applyQuaternion(state.quat);     // up
  _right.set(0, 0, 1).applyQuaternion(state.quat);  // right wing direction

  // ----- Forces (very simplified) -----
  // Thrust accelerates forward speed; drag is quadratic.
  const maxThrust = 80;     // m/s^2 at full throttle
  const drag      = 0.0009; // quadratic drag coefficient
  const gravity   = 9.8;

  state.speed += state.throttle * maxThrust * dt;
  state.speed -= drag * state.speed * state.speed * dt;

  // Pitch into climb/dive: gravity loss/gain along forward axis
  const pitchAngle = Math.asin(THREE.MathUtils.clamp(_fwd.y, -1, 1));
  state.speed -= Math.sin(pitchAngle) * gravity * dt;
  if (state.speed < 0) state.speed = 0;

  // ----- Angular dynamics -----
  // Control authority scales with speed (no air = no control)
  const q = THREE.MathUtils.clamp(state.speed / 30, 0.05, 1.5);
  const pitchRate = 1.6 * q;
  const rollRate  = 2.6 * q;
  const yawRate   = 0.9 * q;

  // Apply inputs to body angular velocity (simple, not physical aero)
  state.angVel.x = THREE.MathUtils.lerp(state.angVel.x, -input.roll  * rollRate, 1 - Math.exp(-6 * dt)); // roll about body X (forward)
  state.angVel.z = THREE.MathUtils.lerp(state.angVel.z, -input.pitch * pitchRate, 1 - Math.exp(-6 * dt)); // pitch about body Z (right)
  state.angVel.y = THREE.MathUtils.lerp(state.angVel.y,  input.yaw   * yawRate,  1 - Math.exp(-4 * dt));  // yaw about body Y (up)

  // Auto-bank-to-turn: yaw a bit when rolled
  const rollSign = _right.y; // if right wing is below horizon, we're banked right
  state.angVel.y += -rollSign * 0.6 * q * dt * 6;

  // Integrate orientation (body-frame angular velocity)
  const wq = new THREE.Quaternion(state.angVel.x * dt * 0.5, state.angVel.y * dt * 0.5, state.angVel.z * dt * 0.5, 1).normalize();
  state.quat.multiply(wq).normalize();

  // ----- Translate -----
  _fwd.set(1, 0, 0).applyQuaternion(state.quat);
  state.pos.addScaledVector(_fwd, state.speed * dt);

  // ----- Ground collision -----
  if (state.pos.y < 1.2) {
    state.pos.y = 1.2;
    // Impact on hard landing
    const vy = _fwd.y * state.speed;
    if (vy < -8) {
      // Bounce + reset attitude
      resetPlane();
    } else {
      // Level off
      state.onGround = state.speed < 30;
      // Bleed off vertical attitude rapidly when on ground
      const flat = new THREE.Quaternion();
      // Project current heading onto horizontal
      const fwdFlat = _fwd.clone(); fwdFlat.y = 0; fwdFlat.normalize();
      const m = new THREE.Matrix4().lookAt(new THREE.Vector3(), fwdFlat, new THREE.Vector3(0, 1, 0));
      flat.setFromRotationMatrix(m);
      // The lookAt-derived quat assumes -Z forward; rotate to make +X forward.
      const fix = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -Math.PI / 2);
      flat.multiply(fix);
      state.quat.slerp(flat, state.onGround ? 0.2 : 0.05);
    }
  } else {
    state.onGround = false;
  }

  // ----- Apply to mesh -----
  plane.position.copy(state.pos);
  plane.quaternion.copy(state.quat);

  // Spin propeller
  propAngle += (state.throttle * 60 + 5) * dt;
  plane.traverse((o) => { if (o.userData.isProp) o.rotation.x = propAngle; });

  // ----- Camera -----
  const mode = camModes[camMode];
  if (mode === 'chase') {
    // Chase: well behind and elevated, looking down toward the plane and ahead
    _camOffset.set(-30, 12, 0).applyQuaternion(state.quat);
    const target = state.pos.clone().add(_camOffset);
    camera.position.lerp(target, 1 - Math.exp(-6 * dt));
    _camTarget.copy(state.pos).addScaledVector(_fwd, 15);
    camera.up.set(0, 1, 0);
    camera.lookAt(_camTarget);
  } else if (mode === 'cockpit') {
    const off = new THREE.Vector3(0.6, 0.6, 0).applyQuaternion(state.quat);
    camera.position.copy(state.pos).add(off);
    _camTarget.copy(state.pos).addScaledVector(_fwd, 100);
    // Roll the camera with the plane for cockpit feel
    const upBody = new THREE.Vector3(0, 1, 0).applyQuaternion(state.quat);
    camera.up.copy(upBody);
    camera.lookAt(_camTarget);
  } else {
    // orbit: slow circle
    const t = performance.now() * 0.0002;
    const off = new THREE.Vector3(Math.cos(t) * 22, 8, Math.sin(t) * 22);
    camera.position.copy(state.pos).add(off);
    camera.up.set(0, 1, 0);
    camera.lookAt(state.pos);
  }

  // ----- HUD -----
  hudSpd.textContent = Math.round(state.speed * 1.94384); // m/s -> knots
  hudAlt.textContent = Math.max(0, Math.round(state.pos.y * 3.281)); // m -> ft
  // Heading: angle of forward in horizontal plane, 0=N(+Z), increasing clockwise
  let hdg = Math.atan2(_fwd.x, _fwd.z) * 180 / Math.PI;
  hdg = (hdg + 360) % 360;
  hudHdg.textContent = String(Math.round(hdg)).padStart(3, '0');
  setThrottleVisual(state.throttle * 100);

  renderer.render(scene, camera);
  requestAnimationFrame(tick);
}

requestAnimationFrame(tick);
