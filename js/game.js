import * as THREE from "three";

const TARGET_COUNT = 6;
/**
 * Aim Lab Precision Scoring (center proximity):
 * - Perfect center ≈ +700
 * - Off-center: less points (gentle near center, more drop toward edge)
 * - Miss: +0 (no points; score never goes negative)
 * Error = perpendicular distance from aim ray to sphere center / radius.
 */
const SCORE_HIT_CENTER = 700;
const SCORE_HIT_EDGE = 320;
const SCORE_MISS = 0;
/** Aim Lab Ultimate-like spheres — mid distance */
const SIZE_MAP = { small: 0.1, medium: 0.14, large: 0.2 };
const SPAWN = {
  x: [-3.4, 3.4],
  y: [1.5, 6.2],
  z: [-7.5, -6.8],
  minGap: 0.95,
  /** Don't respawn near the ball that was just killed */
  killAvoid: 2.6,
};

const el = {
  viewport: document.getElementById("viewport"),
  menu: document.getElementById("menu"),
  pause: document.getElementById("pause"),
  results: document.getElementById("results"),
  hud: document.getElementById("hud"),
  crosshair: document.getElementById("crosshair"),
  score: document.getElementById("score"),
  accuracy: document.getElementById("accuracy"),
  kills: document.getElementById("kills"),
  avgMs: document.getElementById("avg-ms"),
  timer: document.getElementById("timer"),
  duration: document.getElementById("duration"),
  targetSize: document.getElementById("target-size"),
  sensitivity: document.getElementById("sensitivity"),
  sensValue: document.getElementById("sens-value"),
  crosshairStyle: document.getElementById("crosshair-style"),
  crosshairSize: document.getElementById("crosshair-size"),
  crosshairSizeValue: document.getElementById("crosshair-size-value"),
  crosshairSizeRow: document.getElementById("crosshair-size-row"),
  crosshairGap: document.getElementById("crosshair-gap"),
  crosshairGapValue: document.getElementById("crosshair-gap-value"),
  crosshairGapRow: document.getElementById("crosshair-gap-row"),
  crosshairLen: document.getElementById("crosshair-len"),
  crosshairLenValue: document.getElementById("crosshair-len-value"),
  crosshairLenRow: document.getElementById("crosshair-len-row"),
  crosshairThick: document.getElementById("crosshair-thick"),
  crosshairThickValue: document.getElementById("crosshair-thick-value"),
  crosshairThickRow: document.getElementById("crosshair-thick-row"),
  crosshairColor: document.getElementById("crosshair-color"),
  chPreview: document.getElementById("ch-preview"),
  settingsBlock: document.getElementById("settings-block"),
  menuSettingsSlot: document.getElementById("menu-settings-slot"),
  pauseSettingsSlot: document.getElementById("pause-settings-slot"),
  rScore: document.getElementById("r-score"),
  rKills: document.getElementById("r-kills"),
  rAccuracy: document.getElementById("r-accuracy"),
  rAvg: document.getElementById("r-avg"),
  rBest: document.getElementById("r-best"),
  rMisses: document.getElementById("r-misses"),
  resultsChart: document.getElementById("results-chart"),
};

const state = {
  phase: "menu",
  score: 0,
  kills: 0,
  shots: 0,
  hits: 0,
  misses: 0,
  reactionTimes: [],
  duration: 60,
  remaining: 60,
  combo: 0,
  targetRadius: SIZE_MAP.small,
  sensitivity: 1,
  yaw: 0,
  pitch: 0,
  locked: false,
  targets: [],
  particles: [],
  clock: new THREE.Clock(false),
  recoil: 0,
  recoilKick: 0,
  sessionElapsed: 0,
};

// --- Renderer / camera ---
const scene = new THREE.Scene();
scene.background = new THREE.Color(0xb8b3a8);
scene.fog = new THREE.Fog(0xb8b3a8, 18, 40);

const camera = new THREE.PerspectiveCamera(90, 1, 0.05, 100);
camera.position.set(0, 1.55, 0.8);

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = false;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
el.viewport.appendChild(renderer.domElement);

const raycaster = new THREE.Raycaster();
const shootDir = new THREE.Vector2(0, 0);
const _tmpV = new THREE.Vector3();
const _tmpClosest = new THREE.Vector3();
const _rayOrigin = new THREE.Vector3();
const _rayDir = new THREE.Vector3();

const targetGroup = new THREE.Group();
scene.add(targetGroup);
const particleGroup = new THREE.Group();
scene.add(particleGroup);

const viewmodel = createPistolViewmodel();
camera.add(viewmodel.root);
scene.add(camera);

const textures = createArenaTextures();
buildArena(textures);
addLights();
resize();

// ---------- Textures (Aim Lab tile look) ----------
function createArenaTextures() {
  return {
    wall: makeTileTexture({
      size: 512,
      tiles: 4,
      base: [186, 182, 172],
      inset: [168, 164, 154],
      groove: [132, 128, 118],
      highlight: [205, 200, 190],
    }),
    floor: makeTileTexture({
      size: 512,
      tiles: 4,
      base: [186, 168, 132],
      inset: [168, 150, 116],
      groove: [138, 122, 92],
      highlight: [208, 190, 155],
    }),
    ceiling: makeTileTexture({
      size: 512,
      tiles: 4,
      base: [190, 186, 178],
      inset: [172, 168, 160],
      groove: [138, 134, 126],
      highlight: [208, 204, 196],
    }),
  };
}

