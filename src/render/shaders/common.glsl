// Shared uniforms & helpers. Prepended to every mode shader by engine.ts.
precision highp float;
varying vec2 vUv;

uniform vec2 uRes;        // canvas px
uniform float uTime;      // seconds since open
uniform float uBeat;      // beat phase 0..1
uniform float uBeatIdx;   // beat counter
uniform float uPulse;     // beat envelope * motionAmp, 0..1
uniform float uMix;       // transition progress 0..1
uniform float uTrans;     // 0 crossfade, 1 dissolve, 2 cut, 3 wipe, 4 bounce
uniform float uFrame;     // current frame index
uniform float uProg;      // progress inside current frame 0..1
uniform sampler2D uTex0;
uniform sampler2D uTex1;
uniform float uAsp0;      // image aspect w/h
uniform float uAsp1;
uniform vec3 uCrop0;      // offset.xy, zoom
uniform vec3 uCrop1;
uniform vec3 uC0;         // background
uniform vec3 uC1;
uniform vec3 uC2;
uniform vec3 uC3;
uniform vec3 uC4;         // ink
uniform vec3 uS0;         // palette sorted dark → light
uniform vec3 uS1;
uniform vec3 uS2;
uniform vec3 uS3;
uniform vec3 uS4;
uniform float uGrain;
uniform float uGrainType; // 0 none, 1 fine, 2 film16, 3 film35, 4 paper
uniform float uBlur;
uniform float uMotion;
uniform float uAir;
uniform float uSat;
uniform float uSeed;
uniform float uLite;      // 1 on phones: cheaper filters
uniform float uParticles; // 0 none, 1 snow, 2 leaves, 3 petals, 4 motes, 5 fireflies (Pro)

const float FRAME_ASP = 0.8; // 4:5

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
float hash11(float x) { return hash12(vec2(x, x * 1.618 + uSeed)); }

float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash12(i), hash12(i + vec2(1, 0)), u.x), mix(hash12(i + vec2(0, 1)), hash12(i + vec2(1, 1)), u.x), u.y);
}
float fbm(vec2 p) {
  float s = 0.0, a = 0.5;
  for (int i = 0; i < 4; i++) { s += a * noise(p); p = p * 2.03 + 17.1; a *= 0.5; }
  return s;
}
mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }

