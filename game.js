import * as THREE from 'three';
import { GLTFLoader } from './lib/GLTFLoader.js';

// ---------- 기본 설정 ----------
const CELL = 50;           // 도로 중심선 간격
const ROAD_W = 10;         // 도로 폭
const ROADS = [-100, -50, 0, 50, 100];
const BOUND = 103;         // 주행 가능 범위
const CAR_YAW = 0;         // 켄니 차량 모델은 +Z 방향이 앞

const app = document.getElementById('app');
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
app.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x9fd7f0);
scene.fog = new THREE.Fog(0x9fd7f0, 120, 260);

const camera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 0.1, 500);
camera.position.set(0, 30, -30);

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// ---------- 조명 ----------
scene.add(new THREE.HemisphereLight(0xcfe8ff, 0x6a8f52, 0.9));
const sun = new THREE.DirectionalLight(0xfff2d8, 1.6);
sun.position.set(40, 70, 30);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -70; sun.shadow.camera.right = 70;
sun.shadow.camera.top = 70; sun.shadow.camera.bottom = -70;
sun.shadow.camera.far = 220;
sun.shadow.bias = -0.0006;
scene.add(sun, sun.target);

// ---------- 사운드 ----------
const SND = {
  pickup: 'assets/sounds/confirmation_001.ogg',
  deliver: 'assets/sounds/glass_002.ogg',
  crash: 'assets/sounds/bong_001.ogg',
  cone: 'assets/sounds/drop_002.ogg',
  warn: 'assets/sounds/error_004.ogg',
};
const audioCache = {};
function playSound(name, vol = 0.6) {
  try {
    if (!audioCache[name]) audioCache[name] = new Audio(SND[name]);
    const a = audioCache[name].cloneNode();
    a.volume = vol;
    a.play().catch(() => {});
  } catch (e) { /* 사운드 실패는 무시 */ }
}

// ---------- 모델 로딩 ----------
const loader = new GLTFLoader();
const models = {};
const MODEL_LIST = [
  'car/delivery', 'car/sedan', 'car/taxi', 'car/police', 'car/suv',
  'car/hatchback-sports', 'car/cone',
  'city/building-type-a', 'city/building-type-b', 'city/building-type-c',
  'city/building-type-d', 'city/building-type-e', 'city/building-type-f',
  'city/building-type-g', 'city/building-type-h',
  'city/tree-large', 'city/tree-small', 'city/planter',
  'food/burger-cheese', 'food/pizza', 'food/taco', 'food/hot-dog',
  'food/donut-sprinkles',
];

function loadModel(name) {
  return new Promise((resolve, reject) => {
    loader.load(`assets/models/${name}.glb`, g => {
      const obj = g.scene;
      obj.traverse(m => {
        if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; }
      });
      models[name] = obj;
      resolve(obj);
    }, undefined, reject);
  });
}

// 복제 후 바닥 정렬 + 크기 조정 (maxDim: 가장 긴 변의 목표 길이)
function spawn(name, maxDim) {
  const obj = models[name].clone(true);
  const box = new THREE.Box3().setFromObject(obj);
  const size = box.getSize(new THREE.Vector3());
  const s = maxDim / Math.max(size.x, size.y, size.z);
  obj.scale.setScalar(s);
  const box2 = new THREE.Box3().setFromObject(obj);
  const center = box2.getCenter(new THREE.Vector3());
  const wrap = new THREE.Group();
  obj.position.set(-center.x, -box2.min.y, -center.z);
  wrap.add(obj);
  return wrap;
}

// ---------- 지형 ----------
const obstacles = []; // {x, z, hw, hd} AABB

