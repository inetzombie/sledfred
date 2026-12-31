import * as THREE from 'three';

// ---------- setup ----------
const Q = new URLSearchParams(location.search), DEBUG = Q.get('debug') === '1';
const $ = id => document.getElementById(id);
const canvas = $('c');
const mobile = matchMedia('(pointer:coarse)').matches || innerWidth < 700;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: !mobile, powerPreference: 'high-performance' });
let dprCap = Math.min(devicePixelRatio || 1, mobile ? 1.5 : 2), dpr = dprCap;
renderer.setPixelRatio(dpr);
const SKY = 0xcfe9ff;
renderer.setClearColor(SKY);
const scene = new THREE.Scene();
scene.fog = new THREE.Fog(SKY, 45, mobile ? 120 : 150);
const camera = new THREE.PerspectiveCamera(62, 1, 0.3, 400);
scene.add(new THREE.HemisphereLight(0xffffff, 0x9fbede, 1.5));
const sun = new THREE.DirectionalLight(0xfff6e0, 1.6); sun.position.set(-6, 12, -4); scene.add(sun);

const SLOPE = 0.16, BEAST_AT = 2000;
const gy = z => -z * SLOPE;            // snow height along the hill
const L = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
const lamb = c => new THREE.MeshLambertMaterial({ color: c, flatShading: true });

// merge primitive parts into one vertex-colored geometry
function paint(g, c) {
  g = g.index ? g.toNonIndexed() : g;
  const n = g.attributes.position.count, col = new Float32Array(n * 3), C = new THREE.Color(c);
  for (let i = 0; i < n; i++) { col[i * 3] = C.r; col[i * 3 + 1] = C.g; col[i * 3 + 2] = C.b; }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.deleteAttribute('uv'); return g;
}
const _m = new THREE.Matrix4(), _e = new THREE.Euler(), _q = new THREE.Quaternion(), _v = new THREE.Vector3(), _s = new THREE.Vector3();
function part(geo, color, p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1]) {
  _e.set(r[0], r[1], r[2]); _q.setFromEuler(_e);
  _m.compose(_v.set(p[0], p[1], p[2]), _q, _s.set(s[0], s[1], s[2]));
  const g = paint(geo, color); g.applyMatrix4(_m); return g;
}
function merge(list) {
  let n = 0; for (const g of list) n += g.attributes.position.count;
  const P = new Float32Array(n * 3), N = new Float32Array(n * 3), C = new Float32Array(n * 3); let o = 0;
  for (const g of list) { P.set(g.attributes.position.array, o * 3); N.set(g.attributes.normal.array, o * 3); C.set(g.attributes.color.array, o * 3); o += g.attributes.position.count; g.dispose(); }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(P, 3)); out.setAttribute('normal', new THREE.BufferAttribute(N, 3)); out.setAttribute('color', new THREE.BufferAttribute(C, 3));
  return out;
}
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const sph = (r, d = 1) => new THREE.IcosahedronGeometry(r, d);
const cyl = (rt, rb, h, s = 6) => new THREE.CylinderGeometry(rt, rb, h, s);
const cone = (r, h, s = 7) => new THREE.ConeGeometry(r, h, s);

// ---------- scenery geometry ----------
const snowC = 0xf4f9ff;
const treeG = merge([
  part(cyl(0.16, 0.22, 0.9, 5), 0x6b4423, [0, 0.45, 0]),
  part(cone(1.35, 2.0, 7), 0x2f7d4f, [0, 1.7, 0]),
  part(cone(1.05, 1.7, 7), 0x3a9460, [0, 2.7, 0]),
  part(cone(0.7, 1.3, 7), 0xf8fcff, [0, 3.55, 0]),
]);
const rockG = merge([part(new THREE.DodecahedronGeometry(0.8, 0), 0x7d8794, [0, 0.45, 0], [0.3, 0.5, 0.1], [1.2, 0.8, 1]), part(new THREE.DodecahedronGeometry(0.55, 0), snowC, [0.05, 0.85, 0], [0, 0.8, 0], [1.2, 0.4, 1])]);
const stumpG = merge([part(cyl(0.38, 0.45, 0.7, 7), 0x7a5230, [0, 0.35, 0]), part(cyl(0.4, 0.4, 0.1, 7), 0xc9a06a, [0, 0.72, 0]), part(cyl(0.42, 0.42, 0.12, 7), snowC, [0, 0.8, 0])]);
const mogulG = merge([part(sph(1, 1), 0xe3eefb, [0, -0.25, 0], [0, 0, 0], [1.5, 0.75, 1.9]), part(sph(1, 0), 0xd2e3f5, [0.6, -0.2, 1.2], [0, 0, 0], [0.9, 0.45, 1.1])]);
const rampG = merge([part(box(3.2, 0.25, 4.2), 0xd9ecff, [0, 0.55, 0], [-0.28, 0, 0]), part(box(3.3, 0.5, 0.3), 0xe5533d, [0, 1.0, 1.95]), part(box(0.2, 1.1, 3.6), 0xbcd6f0, [-1.55, 0.3, 0]), part(box(0.2, 1.1, 3.6), 0xbcd6f0, [1.55, 0.3, 0])]);
const poleG = c => merge([part(cyl(0.05, 0.05, 2.2, 5), c, [0, 1.1, 0]), part(box(0.7, 0.45, 0.04), c, [0.36, 1.85, 0])]);
const shadowG = new THREE.CircleGeometry(1, 10); shadowG.rotateX(-Math.PI / 2);

