// GLSL shaders for the MICROFERT lab scene. All colours are tuned for ACES tone mapping.

export const NOISE_GLSL = /* glsl */ `
float hash13(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}
float noise3(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float n000 = hash13(i);
  float n100 = hash13(i + vec3(1.0, 0.0, 0.0));
  float n010 = hash13(i + vec3(0.0, 1.0, 0.0));
  float n110 = hash13(i + vec3(1.0, 1.0, 0.0));
  float n001 = hash13(i + vec3(0.0, 0.0, 1.0));
  float n101 = hash13(i + vec3(1.0, 0.0, 1.0));
  float n011 = hash13(i + vec3(0.0, 1.0, 1.0));
  float n111 = hash13(i + vec3(1.0, 1.0, 1.0));
  return mix(
    mix(mix(n000, n100, f.x), mix(n010, n110, f.x), f.y),
    mix(mix(n001, n101, f.x), mix(n011, n111, f.x), f.y),
    f.z
  );
}
float fbm3(vec3 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) {
    v += a * noise3(p);
    p = p * 2.03 + vec3(11.7, 3.1, 7.3);
    a *= 0.5;
  }
  return v;
}
`;

export const bgVert = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

export const bgFrag = /* glsl */ `
precision highp float;
uniform float uTime;
uniform vec2 uRes;
varying vec2 vUv;
${NOISE_GLSL}
float hash2(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}
float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash2(i), hash2(i + vec2(1.0, 0.0)), f.x), mix(hash2(i + vec2(0.0, 1.0)), hash2(i + vec2(1.0, 1.0)), f.x), f.y);
}
float fbm2(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 5; i++) { v += a * vnoise(p); p = p * 2.02 + vec2(5.2, 1.3); a *= 0.5; }
  return v;
}
void main() {
  float asp = uRes.x;
  vec2 uv = vUv;
  vec3 col = mix(vec3(0.005, 0.016, 0.024), vec3(0.010, 0.052, 0.066), smoothstep(0.0, 1.0, uv.y * 0.85 + 0.15));

  vec2 p = (uv - vec2(0.70, 0.34)) * vec2(asp, 1.0);
  float a = fbm2(p * 1.55 + vec2(uTime * 0.022, -uTime * 0.016));
  col += vec3(0.012, 0.16, 0.165) * smoothstep(0.40, 0.92, a) * 0.95;

  vec2 q = (uv - vec2(0.16, 0.74)) * vec2(asp, 1.0);
  float b = fbm2(q * 1.9 - vec2(uTime * 0.018, 0.0));
  col += vec3(0.19, 0.055, 0.042) * smoothstep(0.42, 0.93, b) * 0.9;

  vec2 r = (uv - vec2(0.86, 0.84)) * vec2(asp, 1.0);
  col += vec3(0.08, 0.045, 0.14) * smoothstep(0.45, 0.9, fbm2(r * 2.2 + uTime * 0.012)) * 0.55;

  // Out-of-focus bokeh specks.
  vec2 bp = uv * vec2(asp, 1.0) * 7.0 + vec2(uTime * 0.008, 0.0);
  float spot = pow(vnoise(bp), 9.0) + pow(vnoise(bp * 1.7 + 4.0), 14.0) * 0.7;
  col += vec3(0.22, 0.5, 0.5) * spot * 0.5;

  // Whisper-quiet instrument grid.
  vec2 gp = uv * vec2(asp, 1.0) * 34.0;
  float grid = smoothstep(0.965, 1.0, max(fract(gp.x), fract(gp.y)));
  col += vec3(0.12, 0.36, 0.38) * grid * 0.09;

  // Vignette + grain.
  vec2 vc = (uv - 0.5) * vec2(1.0, 1.0);
  col *= 1.0 - smoothstep(0.28, 0.9, length(vc * vec2(1.05, 1.15))) * 0.62;
  col += (hash2(gl_FragCoord.xy + fract(uTime) * 37.0) - 0.5) * 0.010;
  gl_FragColor = vec4(max(col, 0.0), 1.0);
}
`;