function makeTileTexture({ size, tiles, base, inset, groove, highlight }) {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  const cell = size / tiles;
  const pad = cell * 0.07;

  ctx.fillStyle = rgb(groove);
  ctx.fillRect(0, 0, size, size);

  for (let y = 0; y < tiles; y++) {
    for (let x = 0; x < tiles; x++) {
      const px = x * cell;
      const py = y * cell;
      // outer bevel
      const grad = ctx.createLinearGradient(px, py, px + cell, py + cell);
      grad.addColorStop(0, rgb(highlight));
      grad.addColorStop(0.45, rgb(base));
      grad.addColorStop(1, rgb(inset));
      ctx.fillStyle = grad;
      ctx.fillRect(px + 1, py + 1, cell - 2, cell - 2);

      // recessed inner panel
      ctx.fillStyle = rgb(inset);
      ctx.fillRect(px + pad, py + pad, cell - pad * 2, cell - pad * 2);

      // soft inner highlight top-left
      const g2 = ctx.createLinearGradient(px + pad, py + pad, px + cell * 0.55, py + cell * 0.55);
      g2.addColorStop(0, `rgba(${highlight.join(",")},0.35)`);
      g2.addColorStop(1, `rgba(${inset.join(",")},0)`);
      ctx.fillStyle = g2;
      ctx.fillRect(px + pad, py + pad, cell - pad * 2, cell - pad * 2);

      // micro noise
      for (let n = 0; n < 40; n++) {
        const nx = px + Math.random() * cell;
        const ny = py + Math.random() * cell;
        const a = 0.03 + Math.random() * 0.05;
        ctx.fillStyle = `rgba(0,0,0,${a})`;
        ctx.fillRect(nx, ny, 1.5, 1.5);
      }
    }
  }

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 8;
  map.needsUpdate = true;

  // cheap bump from same canvas (desaturated)
  const bumpCanvas = document.createElement("canvas");
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bctx = bumpCanvas.getContext("2d");
  bctx.drawImage(canvas, 0, 0);
  const img = bctx.getImageData(0, 0, size, size);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = (img.data[i] + img.data[i + 1] + img.data[i + 2]) / 3;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
  }
  bctx.putImageData(img, 0, 0);
  const bump = new THREE.CanvasTexture(bumpCanvas);
  bump.wrapS = bump.wrapT = THREE.RepeatWrapping;
  bump.anisotropy = 4;
  bump.needsUpdate = true;

  return { map, bump };
}

function rgb(c) {
  return `rgb(${c[0]},${c[1]},${c[2]})`;
}

function tiledMat(tex, repeatX, repeatY, extras = {}) {
  const map = tex.map.clone();
  map.repeat.set(repeatX, repeatY);
  map.needsUpdate = true;
  const bumpMap = tex.bump.clone();
  bumpMap.repeat.set(repeatX, repeatY);
  bumpMap.needsUpdate = true;
  return new THREE.MeshStandardMaterial({
    map,
    bumpMap,
    bumpScale: extras.bumpScale ?? 0.035,
    roughness: extras.roughness ?? 0.88,
    metalness: extras.metalness ?? 0.04,
    color: extras.color ?? 0xffffff,
  });
}

// ---------- Arena ----------
function buildArena(tex) {
  // Square front wall (W === H), taller & narrower hall
  const H = 9;
  const W = 9;
  const zFront = 3.2;
  const zBack = -8.0;
  const D = zFront - zBack;
  const zCenter = (zFront + zBack) / 2;

  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(W, D),
    tiledMat(tex.floor, 5, 10, { roughness: 0.82, bumpScale: 0.04 })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.z = zCenter;
  scene.add(floor);

  const ceiling = new THREE.Mesh(
    new THREE.PlaneGeometry(W, D),
    tiledMat(tex.ceiling, 5, 10, { roughness: 0.92, bumpScale: 0.02 })
  );
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.set(0, H, zCenter);
  scene.add(ceiling);

  const wallMat = tiledMat(tex.wall, 5, 5, { roughness: 0.9, bumpScale: 0.03 });

  const back = new THREE.Mesh(new THREE.PlaneGeometry(W, H), wallMat);
  back.position.set(0, H / 2, zBack);
  scene.add(back);

  const left = new THREE.Mesh(new THREE.PlaneGeometry(D, H), wallMat.clone());
  left.rotation.y = Math.PI / 2;
  left.position.set(-W / 2, H / 2, zCenter);
  scene.add(left);

  const right = new THREE.Mesh(new THREE.PlaneGeometry(D, H), wallMat.clone());
  right.rotation.y = -Math.PI / 2;
  right.position.set(W / 2, H / 2, zCenter);
  scene.add(right);

  const barrierMat = tiledMat(tex.wall, 4, 1.2, { roughness: 0.86, bumpScale: 0.028 });
  const barrierH = 1.05;
  const barrierZ = zBack + 2.4;
  const barrier = new THREE.Mesh(new THREE.BoxGeometry(W * 0.92, barrierH, 0.4), barrierMat);
  barrier.position.set(0, barrierH / 2, barrierZ);
  scene.add(barrier);

  const cap = new THREE.Mesh(
    new THREE.BoxGeometry(W * 0.92, 0.08, 0.48),
    new THREE.MeshStandardMaterial({ color: 0x9a958c, roughness: 0.78, metalness: 0.08 })
  );
  cap.position.set(0, barrierH + 0.04, barrierZ);
  scene.add(cap);

  const crateMat = new THREE.MeshStandardMaterial({
    color: 0x8e8a82,
    roughness: 0.8,
    metalness: 0.1,
  });
  const crate1 = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.55, 0.55), crateMat);
  crate1.position.set(2.7, 0.275 + barrierH, barrierZ);
  scene.add(crate1);

  const crate2 = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.4, 0.45), crateMat.clone());
  crate2.position.set(3.35, 0.2 + barrierH, barrierZ - 0.1);
  crate2.rotation.y = 0.25;
  scene.add(crate2);
}