// ---------- chunks (pooled) ----------
const CHUNK = 30, NCH = 9, SPAN = 64;
const CAP = { tree: 16, rock: 6, stump: 5, mogul: 7, shadow: 28 };
function inst(geo, mat, n) { const m = new THREE.InstancedMesh(geo, mat, n); m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(m); return m; }
const IM = {
  tree: inst(treeG, L, CAP.tree * NCH), rock: inst(rockG, L, CAP.rock * NCH), stump: inst(stumpG, L, CAP.stump * NCH),
  mogul: inst(mogulG, L, CAP.mogul * NCH), shadow: inst(shadowG, new THREE.MeshBasicMaterial({ color: 0x6d8fb5, transparent: true, opacity: 0.28, depthWrite: false }), CAP.shadow * NCH),
  ramp: inst(rampG, L, NCH), red: inst(poleG(0xe53935), L, NCH * 2), blue: inst(poleG(0x1e63c8), L, NCH * 2),
};
const chunks = [];
for (let i = 0; i < NCH; i++) chunks.push({ idx: -1e9, cx: 0, obs: [], ramp: null, gate: null });
function hash(a, b) { let h = Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
function setM(mesh, i, x, y, z, ry = 0, s = 1, sy = s, rx = 0) {
  _e.set(rx, ry, 0); _q.setFromEuler(_e); _m.compose(_v.set(x, y, z), _q, _s.set(s, sy, s)); mesh.setMatrixAt(i, _m);
}
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
function hide(mesh, i) { mesh.setMatrixAt(i, ZERO); }
let mode = 'free', ride = 'sled';

function buildChunk(c, idx, px) {
  c.idx = idx; c.cx = px; c.obs.length = 0; c.ramp = null; c.gate = null;
  const slot = ((idx % NCH) + NCH) % NCH, z0 = idx * CHUNK;
  const safe = idx < 1; // keep the start clear
  const put = (kind, k, r, sr) => {
    const x = px + (hash(idx, k * 7 + 1) - 0.5) * SPAN * 2, z = z0 + hash(idx, k * 7 + 2) * CHUNK;
    if (safe && Math.abs(x) < 6) return false;
    if (c.ramp && Math.abs(x - c.ramp.x) < 3 && z > c.ramp.z - 5 && z < c.ramp.z + 3) return false;
    const s = 0.8 + hash(idx, k * 7 + 3) * 0.5;
    c.obs.push({ kind, x, z, r: r * s, s }); return true;
  };
  // ramp first so obstacles avoid it
  if (idx > 2 && hash(idx, 99) < 0.34) c.ramp = { x: px + (hash(idx, 98) - 0.5) * 30, z: z0 + 8 + hash(idx, 97) * 14 };
  let n = 0;
  const counts = { tree: 9 + Math.floor(hash(idx, 50) * 6), rock: 2 + Math.floor(hash(idx, 51) * 3), stump: 1 + Math.floor(hash(idx, 52) * 3), mogul: 3 + Math.floor(hash(idx, 53) * 4) };
  const radii = { tree: 0.55, rock: 0.85, stump: 0.5, mogul: 0 };
  for (const kind in counts) {
    let placed = 0;
    for (let k = 0; k < CAP[kind]; k++) {
      const i = slot * CAP[kind] + k;
      if (k < counts[kind] && !safe || (k < counts[kind] && kind === 'mogul')) { if (put(kind, n + 100 * k + kind.length, radii[kind])) { placed++; const o = c.obs[c.obs.length - 1];
        setM(IM[kind], i, o.x, gy(o.z) - (kind === 'mogul' ? 0 : 0.05), o.z, hash(idx, k + 300) * 6.28, o.s);
        if (kind !== 'mogul') { const si = slot * CAP.shadow + (c.shadowN = (c.shadowN || 0) + 1) - 1; if (c.shadowN <= CAP.shadow) setM(IM.shadow, si, o.x + 0.5, gy(o.z) + 0.04 - 0.5 * SLOPE, o.z - 0.5, 0, o.s * (kind === 'tree' ? 1.3 : 0.9), 1, 0); }
        continue; } }
      hide(IM[kind], i);
    }
    n += 17;
  }
  for (let s = c.shadowN || 0; s < CAP.shadow; s++) hide(IM.shadow, slot * CAP.shadow + s);
  c.shadowN = 0;
  if (c.ramp) setM(IM.ramp, slot, c.ramp.x, gy(c.ramp.z), c.ramp.z); else hide(IM.ramp, slot);
  // slalom gate: alternate sides
  const gi = slot * 2;
  if (mode === 'slalom' && idx >= 2) {
    const gx = (idx % 2 ? 1 : -1) * (3 + hash(idx, 77) * 5) + px * 0, gz = z0 + 15;
    c.gate = { x: gx, z: gz, half: 2.6, passed: false };
    setM(IM.red, gi, gx - 2.6, gy(gz), gz); setM(IM.red, gi + 1, gx + 2.6, gy(gz), gz);
    hide(IM.blue, gi); hide(IM.blue, gi + 1);
  } else { for (let j = 0; j < 2; j++) { hide(IM.red, gi + j); hide(IM.blue, gi + j); } }
  for (const k in IM) IM[k].instanceMatrix.needsUpdate = true;
}

// ---------- snow ----------
const snow = new THREE.Mesh(new THREE.PlaneGeometry(420, 420), lamb(0xeef5fd));
snow.rotation.x = -Math.PI / 2 - Math.atan(SLOPE); scene.add(snow);
// far peaks
const peaks = new THREE.Group();
for (let i = 0; i < 9; i++) { const h = 30 + hash(i, 5) * 40; const m = new THREE.Mesh(cone(28 + hash(i, 6) * 20, h, 5), lamb(i % 2 ? 0xdceaf8 : 0xe8f2fc)); m.position.set((i - 4) * 55, h / 2 - 30, 0); peaks.add(m); }
scene.add(peaks);

// ---------- trails ----------
const TRAIL = 360;
const trail = inst(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xb9d2ea, transparent: true, opacity: 0.85, depthWrite: false }), TRAIL);
let trailHead = 0, lastTrail = new THREE.Vector3(1e9, 0, 0);
for (let i = 0; i < TRAIL; i++) hide(trail, i);
function addTrail(x, z, h, w) {
  const dx = x - lastTrail.x, dz = z - lastTrail.z; if (dx * dx + dz * dz < 0.3) return;
  const yaw = Math.atan2(dx, dz), len = Math.sqrt(dx * dx + dz * dz) + 0.1;
  for (const off of (ride === 'sled' ? [-0.28, 0.28] : [-0.16, 0.16])) {
    const ox = Math.cos(h) * off, oz = -Math.sin(h) * off;
    _e.set(-Math.atan(SLOPE), yaw, 0, 'YXZ'); _q.setFromEuler(_e);
    _m.compose(_v.set(x + ox, gy(z) + 0.03, z + oz), _q, _s.set(w, 1, len));
    trail.setMatrixAt(trailHead, _m); trailHead = (trailHead + 1) % TRAIL;
  }
  lastTrail.set(x, 0, z); trail.instanceMatrix.needsUpdate = true;
}

// ---------- snow puffs ----------
const PUFF = 40;
const puff = inst(sph(0.25, 0), new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true, transparent: true, opacity: 0.9 }), PUFF);
const puffs = []; for (let i = 0; i < PUFF; i++) { puffs.push({ life: 0 }); hide(puff, i); }
function burst(x, y, z, n, power = 1) {
  for (let k = 0, done = 0; k < PUFF && done < n; k++) { const p = puffs[k]; if (p.life > 0) continue; done++;
    p.life = 0.6 + Math.random() * 0.5; p.x = x; p.y = y; p.z = z; p.vx = (Math.random() - 0.5) * 5 * power; p.vy = 2 + Math.random() * 4 * power; p.vz = (Math.random() - 0.5) * 5 * power - 2; p.s = 0.6 + Math.random(); }
}
function stepPuffs(dt) {
  let any = false;
  for (let i = 0; i < PUFF; i++) { const p = puffs[i]; if (p.life <= 0) continue; any = true; p.life -= dt;
    if (p.life <= 0) { hide(puff, i); continue; }
    p.vy -= 9 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
    setM(puff, i, p.x, p.y, p.z, 0, p.s * (0.5 + p.life)); }
  if (any) puff.instanceMatrix.needsUpdate = true;
}