export const fluidVert = /* glsl */ `
varying vec2 vP;
varying vec2 vUv;
void main() {
  vP = position.xy;
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

export const fluidFrag = /* glsl */ `
precision highp float;
uniform float uTime;
uniform float uGlow;
uniform vec2 uEgg;
varying vec2 vP;
varying vec2 vUv;
${NOISE_GLSL}
void main() {
  float r = clamp(length(vP) / 5.25, 0.0, 1.0);
  vec3 col = mix(vec3(0.013, 0.082, 0.098), vec3(0.005, 0.026, 0.040), smoothstep(0.0, 1.0, r));

  vec2 p = vP * 0.52;
  float w1 = fbm3(vec3(p, uTime * 0.04));
  float w2 = fbm3(vec3(p * 1.55 + vec2(uTime * 0.03, -uTime * 0.025) + w1 * 1.3, uTime * 0.02));
  float caustic = smoothstep(0.50, 0.82, w2) * (0.5 + 0.5 * w1);
  col += vec3(0.025, 0.21, 0.23) * caustic * (0.5 + 0.5 * (1.0 - r));

  // Fine specks of culture medium.
  float specks = pow(noise3(vec3(vP * 7.0, uTime * 0.06)), 14.0);
  col += vec3(0.28, 0.75, 0.72) * specks * 0.55;

  // Warm bloom from the oocyte.
  float eg = exp(-length(vP - uEgg) * 1.25);
  col += vec3(0.52, 0.17, 0.11) * eg * 0.62 * uGlow;

  // Slow concentric ripples.
  float rings = 0.5 + 0.5 * sin(r * 40.0 - uTime * 1.05 + sin(atan(vP.y, vP.x) * 5.0) * 1.4);
  col += vec3(0.05, 0.17, 0.18) * pow(rings, 9.0) * 0.25 * smoothstep(0.12, 0.32, r) * (1.0 - smoothstep(0.86, 0.99, r));

  // Inner rim line.
  col += vec3(0.22, 0.75, 0.72) * smoothstep(0.955, 0.99, r) * (1.0 - smoothstep(0.99, 1.0, r)) * 0.55;

  float alpha = 0.93 * (1.0 - smoothstep(0.982, 1.0, r));
  gl_FragColor = vec4(col, alpha);
}
`;

export const zonaVert = /* glsl */ `
uniform float uTime;
uniform float uWobble;
varying vec3 vN;
varying vec3 vView;
varying vec3 vPos;
void main() {
  float breath = sin(uTime * 1.35 + position.y * 1.8 + position.x * 0.9);
  float jiggle = uWobble * 0.05 * sin(position.y * 5.0 + uTime * 14.0);
  vec3 pos = position + normal * (0.018 * breath + jiggle);
  vec4 mv = modelViewMatrix * vec4(pos, 1.0);
  vN = normalize(normalMatrix * normal);
  vView = normalize(-mv.xyz);
  vPos = position;
  gl_Position = projectionMatrix * mv;
}
`;

export const zonaFrag = /* glsl */ `
precision highp float;
uniform float uTime;
uniform float uOpacity;
uniform float uSuccess;
uniform float uFail;
uniform float uFlash;
varying vec3 vN;
varying vec3 vView;
varying vec3 vPos;
${NOISE_GLSL}
void main() {
  vec3 n = normalize(vN);
  float fres = pow(1.0 - abs(dot(n, normalize(vView))), 2.1);
  float nz = fbm3(vPos * 2.3 + vec3(0.0, uTime * 0.11, uTime * 0.08));
  float bubbles = smoothstep(0.60, 0.76, nz);
  float fine = fbm3(vPos * 6.5 + vec3(uTime * 0.06, 0.0, -uTime * 0.05));

  vec3 warm = vec3(1.0, 0.30, 0.20);
  vec3 mint = vec3(0.32, 0.95, 0.86);
  vec3 base = mix(warm, mint, smoothstep(0.38, 0.86, nz) * 0.30);
  base = mix(base, vec3(1.0, 0.68, 0.28), uSuccess * 0.42);
  base = mix(base, vec3(0.32, 0.38, 0.42), uFail * 0.62);

  float shimmer = 0.5 + 0.5 * sin(uTime * 1.6 + vPos.y * 3.2 + vPos.x * 2.1);
  float alpha = (0.085 + fres * 0.44 + bubbles * 0.10 + fine * 0.05 + shimmer * 0.022) * uOpacity;
  alpha += uFlash * 0.10;

  vec3 col = base * (0.48 + fres * 0.95 + bubbles * 0.6 + fine * 0.18);
  col += vec3(0.35, 0.95, 0.9) * fres * 0.22;
  col += vec3(1.0, 0.75, 0.45) * uFlash * fres * 0.5;
  gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.94));
}
`;

export const ooplasmVert = /* glsl */ `
uniform float uTime;
uniform float uWobble;
varying vec3 vN;
varying vec3 vView;
varying vec3 vObj;
void main() {
  float breath = sin(uTime * 1.6 + position.y * 2.2 + position.x * 0.7);
  float jiggle = uWobble * 0.085 * sin(position.y * 6.5 + uTime * 15.0);
  vec3 pos = position + normal * (0.016 * breath + jiggle);
  vec4 mv = modelViewMatrix * vec4(pos, 1.0);
  vN = normalize(normalMatrix * normal);
  vView = normalize(-mv.xyz);
  vObj = position;
  gl_Position = projectionMatrix * mv;
}
`;

export const ooplasmFrag = /* glsl */ `
precision highp float;
uniform float uTime;
uniform float uFlash;
uniform float uSuccess;
uniform float uFail;
varying vec3 vN;
varying vec3 vView;
varying vec3 vObj;
${NOISE_GLSL}
void main() {
  vec3 p = vObj;
  float n1 = fbm3(p * 2.5 + vec3(uTime * 0.15, uTime * 0.10, -uTime * 0.08));
  float n2 = fbm3(p * 5.0 + vec3(-uTime * 0.12, uTime * 0.17, uTime * 0.06) + n1 * 1.35);
  float swirl = smoothstep(0.28, 0.72, n1 * 0.68 + n2 * 0.42);

  vec3 deep = vec3(0.42, 0.035, 0.055);
  vec3 coral = vec3(1.0, 0.26, 0.16);
  vec3 peach = vec3(1.0, 0.60, 0.34);
  vec3 col = mix(deep, coral, normalize(swirl + 0.22));
  col = mix(col, peach, smoothstep(0.56, 0.90, n2) * 0.58);

  // Soft pseudo-nucleus and a brighter nucleolus.
  float d1 = length(p - vec3(-0.14, 0.08, 0.90));
  col = mix(col, vec3(1.0, 0.80, 0.68), exp(-d1 * d1 * 7.0) * 0.58);
  float d2 = length(p - vec3(0.20, -0.12, 0.95));
  col = mix(col, vec3(1.0, 0.90, 0.80), exp(-d2 * d2 * 20.0) * 0.45);

  // Cytoplasmic granules.
  float gran = smoothstep(0.66, 0.80, noise3(p * 21.0 + vec3(uTime * 0.15)));
  col += vec3(1.0, 0.58, 0.42) * gran * 0.17;

  vec3 n = normalize(vN);
  vec3 v = normalize(vView);
  vec3 L = normalize(vec3(-0.45, 0.60, 0.72));
  float diff = max(dot(n, L), 0.0);
  float spec = pow(max(dot(reflect(-L, n), v), 0.0), 34.0);
  float fres = pow(1.0 - max(dot(n, v), 0.0), 2.3);

  col *= 0.46 + 0.74 * diff;
  col += vec3(1.0, 0.76, 0.55) * spec * 0.55;
  col += vec3(0.26, 0.82, 0.78) * fres * 0.36;
  col += vec3(1.0, 0.56, 0.30) * uFlash * (0.55 + 0.55 * n2);
  col = mix(col, vec3(1.0, 0.64, 0.32), uSuccess * 0.22);
  col = mix(col, vec3(0.42, 0.36, 0.33), uFail * 0.58);
  gl_FragColor = vec4(col, 1.0);
}
`;