float luma(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
vec3 saturateColor(vec3 c, float s) { return mix(vec3(luma(c)), c, s); }

// photo area inside the constant 4:5 frame: margins grow with airiness; top/bottom bands keep date & caption
vec4 photoRect() {
  float m = 0.035 + uAir * 0.42;
  return vec4(m, m * 0.7 + 0.13, 1.0 - m, 1.0 - m * 0.7 - 0.12);
}
vec2 localUv(vec2 uv, vec4 r) { return (uv - r.xy) / (r.zw - r.xy); }
float rectAsp(vec4 r) { return (r.z - r.x) * FRAME_ASP / (r.w - r.y); }

vec2 coverUv(vec2 l, float ra, float ia, vec3 crop) {
  vec2 p = l - 0.5;
  if (ia > ra) p.x *= ra / ia; else p.y *= ia / ra;
  p /= crop.z;
  p += crop.xy;
  return clamp(p + 0.5, 0.001, 0.999);
}

// which frame each pixel shows during a transition (0 → A, 1 → B)
float gMask = 0.0;
float gRectAsp = 1.0;
float gZoom = 1.0;

float transitionMask(vec2 uv) {
  float m = uMix;
  if (uTrans < 0.5) return smoothstep(0.0, 1.0, m);
  if (uTrans < 1.5) { float n = fbm(uv * 6.0 + uSeed); return smoothstep(n - 0.08, n + 0.08, m * 1.2 - 0.1); }
  if (uTrans < 2.5) return step(0.5, m);
  if (uTrans < 3.5) return smoothstep(uv.x - 0.04, uv.x + 0.04, m * 1.1 - 0.05);
  return step(0.35, m);
}

vec3 src(vec2 l) {
  vec3 a = vec3(0.0), b = vec3(0.0);
  vec3 c0 = vec3(uCrop0.xy, uCrop0.z * gZoom);
  vec3 c1 = vec3(uCrop1.xy, uCrop1.z * gZoom);
  if (gMask < 0.999) a = texture2D(uTex0, coverUv(l, gRectAsp, uAsp0, c0)).rgb;
  if (gMask > 0.001) b = texture2D(uTex1, coverUv(l, gRectAsp, uAsp1, c1)).rgb;
  return mix(a, b, gMask);
}

// call once at the top of main()
void setupFrame(vec2 uv) {
  vec4 r = photoRect();
  gRectAsp = rectAsp(r);
  gMask = transitionMask(uv);
  // slow Ken Burns inside each frame, stronger with motion
  gZoom = 1.0 + uMotion * 0.06 * uProg;
}

vec3 paperTexture(vec2 uv, vec3 base) {
  float f = fbm(uv * vec2(uRes.x / 140.0, uRes.y / 140.0));
  float fib = noise(uv * vec2(900.0, 60.0) + uSeed);
  return base * (0.965 + 0.05 * f + 0.015 * fib);
}

vec3 applyGrain(vec3 c, vec2 uv) {
  if (uGrainType < 0.5 || uGrain <= 0.0) return c;
  float size = uGrainType < 1.5 ? 1.0 : (uGrainType < 2.5 ? 2.4 : (uGrainType < 3.5 ? 1.6 : 1.0));
  vec2 px = floor(uv * uRes / size);
  if (uGrainType > 3.5) {
    float p = fbm(uv * uRes / 90.0) - 0.5 + (hash12(px) - 0.5) * 0.4;
    return c * (1.0 + p * uGrain * 0.5);
  }
  float t = floor(uTime * 24.0);
  float g = hash12(px + t * vec2(91.7, 37.3)) - 0.5;
  // film grain is stronger in midtones
  float w = 1.0 - abs(luma(c) - 0.5) * 1.2;
  return c + g * uGrain * 0.24 * w;
}

float vignette(vec2 uv, float k) {
  vec2 d = (uv - 0.5) * vec2(FRAME_ASP, 1.0);
  return 1.0 - k * smoothstep(0.25, 0.8, length(d) * 1.25);
}

// ---------- Pro: season & mood effects ----------
// 1 snow, 2 leaves, 3 petals, 4 motes, 5 fireflies, 6 rain, 7 stars, 8 confetti, 9 bokeh, 10 sun rays
vec3 sunRays(vec3 c, vec2 uv) {
  vec2 src = vec2(-0.15, 1.15);
  vec2 d = (uv - src) * vec2(FRAME_ASP, 1.0);
  float ang = atan(d.y, d.x);
  float rays = pow(0.5 + 0.5 * sin(ang * 13.0 + uTime * 0.15 + noise(vec2(ang * 4.0, uTime * 0.1)) * 2.0), 5.0);
  float fall = smoothstep(1.35, 0.0, length(d));
  vec3 warm = vec3(1.0, 0.86, 0.6);
  return 1.0 - (1.0 - c) * (1.0 - warm * rays * fall * 0.32);
}

vec3 bokeh(vec3 c, vec2 uv) {
  vec2 p = uv * vec2(FRAME_ASP, 1.0);
  for (int layer = 0; layer < 2; layer++) {
    float fl = float(layer);
    vec2 q = p * (3.0 + fl * 2.0) + vec2(uTime * 0.02 * (fl + 1.0), uTime * 0.01);
    vec2 cell = floor(q);
    vec2 f = fract(q) - 0.5;
    float h = hash12(cell + fl * 17.0 + uSeed);
    if (h > 0.6) continue;
    vec2 o = (vec2(hash12(cell + 2.3), hash12(cell + 5.9)) - 0.5) * 0.5;
    float r = 0.18 + 0.14 * h;
    float dd = length(f - o);
    float disc = smoothstep(r, r - 0.04, dd) * (0.55 + 0.45 * smoothstep(r - 0.06, r, dd)); // brighter rim, like a lens
    vec3 tint = mix(vec3(1.0, 0.78, 0.45), mix(uC1, uC3, h), 0.45);
    c += tint * disc * (0.16 + 0.08 * sin(uTime * 0.7 + h * 30.0));
  }
  return c;
}

vec3 particles(vec3 c, vec2 uv) {
  if (uParticles < 0.5) return c;
  if (uParticles > 9.5) return sunRays(c, uv);
  if (uParticles > 8.5) return bokeh(c, uv);
  vec2 p = uv * vec2(FRAME_ASP, 1.0);
  for (int layer = 0; layer < 3; layer++) {
    float fl = float(layer);
    float scale = 7.0 + fl * 5.0;            // far layers: smaller, denser, slower
    float speed = (0.05 + 0.03 * fl) * (0.6 + uMotion);
    vec2 q = p * scale;
    float fall = uTime * speed * scale;
    if (uParticles < 1.5) q.y += fall;                         // snow falls
    else if (uParticles < 2.5) q.y += fall * 1.3;              // leaves fall faster
    else if (uParticles < 3.5) { q.y += fall * 0.8; q.x -= fall * 0.4; } // petals drift
    else if (uParticles < 5.5) q.y -= fall * 0.25;             // motes & fireflies float up
    else if (uParticles < 6.5) { q.y += fall * 4.0; q.x += fall * 0.6; } // rain, slanted
    else if (uParticles < 7.5) q += 0.0;                       // stars stay
    else q.y += fall * 1.1;                                    // confetti
    vec2 cell = floor(q);
    vec2 f = fract(q) - 0.5;
    float h = hash12(cell + fl * 31.0 + uSeed);
    float density = uParticles > 5.5 && uParticles < 6.5 ? 0.8 : 0.55; // rain is dense
    if (h > density - fl * 0.08) continue;
    vec2 o = (vec2(hash12(cell + 7.1), hash12(cell + 3.7)) - 0.5) * 0.6;
    if (uParticles < 5.5 || uParticles > 7.5) o.x += sin(uTime * (0.8 + h) + h * 20.0) * 0.18; // sway
    vec2 d = f - o;
    float a = 0.0;
    vec3 col = vec3(1.0);
    bool add = false;
    if (uParticles < 1.5) {                                    // snow: soft round flakes
      a = smoothstep(0.09 - fl * 0.02, 0.0, length(d));
      col = vec3(0.97, 0.98, 1.0);
    } else if (uParticles < 2.5) {                             // leaves: tumbling ellipses in the palette
      d = rot(uTime * (1.0 + h) + h * 6.0) * d;
      a = smoothstep(0.02, 0.0, length(d / vec2(0.11, 0.05)) - 1.0 + 0.02);
      col = mix(uC1, uC2, h);
    } else if (uParticles < 3.5) {                             // petals: pale pink ovals
      d = rot(h * 6.28 + uTime * 0.6) * d;
      a = smoothstep(0.02, 0.0, length(d / vec2(0.07, 0.045)) - 1.0 + 0.02);
      col = mix(vec3(1.0, 0.86, 0.9), uC3, 0.2);
    } else if (uParticles < 4.5) {                             // motes: warm dust in the light
      a = smoothstep(0.05, 0.0, length(d)) * 0.6;
      col = vec3(1.0, 0.92, 0.75);
    } else if (uParticles < 5.5) {                             // fireflies: blinking warm glow
      float blink = 0.5 + 0.5 * sin(uTime * (1.5 + h * 2.0) + h * 40.0);
      a = (smoothstep(0.16, 0.0, length(d)) * 0.5 + smoothstep(0.04, 0.0, length(d))) * blink;
      col = vec3(1.0, 0.85, 0.45);
      add = true;
    } else if (uParticles < 6.5) {                             // rain: thin slanted streaks
      vec2 r = rot(-0.15) * d;
      a = smoothstep(0.012, 0.0, abs(r.x)) * smoothstep(0.4, 0.0, abs(r.y)) * 0.45;
      col = vec3(0.82, 0.88, 0.95);
    } else if (uParticles < 7.5) {                             // stars: tiny twinkling points
      float tw = 0.45 + 0.55 * pow(0.5 + 0.5 * sin(uTime * (1.0 + h * 3.0) + h * 50.0), 3.0);
      a = (smoothstep(0.035, 0.0, length(d)) + smoothstep(0.12, 0.0, length(d)) * 0.25) * tw;
      col = vec3(1.0, 0.97, 0.9);
      add = true;
    } else {                                                   // confetti: tumbling paper bits in the palette
      d = rot(uTime * (2.0 + h * 3.0) + h * 6.0) * d;
      float flip = abs(sin(uTime * (3.0 + h * 2.0) + h * 9.0)); // spinning in 3D
      a = step(abs(d.x), 0.07 * flip + 0.01) * step(abs(d.y), 0.03);
      col = h < 0.15 ? uC1 : h < 0.3 ? uC2 : h < 0.45 ? uC3 : vec3(1.0, 0.85, 0.3);
    }
    a *= 0.85 - fl * 0.2;
    c = add ? c + col * a * 0.8 : mix(c, col, clamp(a, 0.0, 1.0));
  }
  return c;
}