// ---------- Fred ----------
function blob(r = 0.8) { const m = new THREE.Mesh(shadowG, new THREE.MeshBasicMaterial({ color: 0x6d8fb5, transparent: true, opacity: 0.3, depthWrite: false })); m.scale.setScalar(r); return m; }
const fred = new THREE.Group();           // positioned on snow, yaw = heading
const fredTilt = new THREE.Group(); fredTilt.rotation.x = -Math.atan(SLOPE); fred.add(fredTilt);
const body = new THREE.Group(); fredTilt.add(body);   // tricks / crashes rotate this
const sledG = new THREE.Group(), skiG = new THREE.Group(); body.add(sledG, skiG);
const wood = 0xc0392b;
sledG.add(new THREE.Mesh(merge([
  part(box(0.8, 0.07, 1.7), wood, [0, 0.2, 0]),
  part(cyl(0.4, 0.4, 0.8, 10, ), wood, [0, 0.2, 0.85], [0, 0, Math.PI / 2]),
  part(box(0.06, 0.14, 1.9), 0xf2c14e, [-0.36, 0.1, 0]), part(box(0.06, 0.14, 1.9), 0xf2c14e, [0.36, 0.1, 0]),
  part(box(0.7, 0.04, 1.5), 0xf7d98a, [0, 0.25, 0]),
]), L));
// curl the sled nose: scale cylinder flat
sledG.children[0].geometry; 
for (const sx of [-0.2, 0.2]) skiG.add(new THREE.Mesh(merge([part(box(0.12, 0.04, 1.9), 0x2d6cdf, [sx, 0.04, 0.1]), part(box(0.12, 0.04, 0.3), 0x2d6cdf, [sx, 0.12, 1.1], [-0.6, 0, 0])]), L));
const rider = new THREE.Group(); body.add(rider);
const SKIN = 0xf1c27d, JACK = 0xf28c28, PANTS = 0x2b4c7e;
const torso = new THREE.Mesh(merge([part(box(0.56, 0.6, 0.4), JACK, [0, 0, 0]), part(box(0.58, 0.12, 0.42), 0xfff3d6, [0, -0.26, 0])]), L);
const head = new THREE.Mesh(merge([part(sph(0.27, 1), SKIN, [0, 0, 0]), part(sph(0.29, 1), 0xd7263d, [0, 0.08, -0.02], [0, 0, 0], [1, 0.8, 1]), part(sph(0.09, 0), 0xffffff, [0, 0.3, 0]),
  part(sph(0.045, 0), 0x222222, [-0.1, 0.03, 0.25]), part(sph(0.045, 0), 0x222222, [0.1, 0.03, 0.25]), part(sph(0.06, 0), 0xe07a5f, [0, -0.04, 0.27]),
  part(box(0.5, 0.1, 0.08), 0x3a2a1a, [0, 0.06, 0.25])]), L);
const armL = new THREE.Mesh(merge([part(box(0.14, 0.5, 0.14), JACK, [0, -0.22, 0]), part(sph(0.1, 0), 0x222a3a, [0, -0.48, 0])]), L);
const armR = armL.clone();
const legL = new THREE.Mesh(merge([part(box(0.17, 0.5, 0.17), PANTS, [0, -0.25, 0]), part(box(0.19, 0.12, 0.3), 0x3b2a20, [0, -0.5, 0.06])]), L);
const legR = legL.clone();
rider.add(torso, head, armL, armR, legL, legR);
const fredShadow = blob(0.9); scene.add(fred, fredShadow);

function poseRider(t, state) {
  if (ride === 'sled') {
    sledG.visible = true; skiG.visible = false;
    rider.position.set(0, 0.62, -0.15); rider.rotation.set(-0.15, 0, 0);
    torso.position.set(0, 0, 0);
    head.position.set(0, 0.55, 0.02);
    legL.position.set(-0.18, 0.02, 0.1); legR.position.set(0.18, 0.02, 0.1); legL.rotation.x = legR.rotation.x = -1.45;
    armL.position.set(-0.36, 0.2, 0.05); armR.position.set(0.36, 0.2, 0.05); armL.rotation.x = armR.rotation.x = -0.9;
    if (P.tuck && state === 'ride') { rider.rotation.x = 0.55; head.position.z = 0.2; }
  } else {
    sledG.visible = false; skiG.visible = true;
    rider.position.set(0, 0.58, 0); rider.rotation.set(0.12, 0, 0);
    head.position.set(0, 0.55, 0.02);
    legL.position.set(-0.16, 0, 0); legR.position.set(0.16, 0, 0); legL.rotation.x = legR.rotation.x = 0.1;
    armL.position.set(-0.36, 0.22, 0); armR.position.set(0.36, 0.22, 0); armL.rotation.x = armR.rotation.x = -0.5;
    armL.rotation.z = 0.3; armR.rotation.z = -0.3;
    if (P.tuck && state === 'ride') { rider.rotation.x = 0.7; armL.rotation.x = armR.rotation.x = 0.6; }
  }
}

// ---------- other people, dogs ----------
function person(kind, col) {
  const g = new THREE.Group(), t = new THREE.Group(); t.rotation.x = -Math.atan(SLOPE); g.add(t);
  const parts = [part(box(0.5, 0.6, 0.36), col, [0, 0.95, 0]), part(sph(0.24, 1), SKIN, [0, 1.45, 0]), part(sph(0.26, 1), 0x333a4a, [0, 1.52, -0.02], [0, 0, 0], [1, 0.75, 1])];
  if (kind === 'board') { parts.push(part(box(0.34, 0.05, 1.5), 0x8e44ad, [0, 0.05, 0], [0, 1.2, 0]), part(box(0.16, 0.45, 0.16), 0x222a3a, [-0.12, 0.3, 0.1]), part(box(0.16, 0.45, 0.16), 0x222a3a, [0.12, 0.3, -0.1])); }
  else { for (const s of [-0.14, 0.14]) parts.push(part(box(0.1, 0.04, 1.7), 0x27ae60, [s, 0.04, 0.1]), part(box(0.15, 0.5, 0.15), PANTS, [s, 0.35, 0])); parts.push(part(cyl(0.02, 0.02, 1.2, 4), 0x888888, [-0.4, 0.6, 0.2], [0.3, 0, 0]), part(cyl(0.02, 0.02, 1.2, 4), 0x888888, [0.4, 0.6, 0.2], [0.3, 0, 0])); }
  t.add(new THREE.Mesh(merge(parts), L)); const sh = blob(0.7); g.add(sh); sh.position.y = 0.03; scene.add(g); g.visible = false; return g;
}
const dogG = () => { const g = new THREE.Group(); const t = new THREE.Group(); t.rotation.x = -Math.atan(SLOPE); g.add(t);
  t.add(new THREE.Mesh(merge([part(box(0.36, 0.34, 0.8), 0x9b6a3c, [0, 0.42, 0]), part(box(0.3, 0.3, 0.3), 0xa8743f, [0, 0.62, 0.5]), part(box(0.1, 0.12, 0.16), 0x3b2a20, [0, 0.56, 0.7]),
    part(box(0.08, 0.18, 0.06), 0x6b4423, [-0.1, 0.82, 0.45]), part(box(0.08, 0.18, 0.06), 0x6b4423, [0.1, 0.82, 0.45]),
    part(box(0.08, 0.3, 0.08), 0x8a5a30, [-0.12, 0.15, 0.25]), part(box(0.08, 0.3, 0.08), 0x8a5a30, [0.12, 0.15, 0.25]), part(box(0.08, 0.3, 0.08), 0x8a5a30, [-0.12, 0.15, -0.25]), part(box(0.08, 0.3, 0.08), 0x8a5a30, [0.12, 0.15, -0.25]),
    part(box(0.06, 0.06, 0.3), 0x8a5a30, [0, 0.6, -0.5], [-0.6, 0, 0])]), L));
  const sh = blob(0.5); sh.position.y = 0.03; g.add(sh); scene.add(g); g.visible = false; return g; };