function addLights() {
  // Soft even Aim Lab fill
  scene.add(new THREE.AmbientLight(0xd8d2c6, 0.62));
  scene.add(new THREE.HemisphereLight(0xf0ece4, 0x8a8070, 0.45));

  const key = new THREE.DirectionalLight(0xfff5e6, 1.15);
  key.position.set(-1.2, 10, 3.5);
  key.target.position.set(0, 3.5, -5);
  scene.add(key);
  scene.add(key.target);

  const fill = new THREE.DirectionalLight(0xe8e4dc, 0.4);
  fill.position.set(5, 4, 2);
  scene.add(fill);

  const bounce = new THREE.PointLight(0xffe8c8, 5, 16, 2);
  bounce.position.set(0, 3.2, -6);
  scene.add(bounce);
}

// ---------- Valorant Ghost viewmodel ----------
function createPistolViewmodel() {
  const root = new THREE.Group();
  root.position.set(0.26, -0.27, -0.48);
  root.rotation.set(0.05, 0.08, 0.03);

  const slideMat = new THREE.MeshStandardMaterial({
    color: 0x1e2228,
    roughness: 0.42,
    metalness: 0.78,
  });
  const frameMat = new THREE.MeshStandardMaterial({
    color: 0x141618,
    roughness: 0.88,
    metalness: 0.18,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: 0x3a4048,
    roughness: 0.5,
    metalness: 0.65,
  });
  const sightMat = new THREE.MeshBasicMaterial({ color: 0xe8eef5 });
  const gloveMat = new THREE.MeshStandardMaterial({
    color: 0x1a1c20,
    roughness: 0.95,
    metalness: 0.04,
  });

  const gun = new THREE.Group();
  root.add(gun);

  const slide = new THREE.Group();
  slide.position.set(0, 0.072, -0.05);
  gun.add(slide);
  gun.userData.slide = slide;

  const slideBody = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.062, 0.34), slideMat);
  slide.add(slideBody);

  const slideNose = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.048, 0.06), slideMat);
  slideNose.position.set(0, -0.005, -0.195);
  slide.add(slideNose);

  for (let i = 0; i < 6; i++) {
    const ser = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.028, 0.006), accentMat);
    ser.position.set(0, 0.01, 0.1 - i * 0.012);
    slide.add(ser);
  }

  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.013, 0.07, 12), accentMat);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0.055, -0.26);
  gun.add(barrel);

  const frame = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.038, 0.24), frameMat);
  frame.position.set(0, 0.022, 0.01);
  gun.add(frame);

  const rail = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.012, 0.1), accentMat);
  rail.position.set(0, 0.002, -0.06);
  gun.add(rail);

  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.132, 0.072), frameMat);
  grip.position.set(0, -0.068, 0.1);
  grip.rotation.x = 0.3;
  gun.add(grip);

  for (let i = 0; i < 5; i++) {
    const ridge = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.007, 0.062), accentMat);
    ridge.position.set(0, -0.025 - i * 0.02, 0.1);
    ridge.rotation.x = 0.3;
    gun.add(ridge);
  }

  const mag = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.028, 0.062), slideMat);
  mag.position.set(0, -0.14, 0.118);
  mag.rotation.x = 0.3;
  gun.add(mag);

  const guard = new THREE.Mesh(new THREE.TorusGeometry(0.026, 0.006, 8, 14, Math.PI), frameMat);
  guard.rotation.set(0, Math.PI / 2, Math.PI / 2);
  guard.position.set(0, -0.008, 0.025);
  gun.add(guard);

  const trigger = new THREE.Mesh(new THREE.BoxGeometry(0.009, 0.026, 0.012), accentMat);
  trigger.position.set(0, -0.01, 0.018);
  gun.add(trigger);

  const rear = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.014, 0.018), slideMat);
  rear.position.set(0, 0.112, 0.1);
  gun.add(rear);
  const rd1 = new THREE.Mesh(new THREE.SphereGeometry(0.0038, 8, 8), sightMat);
  rd1.position.set(-0.009, 0.009, 0);
  rear.add(rd1);
  const rd2 = rd1.clone();
  rd2.position.x = 0.009;
  rear.add(rd2);

  const front = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.018, 0.012), slideMat);
  front.position.set(0, 0.112, -0.2);
  gun.add(front);
  const fd = new THREE.Mesh(new THREE.SphereGeometry(0.0042, 8, 8), sightMat);
  fd.position.set(0, 0.011, 0);
  front.add(fd);

  const hand = new THREE.Group();
  hand.position.set(0.018, -0.07, 0.155);
  root.add(hand);

  const palm = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.038, 0.08), gloveMat);
  palm.position.set(0.022, -0.022, 0.01);
  palm.rotation.set(0.38, 0.1, 0.38);
  hand.add(palm);

  const wrist = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.027, 0.085, 10), gloveMat);
  wrist.rotation.x = 1.05;
  wrist.position.set(0.05, -0.055, 0.095);
  hand.add(wrist);

  for (let i = 0; i < 4; i++) {
    const finger = new THREE.Mesh(new THREE.CapsuleGeometry(0.0085, 0.028, 4, 8), gloveMat);
    finger.position.set(-0.004, -0.042 - i * 0.015, 0.038 - i * 0.006);
    finger.rotation.set(1.05, 0.04, 0.1);
    hand.add(finger);
  }

  const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.0095, 0.022, 4, 8), gloveMat);
  thumb.position.set(0.038, -0.002, 0.012);
  thumb.rotation.set(0.25, 0.75, 0.55);
  hand.add(thumb);

  return {
    root,
    gun,
    restPos: root.position.clone(),
    restRot: root.rotation.clone(),
  };
}