function buildGround() {
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(400, 400),
    new THREE.MeshLambertMaterial({ color: 0x7cb860 })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  const asphalt = new THREE.MeshLambertMaterial({ color: 0x3d434c });
  const lineMat = new THREE.MeshBasicMaterial({ color: 0xdfe3e8 });
  const len = ROADS[ROADS.length - 1] - ROADS[0] + ROAD_W;

  for (const r of ROADS) {
    const h = new THREE.Mesh(new THREE.BoxGeometry(len, 0.1, ROAD_W), asphalt);
    h.position.set(0, 0.02, r);
    h.receiveShadow = true;
    scene.add(h);
    const v = new THREE.Mesh(new THREE.BoxGeometry(ROAD_W, 0.1, len), asphalt);
    v.position.set(r, 0.02, 0);
    v.receiveShadow = true;
    scene.add(v);
  }
  // 중앙선 점선
  const dashG = new THREE.BoxGeometry(1.8, 0.02, 0.35);
  const dashGv = new THREE.BoxGeometry(0.35, 0.02, 1.8);
  for (const r of ROADS) {
    for (let d = -102; d <= 102; d += 5) {
      if (ROADS.some(o => Math.abs(d - o) < ROAD_W / 2 + 1)) continue; // 교차로 제외
      const m1 = new THREE.Mesh(dashG, lineMat);
      m1.position.set(d, 0.09, r);
      scene.add(m1);
      const m2 = new THREE.Mesh(dashGv, lineMat);
      m2.position.set(r, 0.09, d);
      scene.add(m2);
    }
  }
  // 외곽 울타리(생울타리)
  const hedgeMat = new THREE.MeshLambertMaterial({ color: 0x4e7a3a });
  const hedgeLen = 2 * (BOUND + 5);
  for (const [x, z, w, d] of [
    [0, BOUND + 4, hedgeLen, 2], [0, -BOUND - 4, hedgeLen, 2],
    [BOUND + 4, 0, 2, hedgeLen], [-BOUND - 4, 0, 2, hedgeLen],
  ]) {
    const hg = new THREE.Mesh(new THREE.BoxGeometry(w, 2.5, d), hedgeMat);
    hg.position.set(x, 1.25, z);
    hg.castShadow = true;
    scene.add(hg);
  }
}

function addObstacleFromObject(obj, shrink = 0.85) {
  const box = new THREE.Box3().setFromObject(obj);
  const size = box.getSize(new THREE.Vector3());
  const c = box.getCenter(new THREE.Vector3());
  obstacles.push({ x: c.x, z: c.z, hw: size.x / 2 * shrink, hd: size.z / 2 * shrink });
}

const houses = []; // {doorX, doorZ, mesh}
let restaurant = null; // {x, z}

function buildCity() {
  const buildingTypes = ['city/building-type-a', 'city/building-type-b', 'city/building-type-c',
    'city/building-type-d', 'city/building-type-e', 'city/building-type-f', 'city/building-type-g'];
  const rng = mulberry32(20260705);

  for (let bi = -2; bi <= 1; bi++) {
    for (let bj = -2; bj <= 1; bj++) {
      const cx = bi * CELL + CELL / 2;
      const cz = bj * CELL + CELL / 2;
      const isRestaurantBlock = (bi === 0 && bj === 0);

      // 각 변에 집 배치 (변: 0=N(-z), 1=S(+z), 2=W(-x), 3=E(+x))
      const sides = [0, 1, 2, 3];
      for (const side of sides) {
        if (rng() < 0.25) continue;
        const along = (rng() < 0.5 ? -1 : 1) * (4 + rng() * 6);
        let hx = cx, hz = cz, rot = 0;
        if (side === 0) { hz = cz - 13; hx = cx + along; rot = Math.PI; }
        if (side === 1) { hz = cz + 13; hx = cx + along; rot = 0; }
        if (side === 2) { hx = cx - 13; hz = cz + along; rot = -Math.PI / 2; }
        if (side === 3) { hx = cx + 13; hz = cz + along; rot = Math.PI / 2; }

        if (isRestaurantBlock && side === 0) {
          // 식당: 블록 북쪽에 크게 배치
          const b = spawn('city/building-type-h', 14);
          b.position.set(cx, 0, cz - 12);
          b.rotation.y = Math.PI;
          scene.add(b);
          addObstacleFromObject(b);
          restaurant = { x: cx, z: cz - 24 };
          continue;
        }
        const type = buildingTypes[Math.floor(rng() * buildingTypes.length)];
        const b = spawn(type, 9 + rng() * 3);
        b.position.set(hx, 0, hz);
        b.rotation.y = rot;
        scene.add(b);
        addObstacleFromObject(b);

        // 배달 지점: 집 앞 도로변
        let dx = hx, dz = hz;
        if (side === 0) dz = cz - 22;
        if (side === 1) dz = cz + 22;
        if (side === 2) dx = cx - 22;
        if (side === 3) dx = cx + 22;
        if (!isRestaurantBlock) houses.push({ doorX: dx, doorZ: dz, mesh: b });
      }

      // 나무
      const nTrees = 1 + Math.floor(rng() * 3);
      for (let t = 0; t < nTrees; t++) {
        const tree = spawn(rng() < 0.5 ? 'city/tree-large' : 'city/tree-small', 4.5 + rng() * 3);
        tree.position.set(cx + (rng() - 0.5) * 14, 0, cz + (rng() - 0.5) * 14);
        tree.rotation.y = rng() * Math.PI * 2;
        scene.add(tree);
        const box = new THREE.Box3().setFromObject(tree);
        const c = box.getCenter(new THREE.Vector3());
        obstacles.push({ x: c.x, z: c.z, hw: 0.7, hd: 0.7 });
      }
    }
  }
}

