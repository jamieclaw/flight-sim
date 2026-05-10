// planes.js — Detailed aircraft models built from primitives.
// Each plane returns a THREE.Group with proper proportions, engines, livery.
// Forward = +Z (nose), Up = +Y, Right = +X.

import * as THREE from 'three';

// Build a wing as a flat horizontal slab in the XZ plane.
// span = total wing length in X direction (per side, from root to tip).
// rootChord / tipChord = chord lengths in Z (front-to-back).
// sweep = how far back the leading edge moves from root to tip (in Z).
// thickness = Y thickness.
// side = +1 for right wing, -1 for left wing.
// Returns mesh whose origin is at the WING ROOT (where it joins fuselage).
function buildWing({ span, rootChord, tipChord, sweep, thickness, material, side = 1 }) {
  // Define shape in XZ plane (we'll extrude in Y)
  const shape = new THREE.Shape();
  // Root leading edge at (0, +rootChord/2), root trailing edge at (0, -rootChord/2)
  // Tip leading edge at (span, +rootChord/2 - sweep), tip trailing at (span, +rootChord/2 - sweep - tipChord)
  const tipLE = rootChord / 2 - sweep;
  const tipTE = tipLE - tipChord;
  shape.moveTo(0, rootChord / 2);          // root leading edge
  shape.lineTo(span, tipLE);               // tip leading edge
  shape.lineTo(span, tipTE);               // tip trailing edge
  shape.lineTo(0, -rootChord / 2);         // root trailing edge
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: false });
  // Shape lives in XY plane, extrudes along +Z. We want X=span, Z=chord, Y=thickness.
  // So rotate -90° around X to swap Y<->Z: Y becomes thickness (extrude axis), Z becomes chord.
  geo.rotateX(-Math.PI / 2);
  // Re-center thickness around 0
  geo.translate(0, -thickness / 2, 0);
  const mesh = new THREE.Mesh(geo, material);
  mesh.castShadow = true; mesh.receiveShadow = true;
  if (side === -1) mesh.scale.x = -1;
  return mesh;
}

// Build a vertical fin in the XY plane, swept back. Origin at root leading edge bottom.
function buildVerticalFin({ rootChord, tipChord, height, sweep, thickness, material }) {
  const shape = new THREE.Shape();
  // root leading edge at (0,0), trailing at (-rootChord, 0)
  // tip leading edge at (-sweep, height), trailing at (-sweep - tipChord, height)
  shape.moveTo(0, 0);
  shape.lineTo(-rootChord, 0);
  shape.lineTo(-sweep - tipChord, height);
  shape.lineTo(-sweep, height);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: false });
  geo.translate(0, 0, -thickness / 2);
  const mesh = new THREE.Mesh(geo, material);
  mesh.castShadow = true; mesh.receiveShadow = true;
  return mesh;
}

// Horizontal stabilizer — like a small wing.
function buildHStab({ span, rootChord, tipChord, sweep, thickness, material }) {
  const r = buildWing({ span, rootChord, tipChord, sweep, thickness, material, side: 1 });
  const l = buildWing({ span, rootChord, tipChord, sweep, thickness, material, side: -1 });
  const g = new THREE.Group();
  g.add(r); g.add(l);
  return g;
}

function pairWings(opts) {
  const r = buildWing({ ...opts, side: 1 });
  const l = buildWing({ ...opts, side: -1 });
  const g = new THREE.Group();
  g.add(r); g.add(l);
  return g;
}

// ---------- shared materials ----------
const mat = {
  whiteFuselage: new THREE.MeshStandardMaterial({ color: 0xf2f2f4, roughness: 0.45, metalness: 0.25 }),
  greyFuselage:  new THREE.MeshStandardMaterial({ color: 0xb8bcc2, roughness: 0.5,  metalness: 0.3  }),
  militaryGreen: new THREE.MeshStandardMaterial({ color: 0x4a5240, roughness: 0.7,  metalness: 0.1  }),
  blueStripe:    new THREE.MeshStandardMaterial({ color: 0x0a3d8f, roughness: 0.5,  metalness: 0.2  }),
  redStripe:     new THREE.MeshStandardMaterial({ color: 0xc8102e, roughness: 0.5,  metalness: 0.2  }),
  darkGlass:     new THREE.MeshStandardMaterial({ color: 0x0a1822, roughness: 0.1,  metalness: 0.9  }),
  engineMetal:   new THREE.MeshStandardMaterial({ color: 0x2a2d33, roughness: 0.4,  metalness: 0.85 }),
  engineCowl:    new THREE.MeshStandardMaterial({ color: 0xe8e8ea, roughness: 0.4,  metalness: 0.4  }),
  tireBlack:     new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.9,  metalness: 0.05 }),
  gearStrut:     new THREE.MeshStandardMaterial({ color: 0x888a8e, roughness: 0.5,  metalness: 0.7  }),
};