function updateViewmodel(dt) {
  // Recover recoil
  state.recoil = THREE.MathUtils.damp(state.recoil, 0, 10, dt);
  state.recoilKick = THREE.MathUtils.damp(state.recoilKick, 0, 12, dt);

  const bob = state.phase === "playing" ? Math.sin(performance.now() * 0.002) * 0.002 : 0;
  const vm = viewmodel;
  vm.root.position.x = vm.restPos.x;
  vm.root.position.y = vm.restPos.y + bob - state.recoilKick * 0.02;
  vm.root.position.z = vm.restPos.z + state.recoilKick * 0.04;
  vm.root.rotation.x = vm.restRot.x - state.recoil * 0.35;
  vm.root.rotation.y = vm.restRot.y;
  vm.root.rotation.z = vm.restRot.z + state.recoil * 0.08;

  // Ghost slide kick
  const slide = vm.gun && vm.gun.userData.slide;
  if (slide) slide.position.z = -0.05 + state.recoilKick * 0.04;
}

function punchRecoil() {
  state.recoil = Math.min(1, state.recoil + 0.55);
  state.recoilKick = 1;
}

// ---------- Targets ----------
function makeTargetMaterial() {
  return new THREE.MeshStandardMaterial({
    color: 0xffe14a,
    emissive: 0xffcc00,
    emissiveIntensity: 0.35,
    roughness: 0.45,
    metalness: 0.05,
  });
}

function createTargetMesh(radius) {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, 24, 18), makeTargetMaterial());
  mesh.userData.isTarget = true;
  mesh.userData.born = performance.now();
  return mesh;
}

function rand(min, max) {
  return min + Math.random() * (max - min);
}

function spawnPosition(excludeMesh = null, avoidPos = null) {
  for (let i = 0; i < 120; i++) {
    const p = new THREE.Vector3(
      rand(SPAWN.x[0], SPAWN.x[1]),
      rand(SPAWN.y[0], SPAWN.y[1]),
      rand(SPAWN.z[0], SPAWN.z[1])
    );
    if (avoidPos && p.distanceTo(avoidPos) < SPAWN.killAvoid) continue;
    const ok = state.targets.every((t) => {
      if (t === excludeMesh) return true;
      return t.position.distanceTo(p) >= SPAWN.minGap;
    });
    if (ok) return p;
  }
  // Fallback: farthest from avoidPos among valid candidates
  let best = null;
  let bestDist = -1;
  for (let i = 0; i < 40; i++) {
    const p = new THREE.Vector3(
      rand(SPAWN.x[0], SPAWN.x[1]),
      rand(SPAWN.y[0], SPAWN.y[1]),
      rand(SPAWN.z[0], SPAWN.z[1])
    );
    const clear = state.targets.every((t) => {
      if (t === excludeMesh) return true;
      return t.position.distanceTo(p) >= SPAWN.minGap * 0.85;
    });
    if (!clear) continue;
    const d = avoidPos ? p.distanceTo(avoidPos) : 1;
    if (d > bestDist) {
      bestDist = d;
      best = p;
    }
  }
  return (
    best ||
    new THREE.Vector3(
      rand(SPAWN.x[0], SPAWN.x[1]),
      rand(SPAWN.y[0], SPAWN.y[1]),
      rand(SPAWN.z[0], SPAWN.z[1])
    )
  );
}

function disposeObject(obj) {
  obj.traverse((child) => {
    if (child.geometry) child.geometry.dispose();
    if (child.material) {
      if (Array.isArray(child.material)) child.material.forEach((m) => m.dispose());
      else child.material.dispose();
    }
  });
}

function clearTargets() {
  for (const t of state.targets) {
    targetGroup.remove(t);
    disposeObject(t);
  }
  state.targets = [];
}

function fillTargets() {
  clearTargets();
  for (let i = 0; i < TARGET_COUNT; i++) {
    const mesh = createTargetMesh(state.targetRadius);
    mesh.position.copy(spawnPosition());
    mesh.scale.setScalar(0.01);
    targetGroup.add(mesh);
    state.targets.push(mesh);
  }
}

function respawnTarget(mesh) {
  const lastPos = mesh.position.clone();
  mesh.position.copy(spawnPosition(mesh, lastPos));
  mesh.userData.born = performance.now();
  mesh.scale.setScalar(0.01);
  mesh.visible = true;
}

// ---------- Shatter FX ----------
/** Float in air ~0.5s, then quick dissolve */
const SHATTER_HOLD = 0.5;
const SHATTER_FADE = 0.12;