function mulberry32(a) {
  return function () {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

// ---------- 콘 (칠 수 있는 장애물) ----------
const cones = []; // {obj, vel, vy, spin, hit}
function buildCones() {
  const rng = mulberry32(777);
  for (let i = 0; i < 24; i++) {
    const road = ROADS[Math.floor(rng() * ROADS.length)];
    const along = -95 + rng() * 190;
    const off = (rng() - 0.5) * 7;
    const horizontal = rng() < 0.5;
    const x = horizontal ? along : road + off;
    const z = horizontal ? road + off : along;
    const c = spawn('car/cone', 1.1);
    c.position.set(x, 0, z);
    scene.add(c);
    cones.push({ obj: c, vel: new THREE.Vector3(), vy: 0, spin: 0, flying: false });
  }
}

// ---------- 교통 차량 ----------
const traffic = []; // {obj, axis, line, lane, dir, speed, pos}
function buildTraffic() {
  const types = ['sedan', 'taxi', 'suv', 'police', 'hatchback-sports'];
  const rng = mulberry32(4242);
  for (let i = 0; i < 10; i++) {
    const type = types[i % types.length];
    const obj = spawn('car/' + type, 4.2);
    const axis = rng() < 0.5 ? 'x' : 'z';
    const line = ROADS[Math.floor(rng() * ROADS.length)];
    const dir = rng() < 0.5 ? 1 : -1;
    const lane = 2.6 * dir;
    scene.add(obj);
    traffic.push({ obj, axis, line, lane, dir, speed: 8 + rng() * 6, pos: -100 + rng() * 200 });
  }
}

// ---------- 플레이어 ----------
const player = {
  group: null, heading: 0, speed: 0,
  pos: new THREE.Vector3(0, 0, -15),
  crashCooldown: 0,
};
let foodOnRoof = null;
let arrow = null;

function buildPlayer() {
  player.group = new THREE.Group();
  const van = spawn('car/delivery', 4.4);
  van.rotation.y = CAR_YAW;
  player.group.add(van);
  player.group.position.copy(player.pos);
  scene.add(player.group);

  const arrowGeo = new THREE.ConeGeometry(0.55, 1.6, 12);
  arrowGeo.rotateX(Math.PI / 2);
  arrow = new THREE.Mesh(arrowGeo, new THREE.MeshBasicMaterial({ color: 0xffd54a }));
  arrow.position.y = 4.2;
  scene.add(arrow);
}

// ---------- 목표 표시 (비콘) ----------
let beacon = null, beaconRing = null;
function buildBeacon() {
  beacon = new THREE.Mesh(
    new THREE.CylinderGeometry(2.2, 2.2, 40, 20, 1, true),
    new THREE.MeshBasicMaterial({ color: 0xffd54a, transparent: true, opacity: 0.28, side: THREE.DoubleSide, depthWrite: false })
  );
  beacon.position.y = 20;
  scene.add(beacon);
  beaconRing = new THREE.Mesh(
    new THREE.RingGeometry(2.4, 3.4, 32),
    new THREE.MeshBasicMaterial({ color: 0xffd54a, transparent: true, opacity: 0.85, side: THREE.DoubleSide })
  );
  beaconRing.rotation.x = -Math.PI / 2;
  beaconRing.position.y = 0.12;
  scene.add(beaconRing);
}

// 식당 위 둥둥 떠있는 버거 간판
let burgerSign = null;
function buildRestaurantSign() {
  burgerSign = spawn('food/burger-cheese', 3.2);
  burgerSign.position.set(restaurant.x, 9, restaurant.z + 12);
  scene.add(burgerSign);
}

// ---------- 게임 상태 ----------
const FOODS = ['food/burger-cheese', 'food/pizza', 'food/taco', 'food/hot-dog', 'food/donut-sprinkles'];
const state = {
  running: false, score: 0, delivered: 0, combo: 0,
  timeLeft: 75, phase: 'pickup', target: null, targetHouse: null,
  warned: false,
};

function setPickupTarget() {
  state.phase = 'pickup';
  state.target = { x: restaurant.x, z: restaurant.z };
  updateMissionUI();
}

function setDeliveryTarget() {
  state.phase = 'deliver';
  let h;
  do { h = houses[Math.floor(Math.random() * houses.length)]; }
  while (state.targetHouse === h);
  state.targetHouse = h;
  state.target = { x: h.doorX, z: h.doorZ };
  updateMissionUI();
}

// ---------- 입력 ----------
const keys = {};
window.addEventListener('keydown', e => {
  keys[e.code] = true;
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
});
window.addEventListener('keyup', e => { keys[e.code] = false; });

// ---------- HUD ----------
const $ = id => document.getElementById(id);
function updateHUD() {
  $('score').textContent = state.score;
  $('time').textContent = Math.max(0, Math.ceil(state.timeLeft));
  $('delivered').textContent = state.delivered;
  $('timer').classList.toggle('low', state.timeLeft <= 10);
}
function updateMissionUI() {
  const d = Math.round(Math.hypot(player.pos.x - state.target.x, player.pos.z - state.target.z));
  $('mission').innerHTML = state.phase === 'pickup'
    ? `🍔 Pick up food at the restaurant <span class="dist">${d}m</span>`
    : `🏠 Deliver to the yellow-beacon house <span class="dist">${d}m</span>`;
}
let toastTimer = null;
function toast(msg, ms = 1200) {
  const t = $('toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), ms);
}

// ---------- 충돌 ----------
function resolveObstacles() {
  const r = 1.4;
  for (const o of obstacles) {
    const dx = player.pos.x - o.x;
    const dz = player.pos.z - o.z;
    const px = o.hw + r - Math.abs(dx);
    const pz = o.hd + r - Math.abs(dz);
    if (px > 0 && pz > 0) {
      if (px < pz) player.pos.x += Math.sign(dx || 1) * px;
      else player.pos.z += Math.sign(dz || 1) * pz;
      if (Math.abs(player.speed) > 6 && player.crashCooldown <= 0) {
        playSound('crash', 0.5);
        player.crashCooldown = 0.6;
        state.combo = 0;
      }
      player.speed *= 0.35;
    }
  }
  // 외곽 경계
  if (Math.abs(player.pos.x) > BOUND) { player.pos.x = Math.sign(player.pos.x) * BOUND; player.speed *= 0.4; }
  if (Math.abs(player.pos.z) > BOUND) { player.pos.z = Math.sign(player.pos.z) * BOUND; player.speed *= 0.4; }
}

// ---------- 메인 루프 ----------
const clock = new THREE.Clock();
let elapsed = 0;

function tick() {
  requestAnimationFrame(tick);
  const dt = Math.min(clock.getDelta(), 0.05);
  elapsed += dt;

  if (state.running) {
    updatePlayer(dt);
    updateTraffic(dt);
    updateCones(dt);
    updateGame(dt);
  }
  updateCamera(dt);
  updateVisuals(dt);
  renderer.render(scene, camera);
}

function updatePlayer(dt) {
  const fwd = keys['KeyW'] || keys['ArrowUp'];
  const back = keys['KeyS'] || keys['ArrowDown'];
  const left = keys['KeyA'] || keys['ArrowLeft'];
  const right = keys['KeyD'] || keys['ArrowRight'];
  const brake = keys['Space'];

  const MAX_F = 27, MAX_B = -11;
  if (fwd) player.speed += 24 * dt;
  else if (back) player.speed -= 20 * dt;
  else player.speed -= Math.sign(player.speed) * Math.min(Math.abs(player.speed), 10 * dt);
  if (brake) player.speed -= Math.sign(player.speed) * Math.min(Math.abs(player.speed), 30 * dt);
  player.speed = Math.max(MAX_B, Math.min(MAX_F, player.speed));

  const steerInput = (left ? 1 : 0) - (right ? 1 : 0);
  const grip = Math.min(Math.abs(player.speed) / 9, 1);
  const steerMul = brake ? 1.7 : 1.0;
  player.heading += steerInput * 2.1 * steerMul * grip * dt * Math.sign(player.speed || 1);

  player.pos.x += Math.sin(player.heading) * player.speed * dt;
  player.pos.z += Math.cos(player.heading) * player.speed * dt;
  player.crashCooldown -= dt;

  resolveObstacles();

  player.group.position.copy(player.pos);
  player.group.rotation.y = player.heading;
  // 코너링 시 살짝 기울기
  player.group.rotation.z = THREE.MathUtils.lerp(
    player.group.rotation.z, -steerInput * grip * 0.06, 1 - Math.exp(-dt * 8));
}

function updateTraffic(dt) {
  for (const t of traffic) {
    t.pos += t.speed * t.dir * dt;
    if (t.pos > 104) t.pos = -104;
    if (t.pos < -104) t.pos = 104;
    let x, z, yaw;
    if (t.axis === 'x') { x = t.pos; z = t.line + t.lane; yaw = t.dir > 0 ? Math.PI / 2 : -Math.PI / 2; }
    else { x = t.line - t.lane; z = t.pos; yaw = t.dir > 0 ? 0 : Math.PI; }
    t.obj.position.set(x, 0, z);
    t.obj.rotation.y = yaw + CAR_YAW;

    const d = Math.hypot(player.pos.x - x, player.pos.z - z);
    if (d < 2.6 && player.crashCooldown <= 0) {
      playSound('crash', 0.7);
      toast('💥 CRASH!', 900);
      player.crashCooldown = 1.0;
      state.combo = 0;
      state.timeLeft = Math.max(0, state.timeLeft - 3);
      player.speed *= -0.4;
    }
  }
}

function updateCones(dt) {
  for (const c of cones) {
    if (!c.flying) {
      const d = Math.hypot(player.pos.x - c.obj.position.x, player.pos.z - c.obj.position.z);
      if (d < 1.7 && Math.abs(player.speed) > 3) {
        c.flying = true;
        const dir = new THREE.Vector3(
          c.obj.position.x - player.pos.x, 0, c.obj.position.z - player.pos.z).normalize();
        c.vel.copy(dir).multiplyScalar(Math.abs(player.speed) * 0.8);
        c.vy = 5 + Math.abs(player.speed) * 0.25;
        c.spin = (Math.random() - 0.5) * 12;
        playSound('cone', 0.5);
      }
    } else {
      c.obj.position.x += c.vel.x * dt;
      c.obj.position.z += c.vel.z * dt;
      c.obj.position.y += c.vy * dt;
      c.vy -= 22 * dt;
      c.vel.multiplyScalar(1 - 1.5 * dt);
      c.obj.rotation.x += c.spin * dt;
      c.obj.rotation.z += c.spin * 0.7 * dt;
      if (c.obj.position.y < 0) {
        c.obj.position.y = 0;
        c.vy *= -0.35;
        if (Math.abs(c.vy) < 1) { c.vy = 0; c.spin *= 0.5; }
      }
    }
  }
}

function updateGame(dt) {
  state.timeLeft -= dt;
  if (state.timeLeft <= 10 && !state.warned) { state.warned = true; playSound('warn', 0.6); }
  if (state.timeLeft <= 0) { endGame(); return; }

  const d = Math.hypot(player.pos.x - state.target.x, player.pos.z - state.target.z);
  if (d < 5) {
    if (state.phase === 'pickup') {
      playSound('pickup', 0.7);
      const food = FOODS[Math.floor(Math.random() * FOODS.length)];
      if (foodOnRoof) player.group.remove(foodOnRoof);
      foodOnRoof = spawn(food, 1.5);
      foodOnRoof.position.y = 2.1;
      player.group.add(foodOnRoof);
      toast('Picked up! 🛵', 1000);
      setDeliveryTarget();
    } else {
      playSound('deliver', 0.8);
      state.delivered++;
      state.combo++;
      const gain = 100 + (state.combo - 1) * 25;
      state.score += gain;
      state.timeLeft = Math.min(99, state.timeLeft + 13);
      toast(`Delivered! +${gain} ${state.combo > 1 ? `(Combo x${state.combo})` : ''} ⏱+13s`, 1400);
      if (foodOnRoof) { player.group.remove(foodOnRoof); foodOnRoof = null; }
      setPickupTarget();
    }
  }
  updateMissionUI();
  updateHUD();
}

function updateCamera(dt) {
  const back = new THREE.Vector3(
    -Math.sin(player.heading), 0, -Math.cos(player.heading));
  const desired = player.pos.clone()
    .addScaledVector(back, 11)
    .add(new THREE.Vector3(0, 6.5, 0));
  const k = 1 - Math.exp(-dt * 4.5);
  camera.position.lerp(desired, k);
  const look = player.pos.clone().addScaledVector(back, -6).add(new THREE.Vector3(0, 1.5, 0));
  camera.lookAt(look);

  // 그림자 카메라가 플레이어를 따라다니게
  sun.position.set(player.pos.x + 40, 70, player.pos.z + 30);
  sun.target.position.set(player.pos.x, 0, player.pos.z);
}

function updateVisuals(dt) {
  if (arrow && state.target) {
    arrow.position.set(player.pos.x, 4.2 + Math.sin(elapsed * 3) * 0.25, player.pos.z);
    arrow.lookAt(state.target.x, 4.2, state.target.z);
  }
  if (beacon && state.target) {
    beacon.position.set(state.target.x, 20, state.target.z);
    beaconRing.position.set(state.target.x, 0.12, state.target.z);
    const pulse = 1 + Math.sin(elapsed * 4) * 0.15;
    beaconRing.scale.setScalar(pulse);
    const isPickup = state.phase === 'pickup';
    beacon.material.color.setHex(isPickup ? 0xff7043 : 0xffd54a);
    beaconRing.material.color.setHex(isPickup ? 0xff7043 : 0xffd54a);
  }
  if (burgerSign) {
    burgerSign.rotation.y += dt * 1.2;
    burgerSign.position.y = 9 + Math.sin(elapsed * 2) * 0.4;
  }
  if (foodOnRoof) foodOnRoof.rotation.y += dt * 2;
}

// ---------- 시작/종료 ----------
function startGame() {
  state.running = true;
  state.score = 0; state.delivered = 0; state.combo = 0;
  state.timeLeft = 75; state.warned = false;
  player.pos.set(0, 0, -15);
  player.heading = 0; player.speed = 0;
  if (foodOnRoof) { player.group.remove(foodOnRoof); foodOnRoof = null; }
  for (const c of cones) {
    // 콘 위치는 리셋하지 않고 그대로 (재밌으니까)
  }
  $('start-overlay').classList.add('hidden');
  $('over-overlay').classList.add('hidden');
  $('hud-top').style.display = 'flex';
  $('mission').style.display = 'block';
  setPickupTarget();
  updateHUD();
}

function endGame() {
  state.running = false;
  $('hud-top').style.display = 'none';
  $('mission').style.display = 'none';
  $('over-sub').innerHTML = `You completed <b>${state.delivered}</b> deliveries!`;
  $('final-score').textContent = state.score + ' pts';
  $('over-overlay').classList.remove('hidden');
  playSound('warn', 0.5);
}

$('start-btn').addEventListener('click', startGame);
$('retry-btn').addEventListener('click', startGame);

// ---------- 초기화 ----------
async function init() {
  await Promise.all(MODEL_LIST.map(loadModel));
  buildGround();
  buildCity();
  buildCones();
  buildTraffic();
  buildPlayer();
  buildBeacon();
  buildRestaurantSign();
  $('loading').style.display = 'none';
  $('start-btn').style.display = 'block';
  tick();
}

init().catch(err => {
  $('loading').textContent = '로딩 실패: ' + err.message;
  console.error(err);
});