function lathe(profile, segments = 24, material = mat.whiteFuselage) {
  // profile: array of [x, y] pairs forming half-silhouette around Y-axis
  const points = profile.map(([x, y]) => new THREE.Vector2(x, y));
  const geo = new THREE.LatheGeometry(points, segments);
  const mesh = new THREE.Mesh(geo, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function box(w, h, d, material, opts = {}) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  m.castShadow = true; m.receiveShadow = true;
  if (opts.pos) m.position.set(...opts.pos);
  if (opts.rot) m.rotation.set(...opts.rot);
  return m;
}

function cyl(rTop, rBot, h, material, opts = {}) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, h, 20), material);
  m.castShadow = true; m.receiveShadow = true;
  if (opts.pos) m.position.set(...opts.pos);
  if (opts.rot) m.rotation.set(...opts.rot);
  return m;
}

// Build a podded jet engine (turbofan).
// Length along Z, mounted by a pylon strut on top.
function turbofan(length, radius, color = mat.engineCowl) {
  const g = new THREE.Group();
  // nacelle (rounded both ends via lathe profile)
  const r = radius;
  const profile = [
    [0.0, -length/2],
    [r*0.55, -length/2 + 0.05*length],
    [r*0.95, -length/2 + 0.18*length],
    [r,      -length/2 + 0.35*length],
    [r,       length/2 - 0.35*length],
    [r*0.92,  length/2 - 0.20*length],
    [r*0.75,  length/2 - 0.08*length],
    [0.0,     length/2],
  ];
  const nacelle = new THREE.Mesh(
    new THREE.LatheGeometry(profile.map(([x,y])=>new THREE.Vector2(x,y)), 24),
    color
  );
  nacelle.rotation.x = Math.PI / 2; // align lathe axis to Z
  nacelle.castShadow = true; nacelle.receiveShadow = true;
  g.add(nacelle);

  // dark intake fan with rim ring for visibility
  const fan = new THREE.Mesh(new THREE.CircleGeometry(r * 0.85, 20), mat.darkGlass);
  fan.rotation.y = Math.PI;
  fan.position.z = -length/2 + 0.04;
  g.add(fan);
  // intake rim (torus) — makes engine entrance visually pop
  const rim = new THREE.Mesh(
    new THREE.TorusGeometry(r * 0.95, r * 0.08, 8, 20),
    mat.engineMetal
  );
  rim.position.z = -length/2 + 0.02;
  g.add(rim);

  // exhaust cone
  const exhaust = new THREE.Mesh(
    new THREE.ConeGeometry(r * 0.5, length * 0.25, 16),
    mat.engineMetal
  );
  exhaust.rotation.x = -Math.PI / 2;
  exhaust.position.z = length/2 - length * 0.05;
  g.add(exhaust);
  return g;
}

// Pylon connecting engine to wing (small wedge).
function pylon(length, height, depth, material = mat.greyFuselage) {
  return box(length, height, depth, material);
}

// Cockpit window strip (dark, painted on fuselage).
function cockpitWindows(width, height, length, yOffset, zOffset) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(width, height, length), mat.darkGlass);
  m.position.set(0, yOffset, zOffset);
  return m;
}

// Landing gear (one strut + two tires).
function landingGear(strutLen, tireR) {
  const g = new THREE.Group();
  const strut = cyl(0.08, 0.08, strutLen, mat.gearStrut);
  strut.position.y = -strutLen/2;
  g.add(strut);
  const tireL = cyl(tireR, tireR, 0.18, mat.tireBlack, { pos: [-0.22, -strutLen, 0], rot: [0, 0, Math.PI/2] });
  const tireR2 = cyl(tireR, tireR, 0.18, mat.tireBlack, { pos: [ 0.22, -strutLen, 0], rot: [0, 0, Math.PI/2] });
  g.add(tireL); g.add(tireR2);
  return g;
}