const npcs = [];
for (let i = 0; i < 7; i++) { const kind = i < 2 ? 'dog' : i < 5 ? 'skier' : 'board'; npcs.push({ kind, g: kind === 'dog' ? dogG() : person(kind, [0x16a085, 0xe84393, 0xf1c40f][i % 3]), x: 0, z: 0, vx: 0, vz: 0, ph: 0, on: false }); }

// ---------- the beast (original design: shaggy ice-blue snow brute with curled horns) ----------
const beast = new THREE.Group(); const beastTilt = new THREE.Group(); beastTilt.rotation.x = -Math.atan(SLOPE); beast.add(beastTilt);
const FUR = 0x7fb3d5, FUR2 = 0x5d93ba, BELLY = 0xd6ecfa, HORN = 0xf3e3b8;
const bBody = new THREE.Group(); beastTilt.add(bBody);
bBody.add(new THREE.Mesh(merge([
  part(sph(1, 1), FUR, [0, 1.7, 0], [0, 0, 0], [1.15, 1.35, 0.95]),
  part(sph(0.8, 1), BELLY, [0, 1.5, 0.45], [0, 0, 0], [1, 1.1, 0.7]),
  part(cone(0.35, 0.8, 5), FUR2, [-0.8, 2.7, -0.2], [0, 0, 0.6]), part(cone(0.35, 0.8, 5), FUR2, [0.8, 2.7, -0.2], [0, 0, -0.6]), part(cone(0.35, 0.9, 5), FUR2, [0, 3.0, -0.4]),
]), L));
const bHead = new THREE.Group(); bHead.position.set(0, 3.15, 0.15); bBody.add(bHead);
bHead.add(new THREE.Mesh(merge([
  part(sph(0.78, 1), FUR, [0, 0.2, 0], [0, 0, 0], [1.05, 0.95, 0.95]),
  part(box(0.7, 0.16, 0.2), FUR2, [0, 0.42, 0.62]),
  part(sph(0.13, 0), 0xfff1a8, [-0.28, 0.3, 0.68]), part(sph(0.13, 0), 0xfff1a8, [0.28, 0.3, 0.68]),
  part(sph(0.06, 0), 0x111111, [-0.28, 0.3, 0.79]), part(sph(0.06, 0), 0x111111, [0.28, 0.3, 0.79]),
  part(cone(0.16, 1.0, 6), HORN, [-0.62, 0.95, -0.05], [0, 0, 0.9]), part(cone(0.16, 1.0, 6), HORN, [0.62, 0.95, -0.05], [0, 0, -0.9]),
  part(cone(0.12, 0.5, 6), HORN, [-1.1, 1.2, -0.05], [0, 0, 2.2]), part(cone(0.12, 0.5, 6), HORN, [1.1, 1.2, -0.05], [0, 0, -2.2]),
  part(sph(0.45, 1), 0x9cc6e3, [0, -0.05, 0.5], [0, 0, 0], [1.1, 0.6, 0.8]),
]), L));
const jaw = new THREE.Group(); jaw.position.set(0, -0.2, 0.3); bHead.add(jaw);
const teeth = []; for (let i = -2; i <= 2; i++) teeth.push(part(cone(0.07, 0.22, 4), 0xffffff, [i * 0.15, 0.08, 0.5], [Math.PI, 0, 0]));
jaw.add(new THREE.Mesh(merge([part(box(0.8, 0.22, 0.6), 0x8fc0de, [0, -0.08, 0.2]), part(box(0.6, 0.05, 0.45), 0xd0455f, [0, 0.04, 0.22]), ...teeth]), L));
const upperTeeth = []; for (let i = -2; i <= 2; i++) upperTeeth.push(part(cone(0.07, 0.22, 4), 0xffffff, [i * 0.15, -0.22, 0.78]));
bHead.add(new THREE.Mesh(merge(upperTeeth), L));
function limb(len, r, col) { const g = new THREE.Group(); g.add(new THREE.Mesh(merge([part(cyl(r * 0.8, r, len, 6), col, [0, -len / 2, 0]), part(sph(r * 1.25, 0), FUR2, [0, -len, 0.08], [0, 0, 0], [1, 0.8, 1.3])]), L)); return g; }
const bArmL = limb(1.5, 0.3, FUR), bArmR = limb(1.5, 0.3, FUR); bArmL.position.set(-1.15, 2.6, 0.1); bArmR.position.set(1.15, 2.6, 0.1); bBody.add(bArmL, bArmR);
const bLegL = limb(0.9, 0.36, FUR2), bLegR = limb(0.9, 0.36, FUR2); bLegL.position.set(-0.55, 0.95, 0); bLegR.position.set(0.55, 0.95, 0); bBody.add(bLegL, bLegR);
const beastShadow = blob(2.0); beast.add(beastShadow); beastShadow.position.y = 0.04;
scene.add(beast); beast.visible = false;

// ---------- audio ----------
let AC = null, muted = false, windGain = null;
function audio() { if (AC) { if (AC.state === 'suspended') AC.resume(); return; } try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return; }
  const len = AC.sampleRate * 2, buf = AC.createBuffer(1, len, AC.sampleRate), d = buf.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  const src = AC.createBufferSource(); src.buffer = buf; src.loop = true; const f = AC.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 700;
  windGain = AC.createGain(); windGain.gain.value = 0; src.connect(f).connect(windGain).connect(AC.destination); src.start(); }
function tone(f0, f1, dur, type = 'sine', vol = 0.2, delay = 0) { if (!AC || muted) return; const t = AC.currentTime + delay, o = AC.createOscillator(), g = AC.createGain();
  o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur); o.connect(g).connect(AC.destination); o.start(t); o.stop(t + dur + 0.02); }
