import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import {
  bgVert, bgFrag, fluidVert, fluidFrag, zonaVert, zonaFrag, ooplasmVert, ooplasmFrag,
} from './shaders.js';

export const WORLD = Object.freeze({
  egg: { x: -1.35, y: 0.05 },
  targetR: 1.8,
  needleZ: 0.86,
  markerZ: 0.78,
  reticleZ: 0.96,
  needleBounds: { minX: -0.25, maxX: 5.45, minY: -2.5, maxY: 2.5 },
  needleRest: { x: 4.85, y: 0.85 },
  dock: { x: 3.3, y: 0.8 },
  spermBounds: { minX: 1.35, maxX: 4.85, minY: -2.2, maxY: 2.2 },
  aspTol: 0.56,
});

const FOV = 35;
const DEG = Math.PI / 180;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const damp = (rate, dt) => 1 - Math.exp(-rate * dt);
const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);
const easeInOutCubic = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const easeInOutSine = (t) => -(Math.cos(Math.PI * t) - 1) / 2;
const smooth = (t) => { const c = clamp(t, 0, 1); return c * c * (3 - 2 * c); };
function lerpAngle(a, b, t) {
  let d = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
}
function angleDiff(a, b) {
  let d = ((a - b + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

function makeGlowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.22, 'rgba(255,255,255,0.72)');
  g.addColorStop(0.5, 'rgba(255,255,255,0.22)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createLab(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setClearColor(0x031018, 1);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 140);
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloomPass = new UnrealBloomPass(new THREE.Vector2(800, 600), 0.58, 0.55, 0.64);
  composer.addPass(bloomPass);
  composer.addPass(new OutputPass());

  const glowTex = makeGlowTexture();

  // ---------------------------------------------------------------- lighting
  scene.add(new THREE.HemisphereLight(0xa7ecff, 0x180a10, 1.05));
  const keyLight = new THREE.DirectionalLight(0xffe3c8, 2.3);
  keyLight.position.set(-5, 6, 9);
  scene.add(keyLight);
  const tealLight = new THREE.PointLight(0x5ce9df, 90, 34, 1.7);
  tealLight.position.set(5.5, -3.0, 6.0);
  scene.add(tealLight);
  const warmLight = new THREE.PointLight(0xff7a56, 65, 26, 1.7);
  warmLight.position.set(-4.0, -2.2, 5.0);
  scene.add(warmLight);

  // --------------------------------------------------------------- background
  const bgMat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uRes: { value: new THREE.Vector2(1, 1) } },
    vertexShader: bgVert,
    fragmentShader: bgFrag,
    depthWrite: false,
    depthTest: false,
  });
  const bgMesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), bgMat);
  bgMesh.position.z = -6;
  bgMesh.renderOrder = -10;
  bgMesh.frustumCulled = false;
  scene.add(bgMesh);

  // --------------------------------------------------------------------- dish
  const dishGroup = new THREE.Group();
  scene.add(dishGroup);

  const fluidMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uGlow: { value: 1 },
      uEgg: { value: new THREE.Vector2(WORLD.egg.x, WORLD.egg.y) },
    },
    vertexShader: fluidVert,
    fragmentShader: fluidFrag,
    transparent: true,
    depthWrite: false,
  });
  const fluid = new THREE.Mesh(new THREE.CircleGeometry(5.25, 96), fluidMat);
  fluid.position.z = -0.42;
  fluid.renderOrder = -2;
  dishGroup.add(fluid);

  const glassWallMat = new THREE.MeshPhysicalMaterial({
    color: 0x9fe9ef, transparent: true, opacity: 0.13, roughness: 0.06, metalness: 0.0,
    clearcoat: 1.0, clearcoatRoughness: 0.05, side: THREE.DoubleSide, depthWrite: false,
  });
  const wall = new THREE.Mesh(new THREE.CylinderGeometry(5.36, 5.36, 0.62, 128, 1, true), glassWallMat);
  wall.rotation.x = Math.PI / 2;
  wall.position.z = -0.58;
  dishGroup.add(wall);

  const rimMat = new THREE.MeshPhysicalMaterial({
    color: 0xc7f7fb, emissive: 0x1c6b72, emissiveIntensity: 0.5, transparent: true, opacity: 0.38,
    roughness: 0.05, metalness: 0.1, clearcoat: 1.0, clearcoatRoughness: 0.04, depthWrite: false,
  });
  const rimTop = new THREE.Mesh(new THREE.TorusGeometry(5.36, 0.055, 12, 160), rimMat);
  rimTop.position.z = -0.27;
  dishGroup.add(rimTop);
  const rimBottom = new THREE.Mesh(new THREE.TorusGeometry(5.36, 0.045, 10, 160), rimMat);
  rimBottom.position.z = -0.89;
  dishGroup.add(rimBottom);

  const rimGlowMat = new THREE.MeshBasicMaterial({
    color: 0x6ff2e6, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false,
  });
  const rimGlow = new THREE.Mesh(new THREE.TorusGeometry(5.37, 0.014, 6, 180), rimGlowMat);
  rimGlow.position.z = -0.26;
  dishGroup.add(rimGlow);

  // Graduation marks + broken instrument arcs around the dish.
  const dishDecor = new THREE.Group();
  dishGroup.add(dishDecor);
  const tickPositions = [];
  for (let i = 0; i < 96; i++) {
    const a = (i / 96) * Math.PI * 2;
    const long = i % 8 === 0;
    const r1 = 5.52;
    const r2 = long ? 5.78 : 5.64;
    tickPositions.push(Math.cos(a) * r1, Math.sin(a) * r1, -0.3, Math.cos(a) * r2, Math.sin(a) * r2, -0.3);
  }
  const tickGeo = new THREE.BufferGeometry();
  tickGeo.setAttribute('position', new THREE.Float32BufferAttribute(tickPositions, 3));
  const tickMat = new THREE.LineBasicMaterial({ color: 0x62e8dc, transparent: true, opacity: 0.32, blending: THREE.AdditiveBlending, depthWrite: false });
  dishDecor.add(new THREE.LineSegments(tickGeo, tickMat));

  const arcMat = new THREE.MeshBasicMaterial({ color: 0x5fe4da, transparent: true, opacity: 0.28, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  [[0.8, 0.72], [2.9, 0.42], [4.35, 0.56]].forEach(([rot, len]) => {
    const arc = new THREE.Mesh(new THREE.TorusGeometry(5.98, 0.014, 6, 90, Math.PI * len), arcMat);
    arc.rotation.z = rot;
    arc.position.z = -0.32;
    dishDecor.add(arc);
  });

  // Droplet ripples drifting across the culture medium.
  const ripples = [];
  let seed = 20240711;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  for (let i = 0; i < 6; i++) {
    const mat = new THREE.MeshBasicMaterial({ color: i % 2 ? 0xff9c82 : 0x66eee2, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(new THREE.RingGeometry(0.93, 1.0, 80), mat);
    const a = rnd() * Math.PI * 2;
    const r = 1.4 + rnd() * 2.9;
    mesh.position.set(Math.cos(a) * r, Math.sin(a) * r, -0.4);
    dishGroup.add(mesh);
    ripples.push({ mesh, mat, period: 6.5 + rnd() * 4, offset: rnd() * 10, maxR: 0.6 + rnd() * 0.7 });
  }

  // Fine particles suspended in the dish.
  const dustCount = 150;
  const dustPos = new Float32Array(dustCount * 3);
  const dustCol = new Float32Array(dustCount * 3);
  const cA = new THREE.Color(0x7ff3e8);
  const cB = new THREE.Color(0xffb28a);
  for (let i = 0; i < dustCount; i++) {
    const a = rnd() * Math.PI * 2;
    const r = Math.sqrt(rnd()) * 4.95;
    dustPos[i * 3] = Math.cos(a) * r;
    dustPos[i * 3 + 1] = Math.sin(a) * r;
    dustPos[i * 3 + 2] = -0.34 + rnd() * 1.15;
    const c = cA.clone().lerp(cB, rnd() > 0.78 ? 0.8 : rnd() * 0.18);
    dustCol[i * 3] = c.r; dustCol[i * 3 + 1] = c.g; dustCol[i * 3 + 2] = c.b;
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  dustGeo.setAttribute('color', new THREE.BufferAttribute(dustCol, 3));
  const dustMat = new THREE.PointsMaterial({
    size: 0.07, map: glowTex, vertexColors: true, transparent: true, opacity: 0.6,
    blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true,
  });
  const dust = new THREE.Points(dustGeo, dustMat);
  dust.frustumCulled = false;
  dishGroup.add(dust);

  // ---------------------------------------------------------------------- egg
  const eggGroup = new THREE.Group();
  eggGroup.position.set(WORLD.egg.x, WORLD.egg.y, 0);
  eggGroup.scale.set(1, 1, 0.34);
  scene.add(eggGroup);

  const eggGlowMat = new THREE.SpriteMaterial({ map: glowTex, color: 0xff7f5c, transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false });
  const eggGlow = new THREE.Sprite(eggGlowMat);
  eggGlow.scale.set(5.8, 5.8, 1);
  eggGlow.position.z = -1.0;
  eggGlow.renderOrder = -1;
  eggGroup.add(eggGlow);

  const ooplasmMat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uFlash: { value: 0 }, uSuccess: { value: 0 }, uFail: { value: 0 }, uWobble: { value: 0 } },
    vertexShader: ooplasmVert,
    fragmentShader: ooplasmFrag,
  });
  const ooplasm = new THREE.Mesh(new THREE.SphereGeometry(1.12, 96, 64), ooplasmMat);
  ooplasm.renderOrder = 1;
  eggGroup.add(ooplasm);

  const zonaMat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uOpacity: { value: 1 }, uSuccess: { value: 0 }, uFail: { value: 0 }, uFlash: { value: 0 }, uWobble: { value: 0 } },
    vertexShader: zonaVert,
    fragmentShader: zonaFrag,
    transparent: true,
    depthWrite: false,
  });
  const zona = new THREE.Mesh(new THREE.SphereGeometry(1.72, 96, 64), zonaMat);
  zona.renderOrder = 3;
  eggGroup.add(zona);

  const polarBody = new THREE.Mesh(
    new THREE.SphereGeometry(0.17, 24, 16),
    new THREE.MeshPhysicalMaterial({ color: 0xffd7ce, emissive: 0xff8a70, emissiveIntensity: 0.25, roughness: 0.32, clearcoat: 0.6 }),
  );
  polarBody.position.set(Math.cos(132 * DEG) * 1.39, Math.sin(132 * DEG) * 1.39, 0.15);
  polarBody.scale.z = 0.62;
  polarBody.renderOrder = 2;
  eggGroup.add(polarBody);

  // Cumulus cells / corona radiata rendered as soft luminous points.
  const coronaCount = 190;
  const corPos = new Float32Array(coronaCount * 3);
  const corCol = new Float32Array(coronaCount * 3);
  const ccA = new THREE.Color(0xffb382);
  const ccB = new THREE.Color(0x82f2e6);
  for (let i = 0; i < coronaCount; i++) {
    const a = rnd() * Math.PI * 2;
    const r = 1.9 + Math.pow(rnd(), 0.7) * 0.72;
    corPos[i * 3] = Math.cos(a) * r;
    corPos[i * 3 + 1] = Math.sin(a) * r * (0.94 + rnd() * 0.08);
    corPos[i * 3 + 2] = (rnd() - 0.5) * 0.8;
    const c = ccA.clone().lerp(ccB, rnd() > 0.72 ? 0.75 : rnd() * 0.2);
    corCol[i * 3] = c.r; corCol[i * 3 + 1] = c.g; corCol[i * 3 + 2] = c.b;
  }
  const corGeo = new THREE.BufferGeometry();
  corGeo.setAttribute('position', new THREE.BufferAttribute(corPos, 3));
  corGeo.setAttribute('color', new THREE.BufferAttribute(corCol, 3));
  const corMat = new THREE.PointsMaterial({
    size: 0.095, map: glowTex, vertexColors: true, transparent: true, opacity: 0.62,
    blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true,
  });
  const corona = new THREE.Points(corGeo, corMat);
  corona.renderOrder = 2;
  corona.frustumCulled = false;
  eggGroup.add(corona);

  const eggArcMat = new THREE.MeshBasicMaterial({ color: 0x70f1e4, transparent: true, opacity: 0.34, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const eggArcs = new THREE.Group();
  [
    [1.98, Math.PI * 0.42, 0.35],
    [2.07, Math.PI * 0.26, 3.5],
    [2.07, Math.PI * 0.14, 1.6],
  ].forEach(([radius, len, rot]) => {
    const arc = new THREE.Mesh(new THREE.TorusGeometry(radius, 0.011, 6, 90, len), eggArcMat);
    arc.rotation.z = rot;
    arc.position.z = 0.12;
    eggArcs.add(arc);
  });
  eggArcs.renderOrder = 4;
  eggGroup.add(eggArcs);

  // Reticle ring around the oocyte, fixed outside the zona.
  const haloTickMat = new THREE.LineBasicMaterial({ color: 0x6ae9de, transparent: true, opacity: 0.26, blending: THREE.AdditiveBlending, depthWrite: false });
  const haloPositions = [];
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * Math.PI * 2;
    const long = i % 4 === 0;
    const r1 = 2.32;
    const r2 = long ? 2.46 : 2.38;
    haloPositions.push(Math.cos(a) * r1, Math.sin(a) * r1, 0.16, Math.cos(a) * r2, Math.sin(a) * r2, 0.16);
  }
  const haloGeo = new THREE.BufferGeometry();
  haloGeo.setAttribute('position', new THREE.Float32BufferAttribute(haloPositions, 3));
  const haloReticle = new THREE.LineSegments(haloGeo, haloTickMat);
  haloReticle.renderOrder = 4;
  eggGroup.add(haloReticle);

  // ------------------------------------------------------------ target marker
  const targetMats = [];
  const markerMat = (opacity = 0.9) => {
    const m = new THREE.MeshBasicMaterial({ color: 0x7ffbed, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    targetMats.push(m);
    return m;
  };
  const markerLineMat = (opacity = 0.8) => {
    const m = new THREE.LineBasicMaterial({ color: 0x7ffbed, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false });
    targetMats.push(m);
    return m;
  };
  const targetGroup = new THREE.Group();
  targetGroup.position.z = WORLD.markerZ;
  scene.add(targetGroup);

  const targetRing = new THREE.Mesh(new THREE.TorusGeometry(1.0, 0.055, 8, 96), markerMat(0.95));
  targetGroup.add(targetRing);
  const targetInner = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.022, 6, 72), markerMat(0.5));
  targetGroup.add(targetInner);
  const targetGlowMat = new THREE.SpriteMaterial({ map: glowTex, color: 0x66f5e7, transparent: true, opacity: 0.34, blending: THREE.AdditiveBlending, depthWrite: false });
  targetMats.push(targetGlowMat);
  const targetGlow = new THREE.Sprite(targetGlowMat);
  targetGlow.scale.set(4.2, 4.2, 1);
  targetGroup.add(targetGlow);

  const targetTickPos = [];
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const r1 = 1.18;
    const r2 = i % 3 === 0 ? 1.46 : 1.33;
    targetTickPos.push(Math.cos(a) * r1, Math.sin(a) * r1, 0, Math.cos(a) * r2, Math.sin(a) * r2, 0);
  }
  const targetTicks = new THREE.LineSegments(
    new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(targetTickPos, 3)),
    markerLineMat(0.72),
  );
  targetGroup.add(targetTicks);

  const targetOrbit = new THREE.Group();
  for (let i = 0; i < 3; i++) {
    const arc = new THREE.Mesh(new THREE.TorusGeometry(1.34, 0.024, 6, 40, 0.72), markerMat(0.8));
    arc.rotation.z = (i / 3) * Math.PI * 2;
    targetOrbit.add(arc);
  }
  targetGroup.add(targetOrbit);

  const chevronPos = [
    2.05, 0.2, 0, 1.82, 0, 0, 1.82, 0, 0, 2.05, -0.2, 0,
    2.42, 0.2, 0, 2.19, 0, 0, 2.19, 0, 0, 2.42, -0.2, 0,
  ];
  const chevrons = new THREE.LineSegments(
    new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(chevronPos, 3)),
    markerLineMat(0.85),
  );
  targetGroup.add(chevrons);

  // ------------------------------------------------------------------- needle
  const needleGroup = new THREE.Group();
  needleGroup.position.set(WORLD.needleRest.x, WORLD.needleRest.y, WORLD.needleZ);
  scene.add(needleGroup);

  const needleGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0xd3f4ff, transparent: true, opacity: 0.3, roughness: 0.06, metalness: 0.0,
    clearcoat: 1.0, clearcoatRoughness: 0.04, depthWrite: false, side: THREE.DoubleSide,
  });
  const tipGeo = new THREE.CylinderGeometry(0.022, 0.09, 0.9, 28, 1, true);
  tipGeo.rotateZ(Math.PI / 2);
  tipGeo.translate(0.45, 0, 0);
  const tipMesh = new THREE.Mesh(tipGeo, needleGlassMat);
  tipMesh.renderOrder = 4;
  needleGroup.add(tipMesh);

  const shaftGeo = new THREE.CylinderGeometry(0.09, 0.09, 9.6, 28, 1, true);
  shaftGeo.rotateZ(Math.PI / 2);
  shaftGeo.translate(0.9 + 4.8, 0, 0);
  const shaftMesh = new THREE.Mesh(shaftGeo, needleGlassMat);
  shaftMesh.renderOrder = 4;
  needleGroup.add(shaftMesh);

  const channelGeo = new THREE.CylinderGeometry(0.03, 0.03, 10.2, 10, 1, true);
  channelGeo.rotateZ(Math.PI / 2);
  channelGeo.translate(5.05, 0, 0);
  const channelMat = new THREE.MeshBasicMaterial({ color: 0x72f5ea, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false });
  const channelMesh = new THREE.Mesh(channelGeo, channelMat);
  channelMesh.renderOrder = 5;
  needleGroup.add(channelMesh);

  const highlightGeo = new THREE.CylinderGeometry(0.017, 0.017, 9.0, 8, 1, true);
  highlightGeo.rotateZ(Math.PI / 2);
  highlightGeo.translate(5.3, 0.058, 0.055);
  const needleHighlightMat = new THREE.MeshBasicMaterial({ color: 0xd9fbff, transparent: true, opacity: 0.32, blending: THREE.AdditiveBlending, depthWrite: false });
  const highlightMesh = new THREE.Mesh(highlightGeo, needleHighlightMat);
  highlightMesh.renderOrder = 6;
  needleGroup.add(highlightMesh);

  const bandMat = new THREE.MeshStandardMaterial({ color: 0xa6dbe2, emissive: 0x1b4f58, emissiveIntensity: 0.5, roughness: 0.25, metalness: 0.7, transparent: true, opacity: 0.85 });
  [1.55, 3.25, 5.0].forEach((x) => {
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.02, 8, 36), bandMat);
    band.rotation.y = Math.PI / 2;
    band.position.x = x;
    needleGroup.add(band);
  });

  const tipGlowMat = new THREE.SpriteMaterial({ map: glowTex, color: 0x7cf6ec, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false });
  const tipGlow = new THREE.Sprite(tipGlowMat);
  tipGlow.scale.set(0.95, 0.95, 1);
  tipGlow.position.x = 0.04;
  tipGlow.renderOrder = 6;
  needleGroup.add(tipGlow);

  // ------------------------------------------------------------ reticle / aim UI
  const reticleGroup = new THREE.Group();
  reticleGroup.position.z = WORLD.reticleZ;
  scene.add(reticleGroup);
  const reticleMat = new THREE.MeshBasicMaterial({ color: 0x8ffbf0, transparent: true, opacity: 0.92, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const reticleLineMat = new THREE.LineBasicMaterial({ color: 0x8ffbf0, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false });
  const reticleMain = new THREE.Mesh(new THREE.TorusGeometry(0.27, 0.013, 6, 56), reticleMat);
  reticleGroup.add(reticleMain);
  for (let i = 0; i < 3; i++) {
    const arc = new THREE.Mesh(new THREE.TorusGeometry(0.37, 0.011, 6, 28, Math.PI * 0.36), reticleMat);
    arc.rotation.z = (i / 3) * Math.PI * 2 + 0.3;
    reticleGroup.add(arc);
  }
  const reticleTicksPos = [];
  [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([ux, uy]) => {
    reticleTicksPos.push(ux * 0.3, uy * 0.3, 0, ux * 0.44, uy * 0.44, 0);
  });
  reticleGroup.add(new THREE.LineSegments(
    new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(reticleTicksPos, 3)),
    reticleLineMat,
  ));
  const reticleGlowMat = new THREE.SpriteMaterial({ map: glowTex, color: 0x7ff6ea, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false });
  const reticleGlow = new THREE.Sprite(reticleGlowMat);
  reticleGlow.scale.set(1.1, 1.1, 1);
  reticleGroup.add(reticleGlow);

  const guideGeo = new THREE.BufferGeometry();
  guideGeo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(6), 3));
  const guideMat = new THREE.LineBasicMaterial({ color: 0x7ff4e8, transparent: true, opacity: 0.24, blending: THREE.AdditiveBlending, depthWrite: false });
  const guideLine = new THREE.Line(guideGeo, guideMat);
  guideLine.frustumCulled = false;
  guideLine.visible = false;
  scene.add(guideLine);

  const highlightGroup = new THREE.Group();
  highlightGroup.position.z = 0.8;
  scene.add(highlightGroup);
  const highlightMat = new THREE.MeshBasicMaterial({ color: 0xd7fff9, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  highlightGroup.add(new THREE.Mesh(new THREE.TorusGeometry(0.58, 0.02, 6, 64), highlightMat));
  for (let i = 0; i < 4; i++) {
    const arc = new THREE.Mesh(new THREE.TorusGeometry(0.72, 0.012, 5, 22, Math.PI * 0.28), highlightMat);
    arc.rotation.z = (i / 4) * Math.PI * 2;
    highlightGroup.add(arc);
  }
  const highlightGlowMat = new THREE.SpriteMaterial({ map: glowTex, color: 0x8ffbf0, transparent: true, opacity: 0.2, blending: THREE.AdditiveBlending, depthWrite: false });
  const highlightGlow = new THREE.Sprite(highlightGlowMat);
  highlightGlow.scale.set(2.1, 2.1, 1);
  highlightGroup.add(highlightGlow);
  highlightGroup.visible = false;

  // -------------------------------------------------------------------- sperm
  const sperms = [];
  const headGeo = new THREE.SphereGeometry(0.16, 28, 20);
  const capGeo = new THREE.SphereGeometry(0.165, 28, 16, 0, Math.PI * 2, 0, Math.PI * 0.44);
  const midGeoShared = new THREE.CylinderGeometry(0.034, 0.062, 0.28, 14);
  const spermPalettes = [
    { head: 0xe4fffb, glow: 0x36e8da, tail: [0.52, 0.98, 0.92] },
    { head: 0xd9f6ff, glow: 0x47d8ff, tail: [0.46, 0.86, 1.0] },
    { head: 0xf1fff4, glow: 0x59f2c4, tail: [0.56, 0.98, 0.82] },
    { head: 0xfff4e0, glow: 0x69eaff, tail: [0.62, 0.93, 1.0] },
  ];

  function createSperm(index) {
    const pal = spermPalettes[index % spermPalettes.length];
    const group = new THREE.Group();
    const headMat = new THREE.MeshPhysicalMaterial({
      color: pal.head, emissive: pal.glow, emissiveIntensity: 0.34, roughness: 0.18, metalness: 0.05,
      clearcoat: 1.0, clearcoatRoughness: 0.12, transparent: true, opacity: 1,
    });
    const capMat = new THREE.MeshPhysicalMaterial({
      color: 0xffd8a2, emissive: 0xff9448, emissiveIntensity: 0.4, roughness: 0.25, metalness: 0.0,
      clearcoat: 0.8, transparent: true, opacity: 1,
    });
    const midMat = new THREE.MeshStandardMaterial({ color: 0xffc178, emissive: 0xff8338, emissiveIntensity: 0.3, roughness: 0.36, metalness: 0.05, transparent: true, opacity: 1 });

    const headPivot = new THREE.Group();
    headPivot.position.x = 0.22;
    headPivot.scale.set(1.28, 0.92, 0.86);
    const headMesh = new THREE.Mesh(headGeo, headMat);
    const capMesh = new THREE.Mesh(capGeo, capMat);
    capMesh.rotation.z = -Math.PI / 2;
    capMesh.scale.setScalar(1.015);
    headPivot.add(headMesh, capMesh);
    group.add(headPivot);

    const midMesh = new THREE.Mesh(midGeoShared, midMat);
    midMesh.rotation.z = Math.PI / 2;
    midMesh.position.x = -0.07;
    group.add(midMesh);

    const SEG = 28;
    const tailPos = new Float32Array((SEG + 1) * 2 * 3);
    const tailIdx = [];
    for (let i = 0; i < SEG; i++) {
      const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
      tailIdx.push(a, b, c, b, d, c);
    }
    const tailGeo = new THREE.BufferGeometry();
    tailGeo.setAttribute('position', new THREE.BufferAttribute(tailPos, 3));
    tailGeo.setIndex(tailIdx);
    const tailMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(pal.tail[0], pal.tail[1], pal.tail[2]), transparent: true, opacity: 0.85,
      blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
    });
    const tailMesh = new THREE.Mesh(tailGeo, tailMat);
    tailMesh.frustumCulled = false;
    group.add(tailMesh);

    const glowMat = new THREE.SpriteMaterial({ map: glowTex, color: pal.glow, transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false });
    const glow = new THREE.Sprite(glowMat);
    glow.scale.set(1.15, 1.15, 1);
    glow.position.set(0.2, 0, -0.08);
    group.add(glow);

    group.traverse((o) => { o.renderOrder = 6; });
    scene.add(group);

    const sp = {
      index, group, headPivot, headMat, capMat, midMat, tailMat, glowMat, glowSprite: glow, tailGeo, tailPos, tailSeg: SEG,
      data: null, id: null, quality: 0, motility: 50, speed: 0.5, heading: 0, seed: index + 1 + Math.random() * 4,
      wavePhase: index * 1.9 + Math.random() * 3, pos: new THREE.Vector2(), state: 'swim', dim: 1,
      hovered: false, selected: false, orbitPhase: index * (Math.PI / 2) + Math.random() * 0.8, orbitRadius: 0.58 + index * 0.035,
    };
    sperms.push(sp);
    return sp;
  }
  for (let i = 0; i < 4; i++) createSperm(i);

  function updateTail(sp, time, ampScale = 1, speedScale = 1) {
    const L = 1.95;
    const seg = sp.tailSeg;
    const amp = (0.035 + 0.15 * (sp.motility / 100)) * ampScale;
    const wave = (5.2 + sp.motility * 0.058) * speedScale;
    const pos = sp.tailPos;
    for (let i = 0; i <= seg; i++) {
      const t = i / seg;
      const x = -0.2 - t * L;
      const y = Math.sin(t * 7.6 - time * wave + sp.wavePhase) * amp * Math.pow(t, 1.15);
      const w = 0.036 * (1 - 0.76 * t) + 0.005;
      const o = i * 6;
      pos[o] = x; pos[o + 1] = y + w; pos[o + 2] = 0;
      pos[o + 3] = x; pos[o + 4] = y - w; pos[o + 5] = 0;
    }
    sp.tailGeo.attributes.position.needsUpdate = true;
  }

  // ------------------------------------------------------------------ effects
  const bursts = [];
  const rings = [];
  const ringGeoShared = new THREE.TorusGeometry(1.0, 0.022, 6, 128);

  function spawnRing({ x, y, z = 0.72, color = 0x7ff5e9, startR = 0.2, endR = 3.0, dur = 1.0, delay = 0, opacity = 0.9 }) {
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(ringGeoShared, mat);
    mesh.position.set(x, y, z);
    mesh.scale.setScalar(startR);
    mesh.renderOrder = 7;
    mesh.visible = false;
    scene.add(mesh);
    rings.push({ mesh, mat, t: -delay, dur, startR, endR, opacity });
    if (rings.length > 30) {
      const old = rings.shift();
      scene.remove(old.mesh);
      old.mat.dispose();
    }
  }

  function spawnBurst({ x, y, z = 0.72, colors = [0x8ffbf0, 0xffd28a, 0xffffff], count = 40, speed = 2.4, life = 1.2, size = 0.11, drag = 1.7, spreadZ = 0.5, biasX = 0, biasY = 0 }) {
    const pos = new Float32Array(count * 3);
    const col = new Float32Array(count * 3);
    const vel = new Float32Array(count * 3);
    const palette = colors.map((c) => new THREE.Color(c));
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = speed * (0.22 + Math.random() * 0.78);
      const jr = Math.random() * 0.16;
      pos[i * 3] = x + Math.cos(a) * jr;
      pos[i * 3 + 1] = y + Math.sin(a) * jr;
      pos[i * 3 + 2] = z + (Math.random() - 0.5) * spreadZ * 0.5;
      vel[i * 3] = Math.cos(a) * sp + biasX;
      vel[i * 3 + 1] = Math.sin(a) * sp + biasY;
      vel[i * 3 + 2] = (Math.random() - 0.5) * sp * spreadZ;
      const c = palette[Math.floor(Math.random() * palette.length)];
      const b = 0.75 + Math.random() * 0.75;
      col[i * 3] = c.r * b; col[i * 3 + 1] = c.g * b; col[i * 3 + 2] = c.b * b;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const mat = new THREE.PointsMaterial({
      size, map: glowTex, vertexColors: true, transparent: true, opacity: 1,
      blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true,
    });
    const points = new THREE.Points(geo, mat);
    points.frustumCulled = false;
    points.renderOrder = 8;
    scene.add(points);
    bursts.push({ points, geo, mat, pos, vel, count, life, maxLife: life, drag });
    if (bursts.length > 12) {
      const old = bursts.shift();
      scene.remove(old.points);
      old.geo.dispose();
      old.mat.dispose();
    }
  }

  // ------------------------------------------------------------------- state
  const S = {
    mode: 'title',
    phase: 'idle',
    time: 0,
    targetAngle: -10 * DEG,
    alignTol: 0.5,
    selectedId: null,
    hoveredId: null,
    needle: {
      pos: new THREE.Vector2(WORLD.needleRest.x, WORLD.needleRest.y),
      raw: new THREE.Vector2(WORLD.needleRest.x, WORLD.needleRest.y),
      enabled: false, contact: false, bumpCooldown: 0, tilt: 0, ease: 15,
    },
    inject: null,
    aspiration: null,
    cam: { cx: 0, cy: 0, dist: 15, aspect: 1.6, shakeT: 0, shakeMag: 0 },
    egg: { flash: 0, success: 0, fail: 0, wobble: 0, opacity: 1 },
    targetAlpha: 0,
    targetHot: 0,
    reticleVisible: false,
    reticleHot: 0,
    guideAlpha: 0,
    highlightId: null,
  };

  // --------------------------------------------------------------- geometry helpers
  function getTargetPoint() {
    return {
      x: WORLD.egg.x + Math.cos(S.targetAngle) * WORLD.targetR,
      y: WORLD.egg.y + Math.sin(S.targetAngle) * WORLD.targetR,
    };
  }
  function targetDir() {
    return { x: Math.cos(S.targetAngle), y: Math.sin(S.targetAngle) };
  }

  function applySpermAppearance(sp) {
    const dim = clamp(sp.dim, 0, 1);
    if (sp.group.parent === scene) sp.group.visible = dim > 0.02;
    else sp.group.visible = true;
    sp.headMat.opacity = dim;
    sp.capMat.opacity = dim;
    sp.midMat.opacity = dim;
    sp.tailMat.opacity = 0.85 * dim;
    sp.glowMat.opacity = 0.3 * dim;
    const boost = sp.hovered && S.phase === 'select' ? 0.32 : sp.selected ? 0.18 : 0;
    sp.headMat.emissiveIntensity = 0.34 + boost;
    sp.capMat.emissiveIntensity = 0.4 + boost * 0.5;
    sp.midMat.emissiveIntensity = 0.3 + boost * 0.5;
  }

  function updateCameraLayout() {
    const W = canvas.clientWidth || window.innerWidth;
    const H = canvas.clientHeight || window.innerHeight;
    const aspect = W / Math.max(H, 1);
    const tanHalf = Math.tan(FOV * 0.5 * DEG);
    let needW, needH, cx, cy;
    if (S.mode === 'title') {
      if (aspect >= 1.35) { needH = 9.2; needW = 11.0; cx = -2.45; cy = 0.08; }
      else if (aspect >= 0.82) { needW = 10.6; needH = 8.6; cx = 0.7; cy = -4.2; }
      else { needW = 8.8; needH = 6.0; cx = 1.15; cy = -4.95; }
    } else if (aspect < 0.82) {
      needW = 8.8; needH = 6.0; cx = 1.15; cy = 0.0;
    } else if (aspect < 1.25) {
      needW = 11.4; needH = 8.8; cx = 0.85; cy = -0.12;
    } else if (H < 560) {
      needW = 11.8; needH = 8.9; cx = 1.15; cy = -0.05;
    } else {
      needW = 12.2; needH = 9.4; cx = 0.55; cy = 0.0;
    }
    const dist = Math.max((needH * 0.5) / tanHalf, (needW * 0.5) / (tanHalf * aspect));
    S.cam.cx = cx; S.cam.cy = cy; S.cam.dist = dist; S.cam.aspect = aspect;
    camera.aspect = aspect;
    camera.fov = FOV;
    camera.updateProjectionMatrix();

    const distBg = dist + 6.0;
    const bgH = 2 * distBg * tanHalf;
    const bgW = bgH * aspect;
    bgMesh.position.set(cx, cy, -6.0);
    bgMesh.scale.set(bgW * 1.14, bgH * 1.14, 1);
    bgMat.uniforms.uRes.value.set(aspect, 1);

    bloomPass.strength = aspect < 0.82 ? 0.5 : 0.58;
  }

  function resize() {
    const W = canvas.clientWidth || window.innerWidth;
    const H = canvas.clientHeight || window.innerHeight;
    const pr = Math.min(window.devicePixelRatio || 1, 1.75);
    renderer.setPixelRatio(pr);
    renderer.setSize(W, H, false);
    composer.setPixelRatio(pr);
    composer.setSize(W, H);
    updateCameraLayout();
  }

  // ------------------------------------------------------------------ case setup
  function loadCase(caseData) {
    S.inject = null;
    S.aspiration = null;
    S.alignTol = caseData.targetTolerance ?? 0.5;
    S.targetAngle = (caseData.targetAngle ?? 0) * DEG;
    S.selectedId = null;
    S.hoveredId = null;
    S.highlightId = null;
    S.egg.flash = 0; S.egg.success = 0; S.egg.fail = 0; S.egg.wobble = 0; S.egg.opacity = 1;
    S.needle.pos.set(WORLD.needleRest.x, WORLD.needleRest.y);
    S.needle.raw.set(WORLD.needleRest.x, WORLD.needleRest.y);
    S.needle.contact = false;
    S.needle.bumpCooldown = 0;
    S.needle.tilt = 0;
    S.needle.ease = caseData.needleEase ?? 14;
    S.needle.enabled = false;
    S.phase = 'idle';
    S.targetAlpha = 0; S.targetHot = 0; S.reticleVisible = false; S.guideAlpha = 0;

    const homeX = [2.15, 4.15, 2.95, 4.45];
    const homeY = [-1.45, 1.35, -0.35, 0.95];
    caseData.samples.forEach((sample, i) => {
      const sp = sperms[i];
      if (!sp) return;
      if (sp.group.parent !== scene) scene.attach(sp.group);
      sp.data = sample;
      sp.id = sample.id;
      sp.motility = sample.motility;
      sp.quality = 0.4 * sample.motility + 0.35 * sample.morphology + 0.25 * sample.dna;
      sp.speed = 0.3 + (sample.motility / 100) * 0.5;
      sp.state = 'swim';
      sp.dim = 1;
      sp.hovered = false;
      sp.selected = false;
      sp.orbitPhase = i * 1.7 + Math.random() * 0.9;
      sp.pos.set(homeX[i] + (Math.random() - 0.5) * 0.35, homeY[i] + (Math.random() - 0.5) * 0.35);
      sp.heading = (Math.random() - 0.5) * 1.6;
      sp.group.scale.setScalar(1);
      sp.group.rotation.set(0, 0, sp.heading);
      sp.group.position.set(sp.pos.x, sp.pos.y, 0.26);
      applySpermAppearance(sp);
    });
    targetGroup.scale.setScalar(S.alignTol);
    highlightGroup.visible = false;
    updateNeedleTransform();
  }

  function setMode(mode) {
    S.mode = mode;
    if (mode === 'title') {
      S.phase = 'title';
      S.selectedId = null;
      S.hoveredId = null;
      S.needle.enabled = false;
      S.needle.contact = false;
      S.targetAlpha = 1; S.targetHot = 0; S.reticleVisible = true; S.guideAlpha = 1;
      S.egg.flash = 0; S.egg.success = 0; S.egg.fail = 0; S.egg.wobble = 0;
      sperms.forEach((sp) => {
        if (!sp.data) { sp.group.visible = false; return; }
        if (sp.group.parent !== scene) scene.attach(sp.group);
        sp.state = 'swim';
        sp.dim = 1;
        sp.hovered = false;
        sp.selected = false;
        sp.group.scale.setScalar(1);
        sp.group.position.set(sp.pos.x, sp.pos.y, 0.26);
        sp.group.rotation.set(0, 0, sp.heading);
        applySpermAppearance(sp);
      });
      const t = getTargetPoint();
      S.needle.pos.set(t.x + 0.95, t.y + 0.32);
      S.needle.raw.copy(S.needle.pos);
    } else {
      S.guideAlpha = 0;
    }
    highlightGroup.visible = false;
    updateCameraLayout();
  }

  function setPhase(phase) {
    S.phase = phase;
    const n = S.needle;
    if (phase === 'aspirate' || phase === 'approach') {
      n.enabled = !S.aspiration && !S.inject;
      n.raw.set(n.pos.x, n.pos.y);
      n.contact = false;
    } else {
      n.enabled = false;
    }
    if (phase === 'select') { S.reticleVisible = false; S.targetAlpha = 0; S.guideAlpha = 0; }
    else if (phase === 'aspirate') { S.reticleVisible = true; S.targetAlpha = 0.28; S.guideAlpha = 0; }
    else if (phase === 'approach') { S.reticleVisible = true; S.targetAlpha = 1; S.guideAlpha = 1; }
    else if (phase === 'inject') { S.reticleVisible = true; S.targetAlpha = 1; S.guideAlpha = 0; }
    else if (phase === 'done' || phase === 'idle') { S.reticleVisible = false; S.targetAlpha = 0; S.guideAlpha = 0; }
  }

  function setSelectedSperm(id) {
    S.selectedId = id;
    S.hoveredId = null;
    S.highlightId = null;
    sperms.forEach((sp) => {
      if (!sp.data) return;
      if (sp.id === id) {
        sp.selected = true;
        sp.hovered = false;
        sp.state = 'chosen';
        sp.dim = 1;
      } else {
        sp.selected = false;
        sp.hovered = false;
        sp.dim = 0.2;
      }
      applySpermAppearance(sp);
    });
    highlightGroup.visible = false;
  }

  function setHoveredSperm(id) {
    if (S.phase !== 'select') id = null;
    if (S.hoveredId === id) return;
    S.hoveredId = id;
    S.highlightId = id;
    sperms.forEach((sp) => {
      if (!sp.data) return;
      sp.hovered = id !== null && sp.id === id;
      applySpermAppearance(sp);
    });
  }

  // -------------------------------------------------------------- coordinate helpers
  const raycaster = new THREE.Raycaster();
  const planeZ = new THREE.Plane(new THREE.Vector3(0, 0, 1), -WORLD.needleZ);
  const tmpVec = new THREE.Vector3();
  const tmpVec2 = new THREE.Vector3();

  function pointerToPlane(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const nx = ((clientX - rect.left) / rect.width) * 2 - 1;
    const ny = -(((clientY - rect.top) / rect.height) * 2 - 1);
    raycaster.setFromCamera(new THREE.Vector2(nx, ny), camera);
    const out = new THREE.Vector3();
    if (!raycaster.ray.intersectPlane(planeZ, out)) return null;
    return { x: out.x, y: out.y };
  }

  function worldToScreen(x, y, z) {
    const rect = canvas.getBoundingClientRect();
    tmpVec.set(x, y, z).project(camera);
    return {
      x: rect.left + (tmpVec.x * 0.5 + 0.5) * rect.width,
      y: rect.top + (-tmpVec.y * 0.5 + 0.5) * rect.height,
      nx: tmpVec.x, ny: tmpVec.y,
      visible: tmpVec.z < 1 && tmpVec.x > -1.08 && tmpVec.x < 1.08 && tmpVec.y > -1.08 && tmpVec.y < 1.08,
    };
  }

  function getSpermScreenPositions() {
    const rect = canvas.getBoundingClientRect();
    const pxPerWorld = rect.height / (2 * S.cam.dist * Math.tan(FOV * 0.5 * DEG));
    const r = clamp(0.62 * pxPerWorld, 27, 46);
    const out = [];
    sperms.forEach((sp) => {
      if (!sp.data || sp.group.parent !== scene || !sp.group.visible) return;
      if (sp.state !== 'swim' && sp.state !== 'chosen') return;
      tmpVec2.set(sp.group.position.x, sp.group.position.y, sp.group.position.z).project(camera);
      const x = rect.left + (tmpVec2.x * 0.5 + 0.5) * rect.width;
      const y = rect.top + (-tmpVec2.y * 0.5 + 0.5) * rect.height;
      out.push({ id: sp.id, x, y, r });
    });
    return out;
  }

  function getLabelAnchors() {
    const target = getTargetPoint();
    const dir = targetDir();
    const eggA = worldToScreen(WORLD.egg.x - 0.2, WORLD.egg.y + 2.5, 0.1);
    const needleA = worldToScreen(S.needle.pos.x + 0.1, S.needle.pos.y + 0.42, WORLD.needleZ);
    const targetA = worldToScreen(target.x + dir.x * 1.1, target.y + dir.y * 1.1 + 0.2, WORLD.markerZ);
    let spermA = null;
    if (S.phase === 'select' && S.hoveredId) {
      const sp = sperms.find((s) => s.id === S.hoveredId);
      if (sp && sp.data && sp.group.visible) {
        spermA = worldToScreen(sp.group.position.x, sp.group.position.y + 0.62, 0.85);
      }
    }
    return { egg: eggA, needle: needleA, target: targetA, sperm: spermA };
  }

  // ------------------------------------------------------------------- needle API
  function setNeedleTarget(x, y) {
    if (!S.needle.enabled) return;
    S.needle.raw.set(x, y);
  }
  function nudgeNeedle(dx, dy) {
    if (!S.needle.enabled) return;
    S.needle.raw.x += dx;
    S.needle.raw.y += dy;
  }
  function clampToEgg(x, y) {
    const b = WORLD.needleBounds;
    let px = clamp(x, b.minX, b.maxX);
    let py = clamp(y, b.minY, b.maxY);
    const dx = px - WORLD.egg.x, dy = py - WORLD.egg.y;
    const d = Math.hypot(dx, dy);
    if (d < WORLD.targetR) {
      const k = WORLD.targetR / Math.max(d, 1e-4);
      px = WORLD.egg.x + dx * k;
      py = WORLD.egg.y + dy * k;
    }
    return { x: px, y: py };
  }
  function snapNeedle() {
    if (!S.needle.enabled) return;
    const p = clampToEgg(S.needle.raw.x, S.needle.raw.y);
    S.needle.pos.set(p.x, p.y);
    S.needle.tilt = 0;
  }
  function getNeedlePos() {
    return { x: S.needle.pos.x, y: S.needle.pos.y };
  }
  function getTargetInfo() {
    const target = getTargetPoint();
    const dist = Math.hypot(S.needle.pos.x - target.x, S.needle.pos.y - target.y);
    return {
      x: target.x, y: target.y, dist, tol: S.alignTol,
      inTol: dist <= S.alignTol + 1e-6,
      precision: clamp(1 - dist / S.alignTol, 0, 1),
    };
  }
  function getSelectedSperm() {
    if (!S.selectedId) return null;
    return sperms.find((sp) => sp.id === S.selectedId && sp.data) || null;
  }
  function getSelectedSpermPos() {
    const sp = getSelectedSperm();
    if (!sp) return null;
    if (sp.group.parent !== scene) return null;
    if (sp.state === 'swim' || sp.state === 'chosen') return { x: sp.pos.x, y: sp.pos.y };
    return null;
  }
  function isSelectedSpermNear(tol = WORLD.aspTol) {
    const pos = getSelectedSpermPos();
    if (!pos) return false;
    return Math.hypot(S.needle.pos.x - pos.x, S.needle.pos.y - pos.y) <= tol;
  }

  // ------------------------------------------------------------------ needle motion
  function updateNeedleTransform() {
    needleGroup.position.set(S.needle.pos.x, S.needle.pos.y, WORLD.needleZ);
    needleGroup.rotation.z = S.needle.tilt;
  }

  function updateNeedleSteering(dt) {
    const n = S.needle;
    const b = WORLD.needleBounds;
    n.bumpCooldown = Math.max(0, n.bumpCooldown - dt);
    const target = getTargetPoint();
    let px = clamp(n.raw.x, b.minX, b.maxX);
    let py = clamp(n.raw.y, b.minY, b.maxY);
    const dx = px - WORLD.egg.x, dy = py - WORLD.egg.y;
    const d = Math.hypot(dx, dy);
    let bumped = false;
    if (d < WORLD.targetR) {
      const k = WORLD.targetR / Math.max(d, 1e-4);
      px = WORLD.egg.x + dx * k;
      py = WORLD.egg.y + dy * k;
      const dtp = Math.hypot(px - target.x, py - target.y);
      if (dtp > Math.max(0.55, S.alignTol + 0.1)) {
        if (!n.contact) {
          n.contact = true;
          if (n.bumpCooldown <= 0) { n.bumpCooldown = 0.55; bumped = true; }
        }
      } else {
        n.contact = false;
      }
    } else {
      n.contact = false;
    }

    if (bumped) {
      const ux = Math.cos(S.targetAngle), uy = Math.sin(S.targetAngle);
      spawnBurst({ x: px, y: py, z: 0.86, colors: [0xff9a7a, 0xffd2a0, 0xffffff], count: 16, speed: 1.5, life: 0.55, size: 0.075, drag: 2.6, spreadZ: 0.4, biasX: ux * 1.2, biasY: uy * 1.2 });
      spawnRing({ x: px, y: py, z: 0.82, color: 0xff9a7a, startR: 0.12, endR: 0.8, dur: 0.45, opacity: 0.85 });
      S.cam.shakeT = 0.26; S.cam.shakeMag = 0.075;
      api.onBump?.({ x: px, y: py });
    }

    const prevX = n.pos.x, prevY = n.pos.y;
    const k = damp(n.ease, dt);
    n.pos.x += (px - n.pos.x) * k;
    n.pos.y += (py - n.pos.y) * k;

    // Never let the smoothed tip cut into the membrane.
    let fdx = n.pos.x - WORLD.egg.x, fdy = n.pos.y - WORLD.egg.y;
    const fd = Math.hypot(fdx, fdy);
    if (fd < WORLD.targetR) {
      const kk = WORLD.targetR / Math.max(fd, 1e-4);
      n.pos.x = WORLD.egg.x + fdx * kk;
      n.pos.y = WORLD.egg.y + fdy * kk;
    }
    n.pos.x = clamp(n.pos.x, b.minX, b.maxX);
    n.pos.y = clamp(n.pos.y, b.minY, b.maxY);

    const vy = (n.pos.y - prevY) / Math.max(dt, 1e-4);
    const targetTilt = clamp(-vy * 0.012, -0.05, 0.05);
    n.tilt += (targetTilt - n.tilt) * damp(10, dt);
  }

  function updateTitleNeedle(dt) {
    const target = getTargetPoint();
    const hx = target.x + 0.95 + 0.16 * Math.sin(S.time * 0.55);
    const hy = target.y + 0.3 + 0.14 * Math.sin(S.time * 0.42 + 1.0);
    const k = damp(3.2, dt);
    S.needle.pos.x += (hx - S.needle.pos.x) * k;
    S.needle.pos.y += (hy - S.needle.pos.y) * k;
    S.needle.raw.set(hx, hy);
    S.needle.tilt = Math.sin(S.time * 0.5) * 0.018;
    S.targetAlpha = 0.96;
    S.guideAlpha = 0.9;
    S.reticleVisible = true;
  }

  // -------------------------------------------------------------------- aspiration
  function aspirateSelected(onDone) {
    if (S.aspiration || S.inject || S.phase !== 'aspirate') return false;
    const sp = getSelectedSperm();
    if (!sp || sp.state !== 'chosen' || sp.group.parent !== scene) return false;
    S.aspiration = {
      sp, t: 0, dur: 0.4,
      fromX: sp.group.position.x, fromY: sp.group.position.y, fromZ: sp.group.position.z,
      fromRot: sp.group.rotation.z, fromScale: sp.group.scale.x,
      onDone: onDone || null,
    };
    S.needle.enabled = false;
    S.hoveredId = null;
    S.highlightId = null;
    sp.state = 'loading';
    sp.selected = true;
    sp.hovered = false;
    sp.dim = 1;
    applySpermAppearance(sp);
    spawnRing({ x: S.needle.pos.x, y: S.needle.pos.y, z: 0.95, color: 0x8ffbf0, startR: 0.08, endR: 0.62, dur: 0.42, opacity: 0.8 });
    return true;
  }

  function updateAspiration(dt) {
    const a = S.aspiration;
    if (!a) return;
    a.t += dt;
    const k = clamp(a.t / a.dur, 0, 1);
    const e = easeInOutCubic(k);
    const sp = a.sp;
    const tilt = S.needle.tilt;
    const tx = S.needle.pos.x + Math.cos(tilt) * -0.17;
    const ty = S.needle.pos.y + Math.sin(tilt) * -0.17;
    sp.pos.x = lerp(a.fromX, tx, e);
    sp.pos.y = lerp(a.fromY, ty, e);
    sp.group.position.set(sp.pos.x, sp.pos.y, lerp(a.fromZ, WORLD.needleZ - 0.05, e) + Math.sin(e * Math.PI) * 0.28);
    sp.group.rotation.z = lerpAngle(a.fromRot, Math.PI + tilt, e);
    sp.group.scale.setScalar(lerp(a.fromScale, 0.86, e));
    if (k >= 1) {
      needleGroup.updateMatrixWorld(true);
      needleGroup.attach(sp.group);
      sp.group.position.set(-0.17, 0, -0.05);
      sp.group.rotation.set(0, 0, Math.PI);
      sp.group.scale.setScalar(0.86);
      sp.state = 'loaded';
      sp.dim = 1;
      applySpermAppearance(sp);
      S.aspiration = null;
      a.onDone?.();
    }
  }

  // ---------------------------------------------------------------------- injection
  function beginInjection(opts = {}) {
    if (S.inject) return false;
    const sp = getSelectedSperm();
    if (!sp || sp.state !== 'loaded') return false;
    const target = getTargetPoint();
    const dir = targetDir();
    S.inject = {
      t: 0, success: opts.success !== false, sp, target, dir,
      start: S.needle.pos.clone(),
      restOut: new THREE.Vector2(target.x + dir.x * 2.4, target.y + dir.y * 2.4 + 0.32),
      onProgress: opts.onProgress || null,
      onInjected: opts.onInjected || null,
      onBurst: opts.onBurst || null,
      onWithdrawn: opts.onWithdrawn || null,
      released: false, burstDone: false, withdrawn: false, pierce: false, progress: -1,
    };
    S.phase = 'inject';
    S.needle.enabled = false;
    S.needle.contact = false;
    S.hoveredId = null;
    S.highlightId = null;
    S.guideAlpha = 0;
    S.targetAlpha = 1;
    S.reticleVisible = true;
    return true;
  }

  function updateInjection(dt) {
    const inj = S.inject;
    if (!inj) return;
    inj.t += dt;
    const t = inj.t;
    const target = inj.target;
    const dir = inj.dir;
    const T = { align: 0.3, pierce: 0.62, release: 1.85, retract: 2.72, burst: 2.84, end: 3.02 };
    let px, py;
    let progress = 0;

    if (t < T.align) {
      const k = easeOutCubic(clamp(t / T.align, 0, 1));
      px = lerp(inj.start.x, target.x, k);
      py = lerp(inj.start.y, target.y, k);
    } else if (t < T.pierce) {
      const k = easeInOutSine(clamp((t - T.align) / (T.pierce - T.align), 0, 1));
      const d = lerp(0, 0.16, k);
      px = target.x - dir.x * d;
      py = target.y - dir.y * d;
      if (!inj.pierce && k > 0.25) {
        inj.pierce = true;
        spawnRing({ x: target.x, y: target.y, z: WORLD.markerZ + 0.03, color: 0xc9fffa, startR: S.alignTol * 0.85, endR: S.alignTol * 2.3, dur: 0.55, opacity: 0.8 });
      }
    } else if (t < T.release) {
      const k = easeInOutSine(clamp((t - T.pierce) / (T.release - T.pierce), 0, 1));
      const d = lerp(0.16, 0.98, k);
      px = target.x - dir.x * d;
      py = target.y - dir.y * d;
      progress = k;
      S.egg.wobble = Math.max(S.egg.wobble, 0.4 * Math.sin(clamp(k * 1.15, 0, 1) * Math.PI));
    } else {
      progress = 1;
      const tr = t - T.release;
      if (tr < 0.3) {
        const k = easeInOutSine(clamp(tr / 0.3, 0, 1));
        const d = lerp(0.98, -0.06, k);
        px = target.x - dir.x * d;
        py = target.y - dir.y * d;
      } else {
        const k = easeInOutCubic(clamp((tr - 0.3) / (T.retract - T.release - 0.3), 0, 1));
        px = lerp(target.x + dir.x * 0.06, inj.restOut.x, k);
        py = lerp(target.y + dir.y * 0.06, inj.restOut.y, k);
      }
    }
    S.needle.pos.set(px, py);
    S.needle.tilt += (0 - S.needle.tilt) * damp(11, dt);

    if (progress !== inj.progress) {
      inj.progress = progress;
      inj.onProgress?.(progress);
    }

    if (!inj.released && t >= T.release) {
      inj.released = true;
      const sp = inj.sp;
      if (sp && sp.state === 'loaded') {
        const fromX = px + Math.cos(S.needle.tilt) * -0.17;
        const fromY = py + Math.sin(S.needle.tilt) * -0.17;
        needleGroup.updateMatrixWorld(true);
        scene.attach(sp.group);
        sp.group.position.set(fromX, fromY, WORLD.needleZ - 0.05);
        sp.group.rotation.set(0, 0, Math.PI + S.needle.tilt);
        sp.group.scale.setScalar(0.86);
        sp.state = 'injected';
        sp.dim = 1;
        applySpermAppearance(sp);
        inj.spermFrom = sp.group.position.clone();
        inj.spermFromRot = Math.PI + S.needle.tilt;
        inj.spermTo = new THREE.Vector3(WORLD.egg.x + dir.x * 0.2, WORLD.egg.y + dir.y * 0.2, 0.68);
        inj.spermToRot = Math.atan2(-dir.y, -dir.x);
        spawnRing({ x: target.x, y: target.y, z: 0.8, color: 0xaefcf2, startR: 0.18, endR: 0.82, dur: 0.55, opacity: 0.7 });
      }
      inj.onInjected?.();
    }

    if (inj.released && inj.sp && inj.sp.state === 'injected') {
      const sp = inj.sp;
      const k = easeInOutSine(clamp((t - T.release) / (T.burst - T.release), 0, 1));
      sp.group.position.lerpVectors(inj.spermFrom, inj.spermTo, k);
      sp.group.rotation.z = lerpAngle(inj.spermFromRot, inj.spermToRot, k);
      sp.group.scale.setScalar(lerp(0.86, 0.64, k));
      sp.dim = 1 - smooth((k - 0.72) / 0.28);
      applySpermAppearance(sp);
    }

    if (!inj.withdrawn && t >= T.retract) {
      inj.withdrawn = true;
      inj.onWithdrawn?.();
    }

    if (!inj.burstDone && t >= T.burst) {
      inj.burstDone = true;
      if (inj.sp && inj.sp.state === 'injected') {
        inj.sp.state = 'gone';
        inj.sp.group.visible = false;
      }
      triggerFertilization(inj);
    }

    if (t >= T.end) {
      S.inject = null;
      S.reticleVisible = false;
      S.targetAlpha = 0;
      S.guideAlpha = 0;
      S.phase = 'done';
    }
  }

  function triggerFertilization(inj) {
    const dir = inj.dir;
    const ox = WORLD.egg.x + dir.x * 0.12;
    const oy = WORLD.egg.y + dir.y * 0.12;
    if (inj.success) {
      S.egg.flash = 1.0;
      S.egg.success = 1;
      S.egg.fail = 0;
      S.egg.wobble = 0.85;
      S.cam.shakeT = 0.5;
      S.cam.shakeMag = 0.085;
      spawnRing({ x: ox, y: oy, z: 0.74, color: 0xffd18a, startR: 0.45, endR: 5.4, dur: 1.5, opacity: 0.95 });
      spawnRing({ x: ox, y: oy, z: 0.76, color: 0x9ffbf0, startR: 0.28, endR: 3.8, dur: 1.1, opacity: 0.85 });
      spawnRing({ x: ox, y: oy, z: 0.78, color: 0xffffff, startR: 0.15, endR: 2.2, dur: 0.7, opacity: 0.9 });
      spawnBurst({ x: ox, y: oy, z: 0.72, colors: [0xaefcf2, 0xffd08a, 0xff8f6e, 0xffffff], count: 110, speed: 3.9, life: 1.6, size: 0.13, drag: 2.0, spreadZ: 0.8 });
      spawnBurst({ x: inj.target.x, y: inj.target.y, z: 0.8, colors: [0xffffff, 0x9ffbf0], count: 26, speed: 1.9, life: 0.8, size: 0.09, drag: 2.2 });
    } else {
      S.egg.flash = 0.22;
      S.egg.fail = 1;
      S.egg.success = 0;
      S.egg.wobble = 0.4;
      spawnRing({ x: ox, y: oy, z: 0.74, color: 0xff7b70, startR: 0.35, endR: 2.5, dur: 1.1, opacity: 0.62 });
      spawnBurst({ x: ox, y: oy, z: 0.72, colors: [0xff7b70, 0xc9a29b, 0x76848a], count: 34, speed: 1.8, life: 1.1, size: 0.085, drag: 2.4, spreadZ: 0.5 });
    }
    inj.onBurst?.(inj.success);
  }

  // ----------------------------------------------------------------- sperm motion
  function updateSperm(sp, dt) {
    if (!sp.data) { sp.group.visible = false; return; }
    if (sp.state === 'loaded') { updateTail(sp, S.time, 0.72, 0.9); return; }
    if (sp.state === 'loading') { updateTail(sp, S.time, 0.62, 0.9); return; }
    if (sp.state === 'injected') { updateTail(sp, S.time, 0.6, 0.9); return; }
    if (sp.state === 'gone') { sp.group.visible = false; return; }

    const hoverSlow = S.phase === 'select' && sp.hovered ? 0.35 : 1;
    const b = WORLD.spermBounds;
    if (sp.state === 'swim') {
      const noise = Math.sin(S.time * 0.55 + sp.seed * 6.3 + Math.sin(S.time * 0.23 + sp.seed * 2.1) * 1.7);
      sp.heading += noise * dt * 0.95;
      const speed = sp.speed * hoverSlow;
      let nx = sp.pos.x + Math.cos(sp.heading) * speed * dt;
      let ny = sp.pos.y + Math.sin(sp.heading) * speed * dt;
      const out = nx < b.minX || nx > b.maxX || ny < b.minY || ny > b.maxY || Math.hypot(nx, ny) > 4.72;
      if (out) {
        const centreAng = Math.atan2(WORLD.dock.y - sp.pos.y, WORLD.dock.x - sp.pos.x) + Math.sin(S.time * 0.7 + sp.seed * 3.0) * 0.55;
        sp.heading = lerpAngle(sp.heading, centreAng, damp(4.0, dt));
        nx = sp.pos.x + Math.cos(sp.heading) * speed * dt;
        ny = sp.pos.y + Math.sin(sp.heading) * speed * dt;
      }
      sp.pos.x = clamp(nx, b.minX, b.maxX);
      sp.pos.y = clamp(ny, b.minY, b.maxY);
      const rr = Math.hypot(sp.pos.x, sp.pos.y);
      if (rr > 4.72) { sp.pos.x *= 4.72 / rr; sp.pos.y *= 4.72 / rr; }
      sp.group.position.set(sp.pos.x, sp.pos.y, 0.26 + 0.05 * Math.sin(S.time * 1.5 + sp.seed * 5.0));
      sp.group.rotation.z = sp.heading;
      sp.group.scale.setScalar(sp.hovered && S.phase === 'select' ? 1.1 : 1.0);
    } else if (sp.state === 'chosen') {
      const ang = S.time * 0.85 + sp.orbitPhase;
      const tx = WORLD.dock.x + Math.cos(ang) * sp.orbitRadius;
      const ty = WORLD.dock.y + Math.sin(ang) * sp.orbitRadius * 0.8;
      const k = damp(2.6, dt);
      sp.pos.x += (tx - sp.pos.x) * k;
      sp.pos.y += (ty - sp.pos.y) * k;
      const vx = -Math.sin(ang) * sp.orbitRadius * 0.85;
      const vy = Math.cos(ang) * sp.orbitRadius * 0.8 * 0.85;
      const dist = Math.hypot(tx - sp.pos.x, ty - sp.pos.y);
      const targetHeading = dist > 0.22 ? Math.atan2(ty - sp.pos.y, tx - sp.pos.x) : Math.atan2(vy, vx);
      sp.heading = lerpAngle(sp.heading, targetHeading, damp(3.6, dt));
      sp.group.position.set(sp.pos.x, sp.pos.y, 0.28 + 0.04 * Math.sin(S.time * 1.8 + sp.seed * 5.0));
      sp.group.rotation.z = sp.heading;
      sp.group.scale.setScalar(1.1);
    }
    updateTail(sp, S.time, sp.hovered && S.phase === 'select' ? 0.72 : 1.0, sp.hovered && S.phase === 'select' ? 0.75 : 1.0);
  }

  // -------------------------------------------------------------------- ambience
  const tmpColor = new THREE.Color();
  const COL_TEAL = new THREE.Color(0x7ffbed);
  const COL_HOT = new THREE.Color(0xf2fffb);
  const COL_GOLD = new THREE.Color(0xffd08a);
  const markerBaseAlpha = [0.95, 0.5, 0.34, 0.72, 0.8, 0.8, 0.8, 0.85];

  function updateEnvironment(dt) {
    const time = S.time;
    bgMat.uniforms.uTime.value = time;
    fluidMat.uniforms.uTime.value = time;
    fluidMat.uniforms.uGlow.value = 1 + S.egg.flash * 0.55;

    dishDecor.rotation.z += dt * 0.012;
    dust.rotation.z -= dt * 0.016;
    rimGlowMat.opacity = 0.42 + 0.12 * Math.sin(time * 1.3);
    for (const rp of ripples) {
      const k = ((time + rp.offset) % rp.period) / rp.period;
      const s = 0.12 + easeOutCubic(k) * rp.maxR;
      rp.mesh.scale.setScalar(s);
      rp.mat.opacity = Math.sin(k * Math.PI) * 0.22;
    }

    // Egg shaders.
    const e = S.egg;
    ooplasmMat.uniforms.uTime.value = time;
    zonaMat.uniforms.uTime.value = time;
    ooplasmMat.uniforms.uFlash.value = e.flash;
    zonaMat.uniforms.uFlash.value = e.flash;
    ooplasmMat.uniforms.uSuccess.value = e.success;
    zonaMat.uniforms.uSuccess.value = e.success;
    ooplasmMat.uniforms.uFail.value = e.fail;
    zonaMat.uniforms.uFail.value = e.fail;
    ooplasmMat.uniforms.uWobble.value = e.wobble;
    zonaMat.uniforms.uWobble.value = e.wobble;
    zonaMat.uniforms.uOpacity.value = e.opacity;
    e.flash *= Math.exp(-dt * 1.35);
    e.wobble = Math.max(0, e.wobble - dt * 1.9);
    if (e.flash < 0.002) e.flash = 0;

    const pulse = 0.5 + 0.5 * Math.sin(time * 1.25);
    eggGlowMat.opacity = 0.27 + pulse * 0.07 + e.flash * 0.35 + e.success * 0.06;
    tmpColor.set(0xff7f5c).lerp(COL_GOLD, e.success * 0.55).lerp(new THREE.Color(0x718087), e.fail * 0.6);
    eggGlowMat.color.copy(tmpColor);
    const gs = 5.8 + pulse * 0.14 + e.flash * 1.4;
    eggGlow.scale.set(gs, gs, 1);
    eggArcs.rotation.z += dt * 0.11;
    haloReticle.rotation.z -= dt * 0.045;
    corona.rotation.z += dt * 0.03;
    corona.scale.setScalar(1 + 0.028 * Math.sin(time * 1.3) + e.flash * 0.07);

    // Target marker.
    const target = getTargetPoint();
    const tInfo = getTargetInfo();
    targetGroup.position.set(target.x, target.y, WORLD.markerZ);
    targetGroup.scale.setScalar(S.alignTol * (1 + 0.055 * Math.sin(time * 4.2)));
    targetOrbit.rotation.z += dt * 0.65;
    targetTicks.rotation.z -= dt * 0.18;
    targetGroup.visible = S.targetAlpha > 0.012;
    let hot = 0;
    tmpColor.copy(COL_TEAL);
    if (S.phase === 'approach') hot = tInfo.inTol ? 0.6 + tInfo.precision * 0.4 : clamp(tInfo.precision * 0.35, 0, 0.3);
    else if (S.phase === 'inject') { tmpColor.set(0x8ffbf0).lerp(COL_GOLD, 0.6); hot = 0.85; }
    else if (S.phase === 'title') hot = 0.3;
    else if (S.phase === 'aspirate') hot = 0.12;
    tmpColor.lerp(COL_HOT, hot);
    targetMats.forEach((m, i) => {
      m.color.copy(tmpColor);
      const pulseA = i === 0 ? 0.9 + 0.1 * Math.sin(time * 5.0) : 1;
      m.opacity = markerBaseAlpha[i] * S.targetAlpha * pulseA * (i === 2 ? 1 + hot * 0.5 : 1);
    });

    // Reticle.
    let retHot = 0;
    tmpColor.copy(COL_TEAL);
    if (S.phase === 'approach') {
      retHot = tInfo.inTol ? 1 : clamp(1 - (tInfo.dist - S.alignTol) / 0.9, 0, 1) * 0.35;
    } else if (S.phase === 'aspirate') {
      const spos = getSelectedSpermPos();
      if (spos) {
        const d = Math.hypot(S.needle.pos.x - spos.x, S.needle.pos.y - spos.y);
        retHot = d <= WORLD.aspTol ? 1 : clamp(1 - (d - WORLD.aspTol) / 0.9, 0, 1) * 0.35;
      }
    } else if (S.phase === 'inject') { retHot = 0.85; }
    else if (S.phase === 'title') { retHot = 0.45; }
    tmpColor.lerp(COL_HOT, retHot * 0.92);
    reticleMat.color.copy(tmpColor);
    reticleLineMat.color.copy(tmpColor);
    reticleGlowMat.color.copy(tmpColor);
    reticleGlowMat.opacity = 0.18 + retHot * 0.2;
    reticleGroup.visible = S.reticleVisible;
    reticleGroup.position.set(S.needle.pos.x, S.needle.pos.y, WORLD.reticleZ);
    reticleGroup.rotation.z += dt * (0.5 + retHot * 1.0);
    reticleGroup.scale.setScalar(1 + 0.06 * Math.sin(time * 5.0) + retHot * 0.15);
    tipGlowMat.color.copy(tmpColor);
    tipGlowMat.opacity = 0.44 + 0.1 * Math.sin(time * 4.5) + retHot * 0.22;

    // Aiming guide line.
    const ga = S.guideAlpha;
    guideLine.visible = ga > 0.012;
    if (guideLine.visible) {
      const attr = guideGeo.attributes.position;
      attr.setXYZ(0, S.needle.pos.x, S.needle.pos.y, 0.9);
      attr.setXYZ(1, target.x, target.y, WORLD.markerZ);
      attr.needsUpdate = true;
      guideMat.color.copy(tmpColor);
      guideMat.opacity = 0.24 * ga;
    }

    // Sperm hover ring (selection stage only).
    let hl = null;
    if (S.phase === 'select' && S.hoveredId) hl = sperms.find((sp) => sp.id === S.hoveredId && sp.group.visible);
    highlightGroup.visible = !!hl;
    if (hl) {
      highlightGroup.position.set(hl.group.position.x, hl.group.position.y, 0.8);
      highlightGroup.rotation.z += dt * 0.8;
      highlightGroup.scale.setScalar(1 + 0.055 * Math.sin(time * 6.0));
      highlightMat.color.set(0xffffff);
      highlightGlowMat.opacity = 0.24;
    }
  }

  function updateEffects(dt) {
    for (let i = bursts.length - 1; i >= 0; i--) {
      const b = bursts[i];
      b.life -= dt;
      if (b.life <= 0) {
        scene.remove(b.points);
        b.geo.dispose();
        b.mat.dispose();
        bursts.splice(i, 1);
        continue;
      }
      const f = Math.exp(-b.drag * dt);
      for (let j = 0; j < b.count; j++) {
        const o = j * 3;
        b.pos[o] += b.vel[o] * dt;
        b.pos[o + 1] += b.vel[o + 1] * dt;
        b.pos[o + 2] += b.vel[o + 2] * dt;
        b.vel[o] *= f; b.vel[o + 1] *= f; b.vel[o + 2] *= f;
      }
      b.geo.attributes.position.needsUpdate = true;
      b.mat.opacity = Math.pow(clamp(b.life / b.maxLife, 0, 1), 1.15);
    }
    for (let i = rings.length - 1; i >= 0; i--) {
      const r = rings[i];
      r.t += dt;
      if (r.t < 0) continue;
      const k = clamp(r.t / r.dur, 0, 1);
      r.mesh.visible = true;
      r.mesh.scale.setScalar(lerp(r.startR, r.endR, easeOutCubic(k)));
      r.mat.opacity = r.opacity * Math.pow(1 - k, 1.5);
      if (k >= 1) {
        scene.remove(r.mesh);
        r.mat.dispose();
        rings.splice(i, 1);
      }
    }
  }

  function updateCamera(dt) {
    const c = S.cam;
    let ox = Math.sin(S.time * 0.23) * 0.02;
    let oy = Math.cos(S.time * 0.19) * 0.016;
    if (c.shakeT > 0) {
      c.shakeT = Math.max(0, c.shakeT - dt);
      const amp = c.shakeMag * Math.min(1, c.shakeT * 4.0);
      ox += Math.sin(S.time * 97.0) * amp;
      oy += Math.sin(S.time * 83.0 + 1.2) * amp * 0.8;
    }
    camera.position.set(c.cx + ox, c.cy - 0.34 + oy, c.dist);
    camera.lookAt(c.cx + ox, c.cy + oy, 0);
  }

  function update(dt) {
    if (!(dt > 0)) return;
    S.time += dt;

    if (S.mode === 'title') {
      updateTitleNeedle(dt);
    } else {
      if (S.inject) updateInjection(dt);
      if (S.aspiration) updateAspiration(dt);
      if (S.needle.enabled) updateNeedleSteering(dt);
    }
    updateNeedleTransform();

    for (const sp of sperms) updateSperm(sp, dt);
    updateEnvironment(dt);
    updateEffects(dt);
    updateCamera(dt);
  }

  // ------------------------------------------------------------------------ API
  resize();

  const api = {
    onBump: null,
    setMode, loadCase, setPhase, setSelectedSperm, setHoveredSperm,
    getSpermScreenPositions, pointerToPlane, worldToScreen, getLabelAnchors,
    setNeedleTarget, nudgeNeedle, snapNeedle, getNeedlePos, getTargetInfo,
    getSelectedSpermPos, isSelectedSpermNear, aspirateSelected, beginInjection,
    getHoveredId: () => S.hoveredId,
    getSelectedId: () => S.selectedId,
    getPhase: () => S.phase,
    getInjectProgress: () => (S.inject ? Math.max(0, S.inject.progress) : 0),
    update,
    render: () => composer.render(),
    resize,
    _debug: () => ({
      mode: S.mode, phase: S.phase, needle: { x: S.needle.pos.x, y: S.needle.pos.y },
      target: getTargetPoint(), targetInfo: getTargetInfo(), sperm: sperms.map((sp) => ({ id: sp.id, state: sp.state, x: sp.pos.x, y: sp.pos.y })),
      cam: { ...S.cam },
    }),
  };
  return api;
}