// =====================================================================
// BOEING 747-400  — jumbo, 4 engines, upper-deck hump, swept wings
// =====================================================================
export function build747() {
  const plane = new THREE.Group();
  plane.userData.name = 'BOEING 747-400';
  plane.userData.specs = { maxThrottleSpeed: 510, stallSpeed: 130, maxAlt: 43000, mass: 1.0 };

  // --- main fuselage (lathe profile, length ~70 units, radius ~3.2) ---
  // Z from -35 (tail) to +35 (nose)
  const L = 70, R = 3.2;
  const fuselageProfile = [
    [0,        -L/2],
    [R*0.4,    -L/2 + 1.5],
    [R*0.85,   -L/2 + 4],
    [R,        -L/2 + 9],
    [R,         L/2 - 22],
    [R*0.95,    L/2 - 12],   // hump start
    [R*0.85,    L/2 - 6],
    [R*0.6,     L/2 - 2],
    [R*0.2,     L/2 - 0.3],
    [0,         L/2],
  ];
  const fuselage = lathe(fuselageProfile, 28);
  fuselage.rotation.x = Math.PI / 2; // lathe Y -> our Z
  plane.add(fuselage);

  // --- distinctive 747 upper-deck hump (more prominent) ---
  // Build hump as an elongated half-capsule sitting on top of fuselage, behind cockpit.
  const humpGroup = new THREE.Group();
  // main hump body (half-cylinder lying along Z)
  const humpLen = 18;
  const humpR = R * 0.78;          // bigger hump (was 0.55)
  const humpBody = new THREE.Mesh(
    new THREE.CylinderGeometry(humpR, humpR, humpLen, 18, 1, false, 0, Math.PI),
    mat.whiteFuselage
  );
  humpBody.rotation.z = Math.PI / 2;
  humpBody.rotation.y = Math.PI / 2;
  humpGroup.add(humpBody);
  // rounded cap front (sphere half)
  const humpFront = new THREE.Mesh(
    new THREE.SphereGeometry(humpR, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2),
    mat.whiteFuselage
  );
  humpFront.position.z = humpLen / 2;
  humpFront.scale.set(1, 1, 1.0);
  humpGroup.add(humpFront);
  // taper back (longer for that smooth 747 fairing)
  const humpBack = new THREE.Mesh(
    new THREE.SphereGeometry(humpR, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2),
    mat.whiteFuselage
  );
  humpBack.position.z = -humpLen / 2;
  humpBack.scale.set(1, 1, 3.0);    // long fairing aft
  humpBack.rotation.y = Math.PI;
  humpGroup.add(humpBack);

  // Place hump from just behind cockpit, sitting on top of fuselage
  humpGroup.position.set(0, R * 0.85, L/2 - 18);
  plane.add(humpGroup);

  // cockpit windows on hump (forward, dark wraparound strip)
  const ckpt = new THREE.Mesh(
    new THREE.BoxGeometry(R * 1.1, 0.55, 3),
    mat.darkGlass
  );
  ckpt.position.set(0, R * 1.25, L/2 - 5);
  plane.add(ckpt);
  // cockpit nose taper detail (small bevel under windows)
  const noseTaper = new THREE.Mesh(
    new THREE.BoxGeometry(R * 1.4, 0.4, 4),
    mat.whiteFuselage
  );
  noseTaper.position.set(0, R * 0.7, L/2 - 4);
  plane.add(noseTaper);

  // blue cheatline
  const stripe = box(R * 2.05, 0.15, L * 0.9, mat.blueStripe, { pos: [0, -0.1, 0] });
  plane.add(stripe);

  // --- main wings (swept ~37°) — span 32 each side, root chord 14, tip chord 4, sweep 13 ---
  const wings747 = pairWings({
    span: 32, rootChord: 14, tipChord: 4, sweep: 13,
    thickness: 0.7, material: mat.whiteFuselage,
  });
  wings747.position.set(0, -0.3, -2);
  // small dihedral
  wings747.children.forEach(w => { w.rotation.z = -0.04 * Math.sign(w.scale.x || 1); });
  plane.add(wings747);

  // --- 4 engines (CF6/PW4000-ish) ---
  // Inboard at ~12 from centerline, outboard at ~22.
  const engPositions = [
    { x: -22, z:  4,  size: 5.0, r: 1.2 }, // outer L
    { x: -12, z:  6,  size: 5.5, r: 1.4 }, // inner L
    { x:  12, z:  6,  size: 5.5, r: 1.4 },
    { x:  22, z:  4,  size: 5.0, r: 1.2 },
  ];
  for (const e of engPositions) {
    const engGroup = new THREE.Group();
    // pylon
    const p = pylon(0.6, 1.8, 3.5);
    p.position.set(e.x, -1.2, e.z);
    plane.add(p);
    // engine hangs below & forward
    const eng = turbofan(e.size, e.r);
    eng.position.set(e.x, -2.4, e.z - 1.2);
    plane.add(eng);
  }

  // --- horizontal stabilizer ---
  const hStab747 = buildHStab({
    span: 11, rootChord: 8, tipChord: 3, sweep: 5,
    thickness: 0.5, material: mat.whiteFuselage,
  });
  hStab747.position.set(0, 1.5, -L/2 + 5);
  plane.add(hStab747);

  // --- vertical tail ---
  const vTail747 = buildVerticalFin({
    rootChord: 10, tipChord: 4, height: 11, sweep: 6,
    thickness: 0.5, material: mat.whiteFuselage,
  });
  vTail747.position.set(0, R * 0.7, -L/2 + 13);
  plane.add(vTail747);
  // red tail flash on the fin
  const tailFlash = box(0.6, 5, 3, mat.redStripe, { pos: [0, R + 5, -L/2 + 10] });
  plane.add(tailFlash);

  return plane;
}