function noise(dur, freq, vol = 0.3, delay = 0) { if (!AC || muted) return; const t = AC.currentTime + delay, n = Math.floor(AC.sampleRate * dur), b = AC.createBuffer(1, n, AC.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n); const s = AC.createBufferSource(); s.buffer = b; const f = AC.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = freq; const g = AC.createGain(); g.gain.value = vol; s.connect(f).connect(g).connect(AC.destination); s.start(t); }
const sfx = {
  whoosh: () => noise(0.5, 1800, 0.25),
  crash: () => { noise(0.45, 900, 0.5); tone(160, 50, 0.3, 'square', 0.15); },
  jump: () => tone(300, 700, 0.18, 'triangle', 0.15),
  land: () => noise(0.2, 1200, 0.25),
  gate: () => { tone(880, 880, 0.08, 'sine', 0.15); tone(1320, 1320, 0.12, 'sine', 0.15, 0.08); },
  miss: () => tone(300, 180, 0.25, 'sawtooth', 0.1),
  roar: () => { tone(110, 55, 1.2, 'sawtooth', 0.25); tone(165, 70, 1.2, 'square', 0.12); noise(1.0, 600, 0.3); },
  chomp: () => { noise(0.12, 700, 0.5); tone(200, 60, 0.15, 'square', 0.2); },
  gulp: () => tone(400, 90, 0.3, 'sine', 0.25),
  dance: () => { [523, 659, 784, 1046].forEach((f, i) => tone(f, f, 0.15, 'triangle', 0.15, i * 0.15)); },
};

// ---------- state ----------
const P = { x: 0, z: 0, h: 0, v: 0, y: 0, vy: 0, air: false, spin: 0, airSpin: 0, trickT: 0, state: 'menu', t: 0, crashT: 0, tuck: false, turbo: false, dist: 0, score: 0, bonus: 0, gates: 0, missed: 0, airT: 0 };
const B = { on: false, x: 0, z: 0, state: 'chase', t: 0, seq: 0 };
let paused = false, time = 0, lastChunkKey = '';
let best = 0; try { best = +localStorage.getItem('sledfred_best') || 0; } catch (e) {}
$('best').textContent = best ? 'Best: ' + best + ' m' : '';

function reset(m) {
  mode = m || mode;
  Object.assign(P, { x: 0, z: 0, h: 0, v: 4, y: 0, vy: 0, air: false, spin: 0, airSpin: 0, crashT: 0, tuck: false, turbo: false, dist: 0, score: 0, bonus: 0, gates: 0, missed: 0, state: 'ride' });
  B.on = false; B.state = 'chase'; beast.visible = false; $('warn').classList.add('hidden');
  for (const c of chunks) c.idx = -1e9;
  for (const n of npcs) n.on = false;
  for (let i = 0; i < TRAIL; i++) hide(trail, i); trail.instanceMatrix.needsUpdate = true; lastTrail.set(1e9, 0, 0);
  body.rotation.set(0, 0, 0); body.position.set(0, 0, 0); rider.visible = true;
  $('menu').classList.add('hidden'); $('over').classList.add('hidden'); $('pausemenu').classList.add('hidden'); $('hud').classList.remove('hidden');
  $('gatebox').style.display = mode === 'slalom' ? '' : 'none';
  paused = false; $('pause').textContent = '⏸';
  if (DEBUG) spawnBeast();
}
function spawnBeast() { if (B.on) return; B.on = true; B.state = 'chase'; B.t = 0; B.x = P.x + (camera.aspect < 0.8 ? 1.5 : 3.2); B.z = P.z - 8; B.side = camera.aspect < 0.8 ? 1.5 : 3.2; beast.visible = true; sfx.roar(); toast('ROAAAR! HERE COMES THE BEAST!', 2.2); $('warn').classList.remove('hidden'); }

let toastT = 0;
function toast(s, t = 1.4) { const el = $('toast'); el.textContent = s; el.style.opacity = 1; toastT = t; }

// ---------- input ----------
const keys = {};
let steerTouch = 0, touchId = null, touchX0 = 0, touchY0 = 0, touchMoved = false, touchT0 = 0, tilt = 0, tiltOn = false, tiltZero = null;
addEventListener('keydown', e => {
  const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', ' '].includes(k)) e.preventDefault();
  if (e.repeat) return; keys[k] = true; audio();
  if (k === 'p' || k === 'Escape') togglePause();
  if (k === 'f' && P.state === 'ride') { P.turbo = !P.turbo; toast(P.turbo ? 'TURBO!' : 'Turbo off', 0.9); }
  if ((k === ' ' || k === 'ArrowUp') && P.state === 'ride') wantJump = true;
  if (k === 'Enter' && P.state === 'menu') reset('free');
});
addEventListener('keyup', e => { const k = e.key.length === 1 ? e.key.toLowerCase() : e.key; keys[k] = false; });
let wantJump = false;
canvas.addEventListener('pointerdown', e => { audio(); if (touchId !== null) return; touchId = e.pointerId; touchX0 = e.clientX; touchY0 = e.clientY; touchMoved = false; touchT0 = performance.now(); steerTouch = 0; });
canvas.addEventListener('pointermove', e => { if (e.pointerId !== touchId) return; const dx = e.clientX - touchX0; if (Math.abs(dx) > 8 || Math.abs(e.clientY - touchY0) > 8) touchMoved = true; steerTouch = Math.max(-1, Math.min(1, dx / 70)); if (e.clientY - touchY0 > 60) P.tuck = true; });
function endTouch(e) { if (e.pointerId !== touchId) return; touchId = null; steerTouch = 0; P.tuck = false; if (!touchMoved && performance.now() - touchT0 < 300) wantJump = true; }
canvas.addEventListener('pointerup', endTouch); canvas.addEventListener('pointercancel', endTouch);
addEventListener('deviceorientation', e => { if (!tiltOn || e.gamma == null) return; if (tiltZero == null) tiltZero = e.gamma; tilt = Math.max(-1, Math.min(1, (e.gamma - tiltZero) / 22)); });
$('tiltBtn').onclick = async () => { audio();
  if (!tiltOn && typeof DeviceOrientationEvent !== 'undefined' && DeviceOrientationEvent.requestPermission) { try { await DeviceOrientationEvent.requestPermission(); } catch (e) {} }
  tiltOn = !tiltOn; tiltZero = null; $('tiltBtn').textContent = 'Tilt steering: ' + (tiltOn ? 'on' : 'off'); };