function shatterBall(pos, radius) {
  const r = radius || state.targetRadius;
  const shardMat = new THREE.MeshStandardMaterial({
    color: 0xffe14a,
    emissive: 0xffcc00,
    emissiveIntensity: 0.45,
    roughness: 0.5,
    metalness: 0.05,
    transparent: true,
    opacity: 1,
    depthWrite: false,
  });

  // Brief solid flash of the ball silhouette
  const shell = new THREE.Mesh(
    new THREE.IcosahedronGeometry(r * 1.02, 0),
    new THREE.MeshBasicMaterial({
      color: 0xfff3b0,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    })
  );
  shell.position.copy(pos);
  shell.userData.vel = new THREE.Vector3();
  shell.userData.life = 0.06;
  shell.userData.maxLife = 0.06;
  shell.userData.age = 0;
  shell.userData.kind = "flash";
  particleGroup.add(shell);
  state.particles.push(shell);

  // Break into shards — hang in air, then snap-fade
  const count = 10;
  const life = SHATTER_HOLD + SHATTER_FADE;
  for (let i = 0; i < count; i++) {
    const shard = new THREE.Mesh(
      new THREE.TetrahedronGeometry(r * rand(0.32, 0.55), 0),
      shardMat.clone()
    );
    const dir = new THREE.Vector3(
      Math.cos((Math.PI * 2 * i) / count + rand(-0.25, 0.25)),
      rand(-0.35, 1.0),
      Math.sin((Math.PI * 2 * i) / count + rand(-0.25, 0.25))
    ).normalize();
    shard.position.copy(pos).addScaledVector(dir, r * 0.15);
    shard.rotation.set(rand(0, Math.PI), rand(0, Math.PI), rand(0, Math.PI));
    // Quick outward burst, then mostly float
    shard.userData.vel = dir.multiplyScalar(rand(1.6, 3.2));
    shard.userData.spin = new THREE.Vector3(rand(-10, 10), rand(-10, 10), rand(-10, 10));
    shard.userData.life = life;
    shard.userData.maxLife = life;
    shard.userData.age = 0;
    shard.userData.kind = "shard";
    particleGroup.add(shard);
    state.particles.push(shard);
  }
}

function updateParticles(dt) {
  for (let i = state.particles.length - 1; i >= 0; i--) {
    const p = state.particles[i];
    p.userData.age = (p.userData.age || 0) + dt;
    p.userData.life -= dt;
    if (p.userData.life <= 0) {
      particleGroup.remove(p);
      disposeObject(p);
      state.particles.splice(i, 1);
      continue;
    }
    const kind = p.userData.kind || "shard";
    const age = p.userData.age;

    if (kind === "flash") {
      const lifeT = p.userData.life / (p.userData.maxLife || 0.06);
      p.scale.setScalar(0.95 + (1 - lifeT) * 0.2);
      p.material.opacity = lifeT;
    } else {
      // Burst hard first ~80ms, then float with light drag + gravity
      if (age < 0.08) {
        p.position.addScaledVector(p.userData.vel, dt);
        p.userData.vel.multiplyScalar(0.92);
      } else {
        p.userData.vel.y -= 1.8 * dt;
        p.userData.vel.multiplyScalar(0.985);
        p.position.addScaledVector(p.userData.vel, dt);
      }
      if (p.userData.spin) {
        p.rotation.x += p.userData.spin.x * dt;
        p.rotation.y += p.userData.spin.y * dt;
        p.rotation.z += p.userData.spin.z * dt;
        // Spin slows while floating
        p.userData.spin.multiplyScalar(0.98);
      }

      // Full opacity during hold, then rapid fade
      if (age < SHATTER_HOLD) {
        p.material.opacity = 1;
        p.scale.setScalar(1);
      } else {
        const fadeT = Math.max(0, p.userData.life / SHATTER_FADE);
        p.material.opacity = fadeT;
        p.scale.setScalar(0.35 + fadeT * 0.65);
      }
    }
  }
}

function clearParticles() {
  for (const p of state.particles) {
    particleGroup.remove(p);
    disposeObject(p);
  }
  state.particles = [];
}

// ---------- HUD / stats ----------
function accuracy() {
  if (state.shots === 0) return 100;
  return Math.round((state.hits / state.shots) * 1000) / 10;
}

function avgReaction() {
  if (!state.reactionTimes.length) return null;
  return Math.round(state.reactionTimes.reduce((a, b) => a + b, 0) / state.reactionTimes.length);
}

function bestReaction() {
  if (!state.reactionTimes.length) return null;
  return Math.min(...state.reactionTimes);
}

const HISTORY_KEY = "aimtraining.sixshot.history";
const HISTORY_MAX = 40;

function loadHistory() {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const list = JSON.parse(raw);
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

function saveHistory(list) {
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(list.slice(-HISTORY_MAX)));
  } catch {
    /* ignore quota */
  }
}

/** Append this round's final stats to persistent history. */
function recordRound() {
  const list = loadHistory();
  list.push({
    score: state.score,
    accuracy: accuracy(),
    kills: state.kills,
    duration: state.duration,
    at: Date.now(),
  });
  saveHistory(list);
  return list;
}

/** Perp distance from aim ray to point (sphere center). 0 = dead center. */
function rayPointError(origin, dir, point) {
  const toPoint = _tmpV.copy(point).sub(origin);
  const along = toPoint.dot(dir);
  _tmpClosest.copy(origin).addScaledVector(dir, along);
  return _tmpClosest.distanceTo(point);
}

/**
 * Points for a hit from normalized radial error t ∈ [0,1]
 * (0 = center, 1 = edge). Quadratic falloff ≈ Aim Lab precision feel.
 */