// =====================================================================
// AIRBUS A320  — narrow-body, 2 engines, sleek
// =====================================================================
export function buildA320() {
  const plane = new THREE.Group();
  plane.userData.name = 'AIRBUS A320';
  plane.userData.specs = { maxThrottleSpeed: 470, stallSpeed: 110, maxAlt: 39000, mass: 0.55 };

  const L = 38, R = 2.0;
  const profile = [
    [0,         -L/2],
    [R*0.4,     -L/2 + 1],
    [R*0.85,    -L/2 + 3],
    [R,         -L/2 + 6],
    [R,          L/2 - 8],
    [R*0.85,     L/2 - 3],
    [R*0.45,     L/2 - 0.8],
    [0,          L/2],
  ];
  const fuselage = lathe(profile, 24);
  fuselage.rotation.x = Math.PI / 2;
  plane.add(fuselage);

  // cockpit windows (front)
  const ckpt = cockpitWindows(R*1.4, 0.5, 2.5, R*0.55, L/2 - 3);
  plane.add(ckpt);

  // passenger window line
  const winLine = box(R*2.05, 0.18, L*0.55, mat.darkGlass, { pos: [0, R*0.25, -2] });
  plane.add(winLine);

  // blue belly stripe (cheatline)
  const stripe = box(R*2.05, 0.12, L*0.85, mat.blueStripe, { pos: [0, -R*0.4, 0] });
  plane.add(stripe);

  // --- swept wings (25° sweep) ---
  const wingsA320 = pairWings({
    span: 17, rootChord: 8, tipChord: 2.5, sweep: 6,
    thickness: 0.5, material: mat.whiteFuselage,
  });
  wingsA320.position.set(0, -0.5, -1);
  wingsA320.children.forEach(w => { w.rotation.z = -0.05 * Math.sign(w.scale.x || 1); });
  plane.add(wingsA320);

  // sharklet winglets at wingtip (vertical fins)
  for (const sx of [-1, 1]) {
    const wl = box(0.3, 2.0, 1.2, mat.whiteFuselage, { pos: [sx*16.8, 0.6, -5] });
    plane.add(wl);
  }

  // --- 2 engines (CFM56 / IAE V2500) under wings ---
  for (const sx of [-1, 1]) {
    const px = sx * 8;
    const p = pylon(0.5, 1.4, 2.5);
    p.position.set(px, -1.2, 1);
    plane.add(p);
    const eng = turbofan(4.2, 1.15);
    eng.position.set(px, -2.0, -0.3);
    plane.add(eng);
  }

  // horizontal stabilizer
  const hStabA320 = buildHStab({
    span: 6, rootChord: 4.5, tipChord: 1.5, sweep: 2.5,
    thickness: 0.35, material: mat.whiteFuselage,
  });
  hStabA320.position.set(0, 0.8, -L/2 + 3);
  plane.add(hStabA320);

  // vertical tail
  const vTailA320 = buildVerticalFin({
    rootChord: 6.5, tipChord: 2, height: 7, sweep: 3,
    thickness: 0.35, material: mat.whiteFuselage,
  });
  vTailA320.position.set(0, R * 0.5, -L/2 + 8);
  plane.add(vTailA320);
  // tail logo
  const tailLogoA320 = box(0.45, 3, 2, mat.blueStripe, { pos: [0, R + 2.5, -L/2 + 6] });
  plane.add(tailLogoA320);

  return plane;
}