function togglePause(force) {
  if (P.state === 'menu' || P.state === 'over') return;
  paused = force !== undefined ? force : !paused;
  $('pausemenu').classList.toggle('hidden', !paused); $('pause').textContent = paused ? '▶' : '⏸';
}
$('pause').onclick = () => togglePause();
$('resume').onclick = () => togglePause(false);
$('quit').onclick = $('quit2').onclick = () => { paused = false; P.state = 'menu'; $('pausemenu').classList.add('hidden'); $('over').classList.add('hidden'); $('hud').classList.add('hidden'); $('menu').classList.remove('hidden'); $('warn').classList.add('hidden'); beast.visible = false; showBest(); };
$('mute').onclick = () => { muted = !muted; $('mute').textContent = muted ? '🔇' : '🔊'; };
$('goFree').onclick = () => { audio(); reset('free'); };
$('goSlalom').onclick = () => { audio(); reset('slalom'); };
$('again').onclick = () => { audio(); reset(); };
$('rideSled').onclick = () => { ride = 'sled'; $('rideSled').classList.add('sel'); $('rideSki').classList.remove('sel'); };
$('rideSki').onclick = () => { ride = 'ski'; $('rideSki').classList.add('sel'); $('rideSled').classList.remove('sel'); };
function showBest() { $('best').textContent = best ? 'Best: ' + best + ' m' : ''; }
document.addEventListener('visibilitychange', () => { if (document.hidden) { togglePause(true); if (AC) AC.suspend(); } });

// ---------- update ----------
function crash(kind) {
  if (P.state !== 'ride') return;
  P.state = 'crash'; P.crashT = 0; P.air = false; P.v *= 0.15; P.y = 0;
  burst(P.x, gy(P.z) + 0.4, P.z + 0.5, 16, 1.3); sfx.crash();
  toast(ride === 'sled' ? 'BELLY FLOP!' : 'WIPEOUT!', 1);
}
function launch(power) { P.air = true; P.vy = power; P.airSpin = 0; P.airT = 0; sfx.jump(); burst(P.x, gy(P.z) + 0.2, P.z - 0.5, 6, 0.7); }

function updateChunks() {
  const base = Math.floor(P.z / CHUNK) - 2;
  for (let i = 0; i < NCH; i++) { const idx = base + i; const c = chunks.find(c => c.idx === idx); if (c) { if (Math.abs(P.x - c.cx) > 22) buildChunk(c, idx, P.x); continue; }
    let old = chunks[0]; for (const k of chunks) if (k.idx < old.idx) old = k; if (old.idx >= base && old.idx < base + NCH) { old = chunks.find(k => k.idx >= base + NCH) || old; }
    buildChunk(old, idx, P.x); }
}

function spawnNpc(n) {
  n.on = true; n.z = P.z + 50 + Math.random() * 60; n.x = P.x + (Math.random() - 0.5) * 50; n.ph = Math.random() * 6;
  if (n.kind === 'dog') { n.vx = (Math.random() < 0.5 ? -1 : 1) * (2 + Math.random() * 2); n.vz = 0.5; }
  else { n.vz = 5 + Math.random() * 5; n.vx = (Math.random() - 0.5) * 3; }
  n.g.visible = true;
}

function step(dt) {
  time += dt;
  if (toastT > 0) { toastT -= dt; if (toastT <= 0) $('toast').style.opacity = 0; }
  stepPuffs(dt);
  if (P.state === 'menu' || P.state === 'over') { idle(dt); return; }

  let steer = (keys.ArrowRight || keys.d ? 1 : 0) - (keys.ArrowLeft || keys.a ? 1 : 0);
  if (!steer && touchId !== null) steer = steerTouch;
  if (!steer && tiltOn) steer = tilt;
  const tuck = P.tuck = !!(keys.ArrowDown || keys.s) || P.tuck && touchId !== null;

  if (P.state === 'ride') {
    const turn = ride === 'sled' ? 1.7 : 2.3;
    if (P.air) {
      P.airT += dt;
      if (steer) { P.airSpin += steer * 5.5 * dt; }
      P.vy -= 16 * dt; P.y += P.vy * dt;
      if (P.y <= 0) { P.y = 0; P.air = false; const s = Math.abs(((P.airSpin % (Math.PI * 2)) + Math.PI * 3) % (Math.PI * 2) - Math.PI);
        const turns = Math.floor((Math.abs(P.airSpin) + 0.6) / (Math.PI * 2));
        if (s > 1.0) crash(); else { sfx.land(); burst(P.x, gy(P.z) + 0.2, P.z, 8, 0.8); if (turns > 0) { P.bonus += turns * 150; toast(turns > 1 ? turns * 360 + '° SPIN! +' + turns * 150 : '360° SPIN! +150', 1.2); } }
        P.airSpin = 0; }
    } else {
      P.h += steer * turn * dt * (ride === 'sled' ? 1 : 1);
      const lim = 1.35; P.h = Math.max(-lim, Math.min(lim, P.h));
      if (!steer) P.h *= Math.pow(ride === 'sled' ? 0.25 : 0.08, dt); // sled keeps drifting a bit, skis self-center
    }
    const downhill = Math.cos(P.h);
    let target = 7 + 15 * Math.max(0, downhill) + Math.min(10, P.dist / 250);
    if (tuck) target *= 1.3;
    if (P.turbo) target = 48;
    if (downhill < 0.15 && !P.turbo) target = 3;
    P.v += (target - P.v) * Math.min(1, dt * (tuck || P.turbo ? 1.2 : 0.8));
    const sp = P.air ? P.v : P.v;
    P.x += Math.sin(P.h) * sp * dt; P.z += Math.cos(P.h) * sp * dt;
    P.dist = Math.max(P.dist, P.z);
    if (!P.air) addTrail(P.x, P.z, P.h, ride === 'sled' ? 0.12 : 0.08);
    if (windGain && AC) windGain.gain.value = muted ? 0 : Math.min(0.12, P.v / 400);

    // collisions
    if (!P.air || P.y < 1.2) {
      for (const c of chunks) {
        if (c.idx < -1e8) continue;
        for (const o of c.obs) { if (!o.r) continue; const dx = o.x - P.x, dz = o.z - P.z; if (dx * dx + dz * dz < (o.r + 0.45) * (o.r + 0.45)) { crash(); break; } }
        if (c.ramp) { const r = c.ramp; if (Math.abs(P.x - r.x) < 1.7 && P.z > r.z - 1.6 && P.z < r.z + 2.2 && !P.air) { launch(5.5 + P.v * 0.12 + (wantJump ? 2.5 : 0)); wantJump = false; } }
      }
      for (const n of npcs) if (n.on) { const dx = n.x - P.x, dz = n.z - P.z; if (dx * dx + dz * dz < 1.1) { crash(); break; } }
    }
    if (wantJump) { wantJump = false; if (!P.air && P.y === 0) { /* small hop only counts near ramps */ } }
    // slalom gates
    if (mode === 'slalom') for (const c of chunks) { const g = c.gate; if (!g || g.passed) continue; if (P.z >= g.z) { g.passed = true; if (Math.abs(P.x - g.x) < g.half) { P.gates++; P.bonus += 100; sfx.gate(); toast('GATE! +100', 0.7); } else { P.missed++; P.bonus -= 50; sfx.miss(); toast('MISSED GATE −50', 0.8); } } }
    if (!B.on && P.dist >= BEAST_AT) spawnBeast();
  } else if (P.state === 'crash') {
    P.crashT += dt; P.z += P.v * dt; P.v *= Math.pow(0.2, dt);
    if (P.crashT > 1.9) { P.state = 'ride'; P.v = 3; body.rotation.set(0, 0, 0); body.position.set(0, 0, 0); }
  } else if (P.state === 'caught') {
    beastSeq(dt);
  }
  wantJump = false;

  // npcs
  for (const n of npcs) {
    if (!n.on || n.z < P.z - 25 || Math.abs(n.x - P.x) > 80) spawnNpc(n);
    n.ph += dt;
    if (n.kind === 'dog') { n.x += n.vx * dt; n.z += n.vz * dt; if (Math.random() < dt * 0.3) n.vx *= -1; n.g.rotation.y = Math.atan2(n.vx, n.vz); n.g.children[0].position.y = Math.abs(Math.sin(n.ph * 10)) * 0.08; }
    else { const sway = Math.sin(n.ph * (n.kind === 'board' ? 1.2 : 0.7)) * (n.kind === 'board' ? 4 : 2); n.x += (n.vx + sway * 0.3) * dt; n.z += n.vz * dt; n.g.rotation.y = Math.atan2(n.vx + sway * 0.3, n.vz); n.g.children[0].rotation.z = -sway * 0.05; }
    n.g.position.set(n.x, gy(n.z), n.z);
  }

  updateChunks();
  if (B.on && P.state !== 'caught') stepBeast(dt);
  placeFred(dt);
  hud();
}