function hitPointsFromError(t) {
  const u = Math.max(0, Math.min(1, t));
  const w = 1 - u * u;
  return Math.round(SCORE_HIT_EDGE + (SCORE_HIT_CENTER - SCORE_HIT_EDGE) * w);
}

function applyScoreDelta(delta) {
  state.score = Math.max(0, state.score + delta);
}

function drawResultsChart(history) {
  const canvas = el.resultsChart;
  if (!canvas) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const cssW = canvas.clientWidth || 640;
  const cssH = 220;
  canvas.width = Math.floor(cssW * dpr);
  canvas.height = Math.floor(cssH * dpr);
  const ctx = canvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const w = cssW;
  const h = cssH;
  const pad = { l: 48, r: 48, t: 18, b: 30 };
  const plotW = w - pad.l - pad.r;
  const plotH = h - pad.t - pad.b;

  ctx.fillStyle = "#16181c";
  ctx.fillRect(0, 0, w, h);

  const data = history || loadHistory();
  if (!data.length) {
    ctx.fillStyle = "rgba(255,255,255,0.4)";
    ctx.font = "600 14px Rajdhani, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("暂无训练记录", w / 2, h / 2);
    return;
  }

  const maxN = data.length;
  const maxScore = Math.max(SCORE_HIT_CENTER, ...data.map((d) => d.score || 0));

  ctx.strokeStyle = "rgba(255,255,255,0.06)";
  ctx.lineWidth = 1;
  for (let i = 0; i <= 4; i++) {
    const y = pad.t + (plotH * i) / 4;
    ctx.beginPath();
    ctx.moveTo(pad.l, y);
    ctx.lineTo(pad.l + plotW, y);
    ctx.stroke();
  }

  const xAt = (i) => pad.l + (maxN <= 1 ? plotW / 2 : (i / (maxN - 1)) * plotW);
  const yScore = (s) => pad.t + plotH - (s / maxScore) * plotH;
  const yAcc = (a) => pad.t + plotH - (a / 100) * plotH;

  function drawLine(getter, yFn, color) {
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    data.forEach((d, i) => {
      const x = xAt(i);
      const y = yFn(getter(d));
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();
    ctx.fillStyle = color;
    data.forEach((d, i) => {
      const x = xAt(i);
      const y = yFn(getter(d));
      ctx.beginPath();
      ctx.arc(x, y, i === data.length - 1 ? 3.5 : 2.5, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  drawLine((d) => d.score || 0, yScore, "#c9a227");
  drawLine((d) => d.accuracy ?? 0, yAcc, "#3de0c5");

  ctx.fillStyle = "rgba(255,255,255,0.45)";
  ctx.font = "600 11px Rajdhani, sans-serif";
  ctx.textAlign = "right";
  ctx.fillText(String(Math.round(maxScore)), pad.l - 6, pad.t + 4);
  ctx.fillText("0", pad.l - 6, pad.t + plotH);
  ctx.textAlign = "left";
  ctx.fillText("100%", pad.l + plotW + 6, pad.t + 4);
  ctx.fillText("0%", pad.l + plotW + 6, pad.t + plotH);
  ctx.textAlign = "center";
  ctx.fillText("第1轮", pad.l, h - 8);
  ctx.fillText("第" + maxN + "轮", pad.l + plotW, h - 8);
}

function formatTime(sec) {
  const s = Math.max(0, Math.ceil(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`;
}

function updateHud() {
  el.score.textContent = String(state.score);
  el.accuracy.textContent = `${accuracy()}%`;
  el.kills.textContent = String(state.kills);
  const avg = avgReaction();
  el.avgMs.textContent = avg == null ? "—" : String(avg);
  el.timer.textContent = formatTime(state.remaining);
  el.timer.classList.toggle("urgent", state.remaining <= 10);
}

function mountSettings(panel) {
  if (!el.settingsBlock) return;
  el.settingsBlock.hidden = false;
  const slot = panel === "pause" ? el.pauseSettingsSlot : el.menuSettingsSlot;
  if (slot && el.settingsBlock.parentElement !== slot) slot.appendChild(el.settingsBlock);
}

function show(panel) {
  el.menu.classList.toggle("hidden", panel !== "menu");
  el.pause.classList.toggle("hidden", panel !== "pause");
  el.results.classList.toggle("hidden", panel !== "results");
  if (panel === "menu" || panel === "pause") {
    mountSettings(panel);
    applyCrosshair(false);
  }
}

// ---------- Look / pointer lock ----------
function applyLook() {
  const maxPitch = Math.PI / 2.4;
  state.pitch = Math.max(-maxPitch, Math.min(maxPitch, state.pitch));
  camera.rotation.order = "YXZ";
  camera.rotation.y = state.yaw;
  camera.rotation.x = state.pitch;
}

/** Valorant yaw = 0.07 deg/count at sens 1 */
const VALORANT_YAW_DEG = 0.07;
const DEG2RAD = Math.PI / 180;

function onMouseMove(e) {
  if (!state.locked || state.phase !== "playing") return;
  const scale = state.sensitivity * VALORANT_YAW_DEG * DEG2RAD;
  state.yaw -= e.movementX * scale;
  state.pitch -= e.movementY * scale;
  applyLook();
}

async function lockPointer() {
  try {
    await el.viewport.requestPointerLock();
  } catch {
    /* ignore */
  }
}

function unlockPointer() {
  if (document.pointerLockElement) document.exitPointerLock();
}

function onPointerLockChange() {
  state.locked = document.pointerLockElement === el.viewport;
  if (!state.locked && state.phase === "playing") pauseGame(false);
}

// ---------- Game flow ----------
function startGame() {
  state.targetRadius = SIZE_MAP[el.targetSize.value] || SIZE_MAP.small;
  state.sensitivity = Number(el.sensitivity.value);
  state.phase = "playing";
  state.score = 0;
  state.kills = 0;
  state.shots = 0;
  state.hits = 0;
  state.misses = 0;
  state.reactionTimes = [];
  state.combo = 0;
  state.sessionElapsed = 0;
  state.duration = Number(el.duration.value);
  state.remaining = state.duration;
  state.yaw = 0;
  state.pitch = 0;
  state.recoil = 0;
  state.recoilKick = 0;
  applyLook();
  clearParticles();
  fillTargets();
  show(null);
  el.hud.classList.remove("hidden");
  applyCrosshair(true);
  updateHud();
  state.clock.start();
  state.clock.getDelta();
  AudioFX.start();
  lockPointer();
}

function pauseGame(fromEsc = true) {
  if (state.phase !== "playing") return;
  state.phase = "paused";
  state.clock.stop();
  el.crosshair.classList.add("hidden");
  unlockPointer();
  show("pause");
}

function resumeGame() {
  if (state.phase !== "paused") return;
  state.phase = "playing";
  show(null);
  applyCrosshair(true);
  state.clock.start();
  state.clock.getDelta();
  lockPointer();
}

function endGame() {
  state.phase = "results";
  state.clock.stop();
  unlockPointer();
  el.hud.classList.add("hidden");
  el.crosshair.classList.add("hidden");

  el.rScore.textContent = String(state.score);
  el.rKills.textContent = String(state.kills);
  el.rAccuracy.textContent = `${accuracy()}%`;
  const avg = avgReaction();
  const best = bestReaction();
  el.rAvg.textContent = avg == null ? "—" : `${avg} ms`;
  el.rBest.textContent = best == null ? "—" : `${best} ms`;
  el.rMisses.textContent = String(state.misses);

  const history = recordRound();
  show("results");
  requestAnimationFrame(() => drawResultsChart(history));
  AudioFX.end();
}

function quitToMenu() {
  state.phase = "menu";
  state.clock.stop();
  unlockPointer();
  clearTargets();
  clearParticles();
  clearIdlePreview();
  el.hud.classList.add("hidden");
  el.crosshair.classList.add("hidden");
  state.yaw = 0;
  state.pitch = 0;
  applyLook();
  show("menu");
  applyCrosshair();
}

// ---------- Shooting ----------
function shoot() {
  if (state.phase !== "playing" || !state.locked) return;

  state.shots += 1;
  punchRecoil();
  raycaster.setFromCamera(shootDir, camera);
  _rayOrigin.copy(raycaster.ray.origin);
  _rayDir.copy(raycaster.ray.direction);

  const hit = pickTargetHit(_rayOrigin, _rayDir);

  if (hit) {
    const { mesh, error, radius } = hit;
    const reaction = Math.round(performance.now() - mesh.userData.born);
    state.reactionTimes.push(reaction);
    state.hits += 1;
    state.kills += 1;
    state.combo += 1;
    const hitPos = mesh.position.clone();
    shatterBall(hitPos, radius);
    respawnTarget(mesh);
    applyScoreDelta(hitPointsFromError(error / radius));
    AudioFX.hit();
  } else {
    state.misses += 1;
    state.combo = 0;
    applyScoreDelta(SCORE_MISS);
    AudioFX.miss();
  }
  updateHud();
}

/** Best target under the crosshair: geometric hit or soft cone forgiveness. */
function pickTargetHit(origin, dir) {
  let best = null;
  let bestError = Infinity;

  for (const t of state.targets) {
    const radius = t.geometry.parameters.radius || state.targetRadius;
    const error = rayPointError(origin, dir, t.position);
    // Soft hitbox ~1.2× radius (tiny far spheres)
    const acceptR = radius * 1.2;
    if (error <= acceptR && error < bestError) {
      bestError = error;
      best = { mesh: t, error, radius };
    }
  }
  return best;
}

// ---------- Idle preview ----------
const idleTargets = [];
function ensureIdlePreview() {
  if (idleTargets.length) return;
  for (let i = 0; i < 6; i++) {
    const mesh = createTargetMesh(SIZE_MAP.small);
    mesh.userData.idleAngle = (Math.PI * 2 * i) / 6;
    mesh.position.set(
      Math.cos(mesh.userData.idleAngle) * 3.2,
      3.2 + Math.sin(mesh.userData.idleAngle * 2) * 1.1,
      -7.2
    );
    targetGroup.add(mesh);
    idleTargets.push(mesh);
  }
}

function clearIdlePreview() {
  for (const m of idleTargets) {
    targetGroup.remove(m);
    disposeObject(m);
  }
  idleTargets.length = 0;
}

function updateIdlePreview(t) {
  ensureIdlePreview();
  for (const m of idleTargets) {
    const a = m.userData.idleAngle;
    m.position.x = Math.cos(a + t * 0.08) * 3.4;
    m.position.y = 3.2 + Math.sin(a * 2 + t * 0.5) * 1.2;
    m.position.z = -7.2;
  }
}

// ---------- Frame ----------
function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(0.05, state.clock.running ? state.clock.getDelta() : 0.016);
  const t = performance.now() * 0.001;

  updateViewmodel(dt);

  if (state.phase === "playing") {
    state.remaining = Math.max(0, state.remaining - dt);
    if (state.remaining <= 0) {
      state.remaining = 0;
      updateHud();
      endGame();
    } else {
      updateHud();
    }

    for (const mesh of state.targets) {
      const s = mesh.scale.x;
      if (s < 1) mesh.scale.setScalar(Math.min(1, s + dt * 10));
    }
    updateParticles(dt);
  } else if (state.phase === "paused") {
    updateParticles(dt);
  } else if (state.phase === "menu" || state.phase === "results") {
    if (state.targets.length === 0) updateIdlePreview(t);
  }

  renderer.render(scene, camera);
}

function resize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h, false);
  renderer.domElement.style.width = "100%";
  renderer.domElement.style.height = "100%";
}

// ---------- Events ----------
window.addEventListener("resize", resize);
document.addEventListener("pointerlockchange", onPointerLockChange);
document.addEventListener("mousemove", onMouseMove);

el.viewport.addEventListener("mousedown", (e) => {
  if (e.button !== 0) return;
  if (state.phase === "playing") {
    if (!state.locked) lockPointer();
    else shoot();
  }
});

window.addEventListener("keydown", (e) => {
  if (e.code === "KeyR" && (state.phase === "playing" || state.phase === "paused" || state.phase === "results")) {
    clearIdlePreview();
    startGame();
  }
});

document.getElementById("btn-start").addEventListener("click", () => {
  clearIdlePreview();
  startGame();
});
document.getElementById("btn-resume").addEventListener("click", resumeGame);
document.getElementById("btn-quit").addEventListener("click", quitToMenu);
document.getElementById("btn-retry").addEventListener("click", () => {
  clearIdlePreview();
  startGame();
});
document.getElementById("btn-menu").addEventListener("click", quitToMenu);

/** Integer SVG layout — identical thickness on all arms */
function layoutCrossSvg(root, gap, len, thick, color) {
  const svg = root && root.querySelector(".ch-svg");
  if (!svg) return;
  const t = Math.max(1, Math.round(thick));
  const g = Math.max(0, Math.round(gap));
  const L = Math.max(1, Math.round(len));
  const half = Math.floor(t / 2);
  const extent = g + L;
  svg.setAttribute("width", "1");
  svg.setAttribute("height", "1");
  svg.style.overflow = "visible";

  const arms = {
    top: { x: -half, y: -extent, w: t, h: L },
    bottom: { x: -half, y: g, w: t, h: L },
    left: { x: -extent, y: -half, w: L, h: t },
    right: { x: g, y: -half, w: L, h: t },
  };
  for (const [name, box] of Object.entries(arms)) {
    const rect = svg.querySelector(".ch-" + name);
    if (!rect) continue;
    rect.setAttribute("x", String(box.x));
    rect.setAttribute("y", String(box.y));
    rect.setAttribute("width", String(box.w));
    rect.setAttribute("height", String(box.h));
    rect.setAttribute("fill", color);
  }
}

function applyCrosshair(show) {
  if (show === void 0) show = state.phase === "playing";
  const style = el.crosshairStyle.value;
  const size = Math.max(1, Math.round(Number(el.crosshairSize.value)));
  const gap = Math.max(0, Math.round(Number(el.crosshairGap.value)));
  const len = Math.max(1, Math.round(Number(el.crosshairLen.value)));
  const thick = Math.max(1, Math.round(Number(el.crosshairThick.value)));
  const color = el.crosshairColor.value;
  const isCross = style === "cross";

  const applyNode = (node) => {
    if (!node) return;
    node.className = "style-" + style + (node === el.crosshair && !show ? " hidden" : "");
    node.style.setProperty("--ch-color", color);
    node.style.setProperty("--ch-size", size + "px");
    layoutCrossSvg(node, gap, len, thick, color);
  };

  applyNode(el.crosshair);
  applyNode(el.chPreview);
  if (el.chPreview) el.chPreview.classList.remove("hidden");

  el.crosshairSizeValue.textContent = String(size);
  el.crosshairGapValue.textContent = String(gap);
  el.crosshairLenValue.textContent = String(len);
  el.crosshairThickValue.textContent = String(thick);

  if (el.crosshairSizeRow) el.crosshairSizeRow.classList.toggle("hidden", isCross);
  if (el.crosshairGapRow) el.crosshairGapRow.classList.toggle("hidden", !isCross);
  if (el.crosshairLenRow) el.crosshairLenRow.classList.toggle("hidden", !isCross);
  if (el.crosshairThickRow) el.crosshairThickRow.classList.toggle("hidden", !isCross);
}

el.sensitivity.addEventListener("input", () => {
  el.sensValue.textContent = Number(el.sensitivity.value).toFixed(2);
  state.sensitivity = Number(el.sensitivity.value);
});
el.crosshairStyle.addEventListener("change", () => applyCrosshair());
el.crosshairSize.addEventListener("input", () => applyCrosshair());
el.crosshairGap.addEventListener("input", () => applyCrosshair());
el.crosshairLen.addEventListener("input", () => applyCrosshair());
el.crosshairThick.addEventListener("input", () => applyCrosshair());
el.crosshairColor.addEventListener("input", () => applyCrosshair());

mountSettings("menu");
applyCrosshair();
applyLook();
ensureIdlePreview();
animate();
