// world.js — terrain, ocean, sky, clouds.
import * as THREE from 'three';

export function buildSky(scene) {
  // gradient sky via large sphere with vertex colors
  const skyGeo = new THREE.SphereGeometry(8000, 32, 16);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      topColor:    { value: new THREE.Color(0x1a4a8a) },
      midColor:    { value: new THREE.Color(0x6fb0e6) },
      bottomColor: { value: new THREE.Color(0xe8d8b8) },
    },
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vWorldPos = (modelMatrix * vec4(position, 1.0)).xyz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform vec3 topColor; uniform vec3 midColor; uniform vec3 bottomColor;
      varying vec3 vWorldPos;
      void main() {
        float h = normalize(vWorldPos).y;
        vec3 col;
        if (h > 0.0) col = mix(midColor, topColor, smoothstep(0.0, 0.6, h));
        else         col = mix(midColor, bottomColor, smoothstep(0.0, -0.4, h));
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  const sky = new THREE.Mesh(skyGeo, skyMat);
  scene.add(sky);
  return sky;
}

// pseudo-random noise terrain (no external lib)
function hash2(x, y) {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
}
function smoothNoise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const a = hash2(xi, yi), b = hash2(xi+1, yi);
  const c = hash2(xi, yi+1), d = hash2(xi+1, yi+1);
  const u = xf*xf*(3-2*xf), v = yf*yf*(3-2*yf);
  return a*(1-u)*(1-v) + b*u*(1-v) + c*(1-u)*v + d*u*v;
}
function fbm(x, y) {
  let total = 0, amp = 1, freq = 1, max = 0;
  for (let i = 0; i < 5; i++) {
    total += smoothNoise(x*freq, y*freq) * amp;
    max += amp; amp *= 0.5; freq *= 2;
  }
  return total / max;
}

export function buildTerrain(scene) {
  const SIZE = 6000, SEG = 180;
  const geo = new THREE.PlaneGeometry(SIZE, SIZE, SEG, SEG);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const colors = [];
  const c = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    // multi-octave: distant mountains + rolling hills
    const mountain = fbm(x * 0.0008, z * 0.0008) * 600;
    const hills    = fbm(x * 0.004,  z * 0.004) * 120;
    const detail   = fbm(x * 0.02,   z * 0.02) * 18;
    let h = mountain + hills + detail - 200;
    // carve out a runway region near origin
    const distOrigin = Math.sqrt(x*x + z*z);
    if (distOrigin < 400) {
      const flatten = 1.0 - distOrigin / 400;
      h = h * (1 - flatten * flatten * 0.95);
    }
    pos.setY(i, h);

    // color by altitude
    if (h < 5)         c.setHex(0x3d8b6f); // grass
    else if (h < 80)   c.setHex(0x5a8a4a); // forest
    else if (h < 250)  c.setHex(0x6b6055); // rock
    else if (h < 450)  c.setHex(0x8c8a85); // bare
    else               c.setHex(0xf0f4f8); // snow
    colors.push(c.r, c.g, c.b);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();

  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: 0.95, metalness: 0.0, flatShading: true,
  });
  const terrain = new THREE.Mesh(geo, mat);
  terrain.receiveShadow = true;
  scene.add(terrain);

  // runway strip (centered at origin, pointing +Z)
  const runway = new THREE.Mesh(
    new THREE.PlaneGeometry(40, 600),
    new THREE.MeshStandardMaterial({ color: 0x222428, roughness: 0.9 })
  );
  runway.rotation.x = -Math.PI / 2;
  runway.position.y = 0.5;
  runway.receiveShadow = true;
  scene.add(runway);
  // dashed centerline
  for (let z = -280; z <= 280; z += 30) {
    const dash = new THREE.Mesh(
      new THREE.PlaneGeometry(1.5, 12),
      new THREE.MeshStandardMaterial({ color: 0xfff0a0 })
    );
    dash.rotation.x = -Math.PI / 2;
    dash.position.set(0, 0.55, z);
    scene.add(dash);
  }

  return terrain;
}

export function buildClouds(scene) {
  const group = new THREE.Group();
  const cloudMat = new THREE.MeshStandardMaterial({
    color: 0xffffff, transparent: true, opacity: 0.85, roughness: 1, flatShading: true,
  });
  for (let i = 0; i < 80; i++) {
    const cluster = new THREE.Group();
    const puffs = 4 + Math.floor(Math.random() * 5);
    for (let p = 0; p < puffs; p++) {
      const r = 25 + Math.random() * 35;
      const puff = new THREE.Mesh(new THREE.SphereGeometry(r, 8, 6), cloudMat);
      puff.position.set(
        (Math.random() - 0.5) * 80,
        (Math.random() - 0.5) * 15,
        (Math.random() - 0.5) * 80,
      );
      cluster.add(puff);
    }
    cluster.position.set(
      (Math.random() - 0.5) * 5000,
      400 + Math.random() * 1200,
      (Math.random() - 0.5) * 5000,
    );
    group.add(cluster);
  }
  scene.add(group);
  return group;
}

export function buildLights(scene) {
  const ambient = new THREE.AmbientLight(0xb8c8d8, 0.55);
  scene.add(ambient);
  const sun = new THREE.DirectionalLight(0xfff2d8, 1.4);
  sun.position.set(800, 1200, 600);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -200; sun.shadow.camera.right = 200;
  sun.shadow.camera.top = 200;   sun.shadow.camera.bottom = -200;
  sun.shadow.camera.near = 100;  sun.shadow.camera.far = 3000;
  scene.add(sun);
  // hemisphere fill
  const hemi = new THREE.HemisphereLight(0x88aacc, 0x4a3a2a, 0.4);
  scene.add(hemi);
  return { ambient, sun, hemi };
}