function stepBeast(dt) {
  B.t += dt;
  const pd = Math.hypot(P.x - B.x, P.z - B.z);
  // stalk from the side so the beast never hides Fred, then lunge in for the catch
  const off = camera.aspect < 0.8 ? 1.5 : 3.2;
  B.side = pd < 6 ? B.side * Math.pow(0.25, dt) : off;
  const dx = P.x + B.side - B.x, dz = P.z - 0.6 - B.z, d = Math.max(0.001, Math.hypot(dx, dz));
  const ps = P.state === 'crash' ? 4 : P.v;
  let bs = Math.max(15, ps + 2.2) + Math.min(4, B.t * 0.05);
  if (P.turbo) bs = ps - 3;            // turbo outruns the beast
  if (pd > 16) bs = Math.max(bs, ps + 8); // never lose it entirely
  const sp = Math.min(bs, d / dt * 0.5 + 0.01);
  B.x += dx / d * sp * dt; B.z += dz / d * sp * dt;
  beast.position.set(B.x, gy(B.z), B.z); beast.rotation.y = Math.atan2(dx, dz);
  const w = B.t * 9;
  bLegL.rotation.x = Math.sin(w) * 0.8; bLegR.rotation.x = -Math.sin(w) * 0.8;
  bArmL.rotation.x = -Math.sin(w) * 0.9 - 0.3; bArmR.rotation.x = Math.sin(w) * 0.9 - 0.3;
  bArmL.rotation.z = 0.25; bArmR.rotation.z = -0.25;
  bBody.position.y = Math.abs(Math.sin(w)) * 0.25; bBody.rotation.z = Math.sin(w) * 0.06; bBody.rotation.x = 0.15;
  jaw.rotation.x = 0.25 + Math.sin(w * 0.5) * 0.15;
  if (Math.random() < dt * 6) burst(B.x, gy(B.z) + 0.2, B.z - 0.5, 1, 0.5);
  if (pd < 1.9 && P.state !== 'caught') { P.state = 'caught'; B.state = 'grab'; B.seq = 0; $('warn').classList.add('hidden'); sfx.roar(); }
}

// eat sequence: grab, lift to mouth, chomp, gulp, happy dance
function beastSeq(dt) {
  B.seq += dt; const t = B.seq;
  const face = Math.atan2(camera.position.x - B.x, camera.position.z - B.z) + 0.75; // three-quarter view so we see the meal
  beast.rotation.y += (face - beast.rotation.y) * Math.min(1, dt * 4);
  bBody.rotation.x = 0; bLegL.rotation.x = bLegR.rotation.x = 0;
  const fy = gy(P.z);
  if (B.state === 'grab') {
    const k = Math.min(1, t / 0.7);
    bArmL.rotation.x = -1.4 * k; bArmR.rotation.x = -1.4 * k; bBody.rotation.x = 0.35 * k; jaw.rotation.x = 0.6;
    rider.rotation.x = 0; body.rotation.z = Math.sin(t * 30) * 0.1;
    if (t > 0.7) { B.state = 'lift'; B.seq = 0; }
  } else if (B.state === 'lift') {
    const k = Math.min(1, t / 0.9);
    fred.position.set(B.x + Math.sin(beast.rotation.y) * (1.6 - k * 0.6), fy + 0.3 + k * 2.9, B.z + Math.cos(beast.rotation.y) * (1.6 - k * 0.6));
    body.rotation.x = -1.2 * k; body.rotation.z = Math.sin(t * 20) * 0.15 * (1 - k);
    bArmL.rotation.x = -1.4 - 0.6 * k; bArmR.rotation.x = -1.4 - 0.6 * k; jaw.rotation.x = 0.9; bHead.rotation.x = 0.2;
    if (t > 0.9) { B.state = 'chomp'; B.seq = 0; }
  } else if (B.state === 'chomp') {
    const cyc = Math.floor(t / 0.28), ph = (t % 0.28) / 0.28;
    jaw.rotation.x = 0.1 + Math.abs(Math.sin(ph * Math.PI)) * 0.8;
    if (cyc !== B.chomps) { B.chomps = cyc; sfx.chomp(); burst(fred.position.x, fred.position.y, fred.position.z, 2, 0.4); }
    fred.scale.setScalar(Math.max(0.01, 1 - t / 1.2));
    fred.position.y = fy + 3.2 - t * 0.2;
    bHead.rotation.x = Math.sin(t * 22) * 0.08;
    if (t > 1.25) { B.state = 'gulp'; B.seq = 0; rider.visible = false; sfx.gulp(); }
  } else if (B.state === 'gulp') {
    jaw.rotation.x = 0.05; bBody.scale.set(1 + Math.sin(t * 12) * 0.04, 1, 1 + Math.sin(t * 12) * 0.04);
    bHead.rotation.x = -0.3 * Math.sin(Math.min(1, t) * Math.PI);
    if (t > 0.8) { B.state = 'dance'; B.seq = 0; sfx.dance(); bBody.scale.set(1, 1, 1); }
  } else if (B.state === 'dance') {
    const w = t * 7;
    bBody.position.y = Math.abs(Math.sin(w)) * 0.7; bBody.rotation.z = Math.sin(w * 0.5) * 0.15; beast.rotation.y = face + Math.sin(w * 0.5) * 0.5;
    bArmL.rotation.z = 2.4 + Math.sin(w) * 0.4; bArmR.rotation.z = -2.4 - Math.cos(w) * 0.4; bArmL.rotation.x = bArmR.rotation.x = 0;
    bLegL.rotation.x = Math.sin(w) * 0.5; bLegR.rotation.x = -Math.sin(w) * 0.5;
    jaw.rotation.x = 0.4 + Math.sin(w) * 0.2;
    if (Math.floor(t / 0.6) !== B.beat) { B.beat = Math.floor(t / 0.6); sfx.dance(); }
    if (t > 3.2) gameOver();
  }
}
function gameOver() {
  P.state = 'over'; const d = Math.floor(P.dist); if (d > best) { best = d; try { localStorage.setItem('sledfred_best', best); } catch (e) {} }
  $('overTitle').textContent = 'Fred got eaten!';
  $('overText').textContent = 'Distance ' + d + ' m · Score ' + P.score + (mode === 'slalom' ? ' · Gates ' + P.gates : '') + ' · Best ' + best + ' m';
  $('over').classList.remove('hidden'); $('hud').classList.add('hidden');
  fred.scale.setScalar(1);
}

