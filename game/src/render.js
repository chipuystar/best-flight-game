// Neon Ridge Run — the Three.js renderer. Sunset valley, low-poly terrain,
// a neon-ring course, a stylised jet in chase view, and the juice: engine
// glow, wingtip trails, ring bursts, crash debris.
import * as THREE from 'three';
import { COURSE, WORLD, PALETTE } from './config.js';
import { riverX, terrainHeight } from './world.js';

// The ring course, for orienting each ring to face the incoming flight.
const COURSE_POINTS = COURSE;

function gradientTexture() {
  const c = document.createElement('canvas');
  c.width = 4;
  c.height = 512;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, PALETTE.skyTop);
  grad.addColorStop(0.45, PALETTE.skyMid);
  grad.addColorStop(0.72, '#c94b7a');
  grad.addColorStop(0.88, PALETTE.skyHorizon);
  grad.addColorStop(1, '#ffb36b');
  g.fillStyle = grad;
  g.fillRect(0, 0, 4, 512);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function glowTexture(inner, outer) {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(64, 64, 2, 64, 64, 64);
  grad.addColorStop(0, inner);
  grad.addColorStop(0.4, outer);
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createRenderer(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;

  const scene = new THREE.Scene();
  scene.background = gradientTexture();
  scene.fog = new THREE.Fog(0x54284e, 700, 3900);

  const camera = new THREE.PerspectiveCamera(70, 1, 0.5, 8000);
  camera.position.set(0, 60, 1560);

  const sunDir = new THREE.Vector3(-0.45, 0.28, -0.85).normalize();
  const sun = new THREE.DirectionalLight(0xffb36b, 2.4);
  sun.position.copy(sunDir).multiplyScalar(1000);
  scene.add(sun);
  // Cool fill from the south so the jet's rear (facing the chase camera)
  // and the valley's south slopes are never pitch black.
  const fill = new THREE.DirectionalLight(0x7fb8ff, 1.4);
  fill.position.set(200, 400, 1200);
  scene.add(fill);
  scene.add(new THREE.HemisphereLight(0x7a5cff, 0x1c1420, 0.85));
  scene.add(new THREE.AmbientLight(0x40305a, 0.6));

  const sunSprite = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowTexture('rgba(255, 225, 160, 1)', 'rgba(255, 122, 60, 0.55)'),
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    }),
  );
  sunSprite.position.copy(sunDir).multiplyScalar(3400);
  sunSprite.position.y = 260;
  sunSprite.scale.setScalar(900);
  scene.add(sunSprite);

  // ---- Terrain: low-poly heightfield with painted vertex colours. ----
  const SEG = 150;
  const SIZE = WORLD.size;
  const terrainGeo = new THREE.PlaneGeometry(SIZE, SIZE, SEG, SEG);
  terrainGeo.rotateX(-Math.PI / 2);
  const pos = terrainGeo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const colValley = new THREE.Color(PALETTE.valley);
  const colDry = new THREE.Color(PALETTE.valleyDry);
  const colRock = new THREE.Color(PALETTE.rock);
  const colSnow = new THREE.Color(PALETTE.snow);
  const colSand = new THREE.Color('#b99a5e');
  const tmp = new THREE.Color();
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const h = terrainHeight(x, z);
    pos.setY(i, h);
    const riverD = Math.abs(x - riverX(z));
    if (riverD < 60) tmp.copy(colSand);
    else if (h > 260) tmp.copy(colSnow);
    else if (h > 170) tmp.copy(colRock).lerp(colSnow, (h - 170) / 160);
    else if (h > 110) tmp.copy(colDry).lerp(colRock, (h - 110) / 120);
    else tmp.copy(colValley).lerp(colDry, Math.max(0, (h - 60) / 90));
    // Sunset warmth on west-facing slopes, cool shade on the rest.
    const shade = 0.92 + 0.08 * Math.sin(x * 0.01 + z * 0.013);
    colors[i * 3] = tmp.r * shade;
    colors[i * 3 + 1] = tmp.g * shade;
    colors[i * 3 + 2] = tmp.b * shade;
  }
  terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  terrainGeo.computeVertexNormals();
  const terrain = new THREE.Mesh(
    terrainGeo,
    new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.95, metalness: 0 }),
  );
  scene.add(terrain);

  // ---- River ribbon. ----
  const riverPts = [];
  for (let z = -2100; z <= 2100; z += 60) riverPts.push(z);
  const riverGeo = new THREE.BufferGeometry();
  const rPos = [];
  const rIdx = [];
  riverPts.forEach((z, i) => {
    const cx = riverX(z);
    rPos.push(cx - 48, WORLD.waterLevel, z, cx + 48, WORLD.waterLevel, z);
    if (i > 0) {
      const a = (i - 1) * 2;
      rIdx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  });
  riverGeo.setAttribute('position', new THREE.Float32BufferAttribute(rPos, 3));
  riverGeo.setIndex(rIdx);
  riverGeo.computeVertexNormals();
  const river = new THREE.Mesh(
    riverGeo,
    new THREE.MeshStandardMaterial({
      color: 0x2fa8d8, emissive: 0x903a10, emissiveIntensity: 0.35,
      roughness: 0.2, metalness: 0.4, transparent: true, opacity: 0.92,
    }),
  );
  scene.add(river);

  // ---- Runway: asphalt strip, centre line, neon edge lights. ----
  const runway = new THREE.Group();
  const strip = new THREE.Mesh(
    new THREE.PlaneGeometry(36, 430),
    new THREE.MeshStandardMaterial({ color: 0x23262e, roughness: 0.9 }),
  );
  strip.rotation.x = -Math.PI / 2;
  strip.position.set(0, WORLD.runwayY + 0.4, 1500);
  runway.add(strip);
  const lineMat = new THREE.MeshBasicMaterial({ color: 0xf5f2e8 });
  for (let z = 1310; z <= 1690; z += 40) {
    const dash = new THREE.Mesh(new THREE.PlaneGeometry(2, 20), lineMat);
    dash.rotation.x = -Math.PI / 2;
    dash.position.set(0, WORLD.runwayY + 0.6, z);
    runway.add(dash);
  }
  const edgeMat = new THREE.MeshBasicMaterial({ color: 0x22e6ff });
  for (let z = 1290; z <= 1710; z += 30) {
    for (const x of [-19, 19]) {
      const light = new THREE.Mesh(new THREE.SphereGeometry(0.9, 8, 8), edgeMat);
      light.position.set(x, WORLD.runwayY + 1.2, z);
      runway.add(light);
    }
  }
  scene.add(runway);

  // ---- Town by the runway: warm-lit blocks. ----
  const townMat = new THREE.MeshStandardMaterial({
    color: 0x232838, emissive: 0xffb84d, emissiveIntensity: 0.14, roughness: 0.8,
  });
  const town = new THREE.Group();
  let seedTown = 7;
  const rndTown = () => {
    seedTown = (seedTown * 16807) % 2147483647;
    return seedTown / 2147483647;
  };
  for (let i = 0; i < 52; i += 1) {
    const side = i % 2 === 0 ? -1 : 1;
    const w = 10 + rndTown() * 14;
    const d = 10 + rndTown() * 14;
    const h = 8 + rndTown() * rndTown() * 26;
    const box = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), townMat);
    box.position.set(side * (90 + rndTown() * 260), WORLD.runwayY + h / 2, 1300 + rndTown() * 380);
    town.add(box);
  }
  scene.add(town);

  // ---- Clouds: soft sunset puffs, drifting slowly. Sprites, not hard
  // spheres — a hard-edged ellipse reads as a grey UFO in a still frame.
  const cloudTex = glowTexture('rgba(255,255,255,0.9)', 'rgba(255,179,138,0.4)');
  const clouds = [];
  for (let i = 0; i < 22; i += 1) {
    const cloud = new THREE.Sprite(new THREE.SpriteMaterial({
      map: cloudTex, color: 0xffb38a, transparent: true, opacity: 0.3, depthWrite: false,
    }));
    const s = 260 + ((i * 37) % 260);
    cloud.scale.set(s, s * 0.3, 1);
    cloud.position.set(-1800 + ((i * 331) % 3600), 380 + ((i * 53) % 160), -1900 + ((i * 271) % 3600));
    cloud.userData.speed = 1.5 + (i % 5);
    clouds.push(cloud);
    scene.add(cloud);
  }

  // ---- Rings. Each ring faces the course: its normal points back along
  // the segment that leads into it, so a pilot chasing the course sees a
  // full circle ahead — never an edge-on sliver.
  const ringGroups = [];
  const ringGeo = new THREE.TorusGeometry(18, 1.5, 12, 48);
  const ringHaloGeo = new THREE.TorusGeometry(20.5, 0.55, 8, 48);
  const ringGlowTex = glowTexture('rgba(255, 255, 255, 0.9)', 'rgba(34, 230, 255, 0.4)');
  const coursePts = [{ x: 0, y: 60, z: 1500 }, ...COURSE_POINTS];
  for (let i = 0; i < 12; i += 1) {
    const group = new THREE.Group();
    const prev = coursePts[i];
    const cur = coursePts[i + 1];
    group.rotation.y = Math.atan2(cur.x - prev.x, cur.z - prev.z);
    const mat = new THREE.MeshBasicMaterial({ color: 0x22e6ff });
    const torus = new THREE.Mesh(ringGeo, mat);
    const halo = new THREE.Mesh(
      ringHaloGeo,
      new THREE.MeshBasicMaterial({ color: 0x22e6ff, transparent: true, opacity: 0.3 }),
    );
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: ringGlowTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.5,
    }));
    glow.scale.setScalar(70);
    group.add(torus, halo, glow);
    group.userData = { mat, haloMat: halo.material, glowMat: glow.material };
    ringGroups.push(group);
    scene.add(group);
  }

  // ---- The jet. ----
  const plane = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0xff6a3d, metalness: 0.45, roughness: 0.35, emissive: 0x481505, emissiveIntensity: 0.5 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1c2233, metalness: 0.6, roughness: 0.4 });
  const canopyMat = new THREE.MeshStandardMaterial({
    color: 0x0b2a3a, metalness: 0.9, roughness: 0.15,
    emissive: 0x22e6ff, emissiveIntensity: 0.55,
  });
  const fuselage = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 0.65, 7, 14), bodyMat);
  fuselage.rotation.x = Math.PI / 2;
  plane.add(fuselage);
  // Neon spine stripe so the jet reads at a glance, even in shadow.
  const spine = new THREE.Mesh(
    new THREE.BoxGeometry(0.28, 0.28, 6.4),
    new THREE.MeshBasicMaterial({ color: 0x22e6ff }),
  );
  spine.position.set(0, 1.02, 0.2);
  plane.add(spine);
  const nose = new THREE.Mesh(new THREE.ConeGeometry(1.05, 2.8, 14), bodyMat);
  nose.rotation.x = -Math.PI / 2;
  nose.position.z = -4.9;
  plane.add(nose);
  const tailCone = new THREE.Mesh(new THREE.ConeGeometry(0.65, 1.8, 12), darkMat);
  tailCone.rotation.x = Math.PI / 2;
  tailCone.position.z = 4.2;
  plane.add(tailCone);
  const wing = new THREE.Mesh(new THREE.BoxGeometry(24, 0.45, 4.4), darkMat);
  wing.position.set(0, -0.1, 0.7);
  plane.add(wing);
  // Cyan stripe along the wing's top so the jet reads from behind and above.
  const wingStripe = new THREE.Mesh(
    new THREE.BoxGeometry(16, 0.12, 0.45),
    new THREE.MeshBasicMaterial({ color: 0x22e6ff }),
  );
  wingStripe.position.set(0, 0.18, -0.6);
  plane.add(wingStripe);
  const tailplane = new THREE.Mesh(new THREE.BoxGeometry(9, 0.35, 2.6), darkMat);
  tailplane.position.set(0, 0.25, 3.4);
  plane.add(tailplane);
  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.35, 3.6, 3.2), bodyMat);
  fin.position.set(0, 1.6, 3.3);
  plane.add(fin);
  const canopy = new THREE.Mesh(new THREE.SphereGeometry(1.05, 18, 12), canopyMat);
  canopy.scale.set(0.9, 0.72, 2.1);
  canopy.position.set(0, 0.85, -1.3);
  plane.add(canopy);
  // Engine nacelles + glowing exhausts.
  const exhaustMat = new THREE.MeshBasicMaterial({ color: 0xffb347 });
  const exhausts = [];
  for (const x of [-3.4, 3.4]) {
    const nacelle = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 2.8, 10), darkMat);
    nacelle.rotation.x = Math.PI / 2;
    nacelle.position.set(x, -0.55, 1.2);
    plane.add(nacelle);
    const exhaust = new THREE.Mesh(new THREE.CircleGeometry(0.5, 12), exhaustMat);
    exhaust.position.set(x, -0.55, 2.65);
    exhaust.rotation.y = Math.PI;
    plane.add(exhaust);
    exhausts.push(exhaust);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowTexture('rgba(255, 200, 120, 1)', 'rgba(255, 90, 30, 0.5)'),
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    glow.position.set(x, -0.55, 3.1);
    glow.scale.setScalar(4);
    glow.userData.base = 4;
    plane.add(glow);
    exhausts.push(glow);
  }
  // Nav lights: soft glowing dots — red port, green starboard, white
  // strobe on the tail. (Solid spheres read as flat squares in a still.)
  const navTex = glowTexture('rgba(255,255,255,1)', 'rgba(255,255,255,0.4)');
  function navLight(color, x, y, z, scale) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({
      map: navTex, color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    s.position.set(x, y, z);
    s.scale.setScalar(scale);
    plane.add(s);
    return s;
  }
  navLight(0xff2a3c, -12, 0, 0.7, 2.2);
  navLight(0x2aff7a, 12, 0, 0.7, 2.2);
  const strobe = navLight(0xffffff, 0, 0.4, 5.1, 3);
  scene.add(plane);

  // ---- Wingtip trails. Points are squares by default — give them a soft
  // round map, or every trail bead reads as a white tile in a still frame.
  const trailTex = glowTexture('rgba(255, 217, 194, 0.9)', 'rgba(255, 217, 194, 0.25)');
  function makeTrail(color) {
    const N = 46;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(N * 3), 3));
    const points = new THREE.Points(geo, new THREE.PointsMaterial({
      color, size: 1.7, map: trailTex, transparent: true, opacity: 0.55,
      blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true,
    }));
    points.frustumCulled = false;
    scene.add(points);
    return { points, geo, N, history: [], tmp: new THREE.Vector3() };
  }
  const trails = [makeTrail(0xffd9c2), makeTrail(0xffd9c2)];

  // ---- Particles: ring bursts + crash debris. ----
  const P_COUNT = 260;
  const pGeo = new THREE.BufferGeometry();
  pGeo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(P_COUNT * 3), 3));
  const pMat = new THREE.PointsMaterial({
    color: 0xffc53d, size: 2.4, map: trailTex, transparent: true, opacity: 0.95,
    blending: THREE.AdditiveBlending, depthWrite: false,
  });
  const particles = new THREE.Points(pGeo, pMat);
  particles.frustumCulled = false;
  scene.add(particles);
  const pData = Array.from({ length: P_COUNT }, () => ({
    x: 0, y: -9999, z: 0, vx: 0, vy: 0, vz: 0, life: 0,
  }));
  let pCursor = 0;
  function burst(x, y, z, color, speed, count) {
    pMat.color.setHex(color);
    for (let i = 0; i < count; i += 1) {
      const p = pData[pCursor];
      pCursor = (pCursor + 1) % P_COUNT;
      p.x = x; p.y = y; p.z = z;
      const a = Math.random() * Math.PI * 2;
      const b = (Math.random() - 0.5) * Math.PI;
      const s = speed * (0.4 + Math.random() * 0.8);
      p.vx = Math.cos(a) * Math.cos(b) * s;
      p.vy = Math.sin(b) * s + 6;
      p.vz = Math.sin(a) * Math.cos(b) * s;
      p.life = 0.9 + Math.random() * 0.7;
    }
  }

  function resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  window.addEventListener('resize', resize);
  resize();

  const camTarget = new THREE.Vector3();
  const camPos = new THREE.Vector3();
  const fwd = new THREE.Vector3();
  const tmpV = new THREE.Vector3();
  const tmpV2 = new THREE.Vector3();
  let lastFov = 70;

  function draw(worldState, screen, dt, time, snap = false) {
    const p = worldState.plane;
    // Plane transform: heading about Y, pitch about the local X, roll about Z.
    plane.position.set(p.x, p.y, p.z);
    plane.rotation.order = 'YXZ';
    plane.rotation.y = p.heading;
    plane.rotation.x = p.pitch;
    plane.rotation.z = -p.roll;
    plane.visible = true;

    // Engine glow breathes with throttle; strobe blinks.
    const glowScale = 3 + p.throttle * 4 + p.boost * 3;
    for (const e of exhausts) {
      if (e.isSprite) e.scale.setScalar(glowScale * (0.9 + Math.random() * 0.2));
    }
    strobe.visible = (time % 1.2) < 0.12;

    // Rings: next is gold and pulses, passed go green and dim, the rest cyan.
    const next = worldState.rings.find((r) => !r.passed);
    worldState.rings.forEach((ring, i) => {
      const g = ringGroups[i];
      g.position.set(ring.x, ring.y, ring.z);
      const u = g.userData;
      if (ring.passed) {
        u.mat.color.setHex(0x2fbf71);
        u.haloMat.color.setHex(0x2fbf71);
        u.glowMat.opacity = 0.18;
        g.scale.setScalar(0.92);
      } else if (next === ring) {
        u.mat.color.setHex(0xffc53d);
        u.haloMat.color.setHex(0xffc53d);
        u.glowMat.opacity = 0.55 + Math.sin(time * 5) * 0.2;
        g.scale.setScalar(1 + Math.sin(time * 5) * 0.04);
      } else {
        u.mat.color.setHex(0x22e6ff);
        u.haloMat.color.setHex(0x22e6ff);
        u.glowMat.opacity = 0.4;
        g.scale.setScalar(1);
      }
      // Ring orientation is set once at build time from the course direction.
    });

    // Clouds drift.
    for (const c of clouds) {
      c.position.x += c.userData.speed * dt;
      if (c.position.x > 2100) c.position.x = -2100;
    }

    // Wingtip trails: record the tips, fade the tail.
    plane.updateMatrixWorld();
    const tips = [new THREE.Vector3(-12, 0, 0.7), new THREE.Vector3(12, 0, 0.7)];
    tips.forEach((tip, ti) => {
      const tr = trails[ti];
      tmpV.copy(tip).applyMatrix4(plane.matrixWorld);
      tr.history.unshift(tmpV.clone());
      if (tr.history.length > tr.N) tr.history.pop();
      const arr = tr.geo.attributes.position.array;
      for (let i = 0; i < tr.N; i += 1) {
        const h = tr.history[Math.min(i, tr.history.length - 1)] || tmpV2.set(p.x, p.y, p.z);
        arr[i * 3] = h.x;
        arr[i * 3 + 1] = h.y;
        arr[i * 3 + 2] = h.z;
      }
      tr.geo.attributes.position.needsUpdate = true;
    });

    // Particles.
    const parr = pGeo.attributes.position.array;
    for (let i = 0; i < P_COUNT; i += 1) {
      const pt = pData[i];
      if (pt.life > 0) {
        pt.life -= dt;
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.z += pt.vz * dt;
        pt.vy -= 12 * dt;
      }
      parr[i * 3] = pt.x;
      parr[i * 3 + 1] = pt.y;
      parr[i * 3 + 2] = pt.z;
    }
    pGeo.attributes.position.needsUpdate = true;

    // Crash: hide the plane, burst debris at the impact point.
    if (worldState.status === 'over' && worldState.crash) {
      plane.visible = false;
    }

    // Chase camera: behind and above, offset to the side for a three-quarter
    // rear view — straight behind, the 24 m wing fills the frame and the
    // fuselage hides behind it. On the title screen pull back so the whole
    // jet sits on the runway.
    const chaseDist = screen === 'title' ? 30 : 24;
    const chaseHeight = screen === 'title' ? 9 : 6.5;
    fwd.set(Math.sin(p.heading), 0, -Math.cos(p.heading));
    const right = new THREE.Vector3(Math.cos(p.heading), 0, Math.sin(p.heading));
    camPos.set(p.x - fwd.x * chaseDist, p.y + chaseHeight - Math.sin(p.pitch) * 3, p.z - fwd.z * chaseDist);
    camPos.addScaledVector(right, screen === 'title' ? 7 : 5.5);
    const ground = terrainHeight(camPos.x, camPos.z) + 3;
    if (camPos.y < ground) camPos.y = ground;
    camera.position.lerp(camPos, 1 - Math.pow(0.001, dt));
    if (snap) camera.position.copy(camPos);
    camTarget.set(p.x + fwd.x * 42, p.y + Math.sin(p.pitch) * 18 + 1.5, p.z + fwd.z * 42);
    camera.up.set(Math.sin(p.roll) * 0.35, 1, 0);
    camera.lookAt(camTarget);
    const targetFov = 68 + (p.speed / 185) * 14 + p.boost * 5;
    if (Math.abs(targetFov - lastFov) > 0.1) {
      lastFov = targetFov;
      camera.fov = targetFov;
      camera.updateProjectionMatrix();
    }

    renderer.render(scene, camera);
  }

  function project(x, y, z) {
    tmpV.set(x, y, z).project(camera);
    return {
      x: (tmpV.x * 0.5 + 0.5) * window.innerWidth,
      y: (-tmpV.y * 0.5 + 0.5) * window.innerHeight,
      behind: tmpV.z > 1,
    };
  }

  return { draw, burst, project, resize };
}
