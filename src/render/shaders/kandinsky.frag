// Kandinsky: posterized photo mapped to the palette, hard grid, geometric shapes that jump on the beat.

vec3 posterize(vec3 c) {
  float y = luma(c);
  float q = floor(y * 4.0 + 0.5) / 4.0;
  vec3 m = q < 0.13 ? uS0 : q < 0.38 ? uS1 : q < 0.63 ? uS2 : q < 0.88 ? uS3 : uS4;
  return mix(m, c, 0.22);
}

float sdCircle(vec2 p, float r) { return length(p) - r; }
float sdBox(vec2 p, vec2 b) { vec2 d = abs(p) - b; return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0); }
float sdTri(vec2 p, float r) {
  const float k = 1.7320508;
  p.x = abs(p.x) - r; p.y = p.y + r / k;
  if (p.x + k * p.y > 0.0) p = vec2(p.x - k * p.y, -k * p.x - p.y) / 2.0;
  p.x -= clamp(p.x, -2.0 * r, 0.0);
  return -length(p) * sign(p.y);
}
float sdSeg(vec2 p, vec2 a, vec2 b) { vec2 pa = p - a, ba = b - a; float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0); return length(pa - ba * h); }

vec3 pick(float h) { return h < 0.25 ? uC1 : h < 0.5 ? uC2 : h < 0.75 ? uC3 : uC4; }

void main() {
  vec2 uv = vUv;
  setupFrame(uv);
  vec4 r = photoRect();

  // hard jolt on the beat
  vec2 jolt = (vec2(hash11(uBeatIdx), hash11(uBeatIdx + 7.0)) - 0.5) * uPulse * 0.012;
  vec2 l = localUv(uv + jolt, r);
  vec3 col = uC0;

  bool inRect = all(greaterThanEqual(l, vec2(0.0))) && all(lessThanEqual(l, vec2(1.0)));
  if (inRect) col = saturateColor(posterize(src(l)), uSat);

  // grid
  vec2 g = abs(fract(uv * vec2(6.0, 7.5)) - 0.5);
  float grid = 1.0 - smoothstep(0.0, 0.006, min(g.x, g.y) - 0.494);
  col = mix(col, uC4, grid * 0.18);

  // shapes re-composed every 2 beats
  vec2 p = (uv - 0.5) * vec2(FRAME_ASP, 1.0);
  float k = floor(uBeatIdx / 2.0) + uFrame * 13.0;
  for (int i = 0; i < 7; i++) {
    float fi = float(i);
    float h1 = hash11(k * 3.1 + fi * 11.7);
    float h2 = hash11(k * 5.3 + fi * 3.9);
    float h3 = hash11(k * 1.7 + fi * 7.1);
    vec2 c = (vec2(h1, h2) - 0.5) * vec2(FRAME_ASP * 0.95, 0.95);
    vec2 q = rot(h3 * 6.28 + uTime * 0.2 * uMotion) * (p - c);
    float size = 0.03 + h3 * 0.11;
    float d;
    float kind = hash11(k + fi * 17.0);
    if (kind < 0.3) d = abs(sdCircle(q, size)) - 0.004 - 0.006 * h1;       // ring
    else if (kind < 0.5) d = sdCircle(q, size * 0.6);                       // dot
    else if (kind < 0.7) d = sdTri(q, size);                                 // triangle
    else if (kind < 0.85) d = sdBox(q, vec2(size, size * 0.18));             // bar
    else d = sdSeg(p, c - vec2(0.6, 0.3) * h2, c + vec2(0.6, 0.35) * h1) - 0.0025; // long line
    float a = 1.0 - smoothstep(0.0, 1.5 / uRes.y, d);
    col = mix(col, pick(hash11(fi + k * 0.37)), a * 0.88);
  }

  col *= vignette(uv, 0.25);
  col = applyGrain(col, uv);
  col = particles(col, uv);
  gl_FragColor = vec4(col, 1.0);
}