function placeFred(dt) {
  if (P.state === 'caught' && B.state !== 'grab') { fredShadow.visible = false; return; }
  fredShadow.visible = true;
  const fy = gy(P.z);
  fred.position.set(P.x, fy + P.y, P.z); fred.rotation.y = P.h;
  fredShadow.position.set(P.x + 0.4, fy + 0.04 - 0.4 * SLOPE, P.z - 0.4); fredShadow.scale.setScalar(0.9 / (1 + P.y * 0.15));
  poseRider(time, P.state);
  if (P.state === 'ride') {
    body.rotation.z += ((-steerVis()) * 0.25 - body.rotation.z) * Math.min(1, dt * 8);
    body.rotation.y = P.air ? P.airSpin : 0; body.rotation.x = P.air ? -0.1 : 0;
    if (ride === 'sled' && !P.air) body.position.y = Math.sin(P.z * 1.7) * 0.02;
  } else if (P.state === 'crash') {
    const t = P.crashT;
    if (t < 1.1) { const k = t / 1.1; body.rotation.x = k * Math.PI * (ride === 'sled' ? 0.5 : 2); body.rotation.z = Math.sin(k * 12) * 0.6 * (1 - k); body.position.y = Math.sin(k * Math.PI) * 0.8;
      if (ride === 'sled') { rider.position.z = -0.15 + k * 1.3; rider.rotation.x = k * 1.4; } }
    else { const k = (t - 1.1) / 0.8; body.rotation.x *= 0.9; body.rotation.z *= 0.9; body.position.y = 0; if (ride === 'sled') { rider.position.z = 1.15 - k * 1.3; rider.rotation.x = 1.4 * (1 - k) - 0.15 * k; } }
  }
}
function steerVis() { return (keys.ArrowRight || keys.d ? 1 : 0) - (keys.ArrowLeft || keys.a ? 1 : 0) || (touchId !== null ? steerTouch : 0) || (tiltOn ? tilt : 0); }

function idle(dt) {
  // menu backdrop: keep world alive around Fred
  updateChunks(); placeFred(dt);
  for (const n of npcs) n.g.visible = false;
}

let hudT = 0;
function hud() {
  P.score = Math.max(0, Math.floor(P.dist) + P.bonus);
  if (time - hudT < 0.1) return; hudT = time;
  $('dist').textContent = Math.floor(P.dist); $('score').textContent = P.score; $('spd').textContent = Math.round(P.v * 3.6); $('gates').textContent = P.gates;
}

// ---------- camera ----------
function cam(dt) {
  const back = P.state === 'caught' ? 12 : B.on ? 11 : 9.5, up = P.state === 'caught' ? 6.0 : B.on ? 5.4 : 4.3;
  const tx = P.x - Math.sin(P.h) * back * 0.0, tz = P.z - back;
  const ty = gy(P.z) + up + P.y * 0.5;
  const k = Math.min(1, dt * 5);
  camera.position.x += ((P.state === 'caught' ? B.x - 1.5 : P.x) - camera.position.x) * Math.min(1, dt * 3.5);
  camera.position.y += (ty - camera.position.y) * k; camera.position.z += (tz - camera.position.z) * Math.min(1, dt * 8);
  const lz = P.z + 9;
  camera.lookAt(P.x * 0.8 + camera.position.x * 0.2, gy(lz) + 0.8, lz);
  snow.position.set(P.x, gy(P.z) - 0.02, P.z + 60);
  peaks.position.set(P.x * 0.9, gy(P.z + 230) - 10, P.z + 230);
}

// ---------- resize & adaptive quality ----------
function resize() { const w = innerWidth, h = innerHeight; renderer.setSize(w, h, false); camera.aspect = w / h; camera.fov = w < h ? 74 : 62; camera.updateProjectionMatrix(); }
addEventListener('resize', resize); resize();
let frames = 0, fpsT = 0, fps = 60, lowT = 0, highT = 0;
function adapt(dt) {
  frames++; fpsT += dt;
  if (fpsT >= 1) { fps = frames / fpsT; frames = 0; fpsT = 0;
    if (DEBUG) $('fps').textContent = fps.toFixed(0) + ' FPS · dpr ' + dpr.toFixed(2) + ' · ' + renderer.info.render.calls + ' calls';
    if (fps < 50) { lowT++; highT = 0; } else { highT++; if (fps > 57) lowT = 0; }
    if (lowT >= 2 && dpr > 0.6) { dpr = Math.max(0.6, dpr - 0.25); renderer.setPixelRatio(dpr); resize(); lowT = 0; }
    if (highT >= 8 && dpr < dprCap) { dpr = Math.min(dprCap, dpr + 0.25); renderer.setPixelRatio(dpr); resize(); highT = 0; }
  }
}

// ---------- loop ----------
let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  let dt = Math.min(0.1, (now - last) / 1000); last = now;
  if (document.hidden) return;
  if (!paused) step(dt);
  cam(paused ? 0 : dt);
  renderer.render(scene, camera);
  adapt(dt);
}
camera.position.set(0, 4.3, -9.5);
for (const c of chunks) c.idx = -1e9;
updateChunks();
if (DEBUG) $('fps').classList.remove('hidden');
requestAnimationFrame(frame);
requestAnimationFrame(() => { window.__firstFrame = performance.now(); });

window.SledFred = {
  get state() { return P.state; }, get dist() { return P.dist; }, get beast() { return B.on ? B.state : 'none'; }, get fps() { return fps; }, get dpr() { return dpr; },
  get ride() { return ride; }, get paused() { return paused; }, get crashT() { return P.crashT; }, get pos() { return { x: P.x, z: P.z, h: P.h, v: P.v, y: P.y, air: P.air }; },
  start: m => reset(m), spawnBeast, crash: () => crash(), teleport: z => { P.z = z; P.dist = z; },
  obstacles: () => chunks.flatMap(c => c.obs.filter(o => o.r)), ramps: () => chunks.filter(c => c.ramp).map(c => c.ramp), gates: () => chunks.filter(c => c.gate).map(c => c.gate), setX: x => { P.x = x; },
  info: () => ({ calls: renderer.info.render.calls, tris: renderer.info.render.triangles, firstFrame: window.__firstFrame }),
};