// =====================================================================
// B-52 STRATOFORTRESS — 8 engines in 4 pods, very long swept wings, military green
// =====================================================================
export function buildB52() {
  const plane = new THREE.Group();
  plane.userData.name = 'B-52H STRATOFORTRESS';
  plane.userData.specs = { maxThrottleSpeed: 555, stallSpeed: 125, maxAlt: 50000, mass: 1.1 };

  const L = 64, R = 2.4;
  const profile = [
    [0,         -L/2],
    [R*0.35,    -L/2 + 1.5],
    [R*0.8,     -L/2 + 4],
    [R,         -L/2 + 9],
    [R,          L/2 - 14],
    [R*0.9,      L/2 - 7],
    [R*0.55,     L/2 - 2],
    [R*0.18,     L/2 - 0.4],
    [0,          L/2],
  ];
  const fuselage = lathe(profile, 24, mat.militaryGreen);
  fuselage.rotation.x = Math.PI / 2;
  plane.add(fuselage);

  // cockpit (small, stepped)
  const ckpt = cockpitWindows(R*1.1, 0.6, 2.2, R*0.7, L/2 - 4);
  plane.add(ckpt);

  // --- HUGE high-aspect-ratio wings, 35° sweep, slight droop (B-52 wings sag!) ---
  const wingsB52 = pairWings({
    span: 36, rootChord: 12, tipChord: 4, sweep: 14,
    thickness: 0.6, material: mat.militaryGreen,
  });
  wingsB52.position.set(0, R * 0.85, 0);          // high (shoulder) wing
  // signature anhedral droop — wingtips below root
  wingsB52.children.forEach(w => { w.rotation.z = 0.06 * Math.sign(w.scale.x || 1); });
  plane.add(wingsB52);

  // --- 8 engines in 4 twin pods, hung BELOW the wings on long pylons ---
  // Inner pods at x=±13, outer pods at x=±25, all at z≈+1
  const podPositions = [
    { x: -25, z:  3 },
    { x: -13, z:  4 },
    { x:  13, z:  4 },
    { x:  25, z:  3 },
  ];
  for (const pod of podPositions) {
    // long pylon
    const py = pylon(0.6, 3.5, 3.0, mat.militaryGreen);
    py.position.set(pod.x, R * 0.2, pod.z);
    plane.add(py);

    // twin engines side by side (the iconic B-52 pod)
    for (const dx of [-0.85, 0.85]) {
      const eng = turbofan(4.5, 0.7, mat.engineMetal);
      eng.position.set(pod.x + dx, R * 0.85 - 2.6, pod.z - 0.5);
      plane.add(eng);
    }
  }

  // outrigger landing gear pods at wingtips (B-52 has these!)
  for (const sx of [-1, 1]) {
    const og = box(0.8, 0.8, 2.5, mat.militaryGreen, { pos: [sx * 35, R * 0.6, 0] });
    plane.add(og);
  }

  // --- horizontal stabilizer (large, swept) ---
  const hStabB52 = buildHStab({
    span: 13, rootChord: 9, tipChord: 3, sweep: 6,
    thickness: 0.45, material: mat.militaryGreen,
  });
  hStabB52.position.set(0, 1.5, -L/2 + 5);
  plane.add(hStabB52);

  // --- LARGE vertical tail (B-52H has shorter tail than older B-52s) ---
  const vTailB52 = buildVerticalFin({
    rootChord: 9.5, tipChord: 3.5, height: 9, sweep: 5,
    thickness: 0.5, material: mat.militaryGreen,
  });
  vTailB52.position.set(0, R * 0.85, -L/2 + 12);
  plane.add(vTailB52);

  // USAF star roundels (small white squares on wings — abstract)
  for (const sx of [-1, 1]) {
    const star = new THREE.Mesh(
      new THREE.CircleGeometry(1.4, 16),
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7 })
    );
    star.rotation.x = -Math.PI / 2;
    star.position.set(sx * 18, R * 0.85 + 0.3, -2);
    plane.add(star);
  }

  return plane;
}

export const PLANE_BUILDERS = {
  '747':  build747,
  'A320': buildA320,
  'B52':  buildB52,
};
