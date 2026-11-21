// Matisse-like collage: photo cut-outs with paper borders and shadows, flat organic shapes, bounce on the beat.

// organic cut-out (leaf / blob) as polar-noise shape
float blob(vec2 p, float r, float s) {
  float a = atan(p.y, p.x);
  float rr = r * (0.75 + 0.25 * sin(a * 3.0 + s) + 0.12 * sin(a * 7.0 + s * 2.0) + 0.06 * (noise(vec2(a * 3.0, s)) - 0.5));
  return length(p) - rr;
}

vec3 pickColor(float h) { return h < 0.33 ? uC1 : h < 0.66 ? uC2 : uC3; }

void main() {
  vec2 uv = vUv;
  setupFrame(uv);
  vec4 r = photoRect();
  vec2 p = (uv - 0.5) * vec2(FRAME_ASP, 1.0);
  float bounce = uPulse;

  vec3 col = paperTexture(uv, uC0);

  // background cut-outs
  for (int i = 0; i < 5; i++) {
    float fi = float(i);
    vec2 c = (vec2(hash11(fi * 3.7), hash11(fi * 9.1)) - 0.5) * vec2(FRAME_ASP, 1.0) * 1.05;
    float s = 0.12 + 0.12 * hash11(fi + 2.0);
    vec2 q = rot(uTime * 0.12 * (hash11(fi) - 0.5) + fi) * (p - c) / (1.0 + bounce * 0.06 * mod(fi, 2.0));
    float d = blob(q, s, fi * 4.0 + uSeed);
    col = mix(col, pickColor(hash11(fi + 5.0)), 1.0 - smoothstep(0.0, 1.5 / uRes.y, d));
  }

  // three photo pieces cut from the same frame, each showing a part of it
  vec2 rc = (r.xy + r.zw) * 0.5;
  vec2 rs = (r.zw - r.xy);
  for (int i = 0; i < 3; i++) {
    float fi = float(i);
    float h = hash11(fi * 5.1 + uFrame * 0.0);
    vec2 off = vec2((fi - 1.0) * 0.06, (fi - 1.0) * -0.05) + (vec2(hash11(fi + 1.3), hash11(fi + 4.4)) - 0.5) * 0.06;
    float ang = (h - 0.5) * 0.22;
    vec2 size = rs * vec2(0.62 - fi * 0.08, 0.5 - fi * 0.05);
    float jump = (mod(uBeatIdx + fi, 3.0) < 0.5 ? bounce : 0.0) * 0.02;
    vec2 center = rc + vec2(off.x, off.y + jump) + vec2((fi - 1.0) * 0.12, (1.0 - fi) * 0.11);
    vec2 q = rot(ang) * ((uv - center) * vec2(FRAME_ASP, 1.0)) / (size * vec2(FRAME_ASP, 1.0));

    // jagged scissor edge
    float edge = (noise(q * 18.0 + fi * 10.0) - 0.5) * 0.012;
    vec2 aq = abs(q) - 0.5;
    float d = max(aq.x, aq.y) + edge;

    // drop shadow
    vec2 qs = rot(ang) * ((uv - center + vec2(-0.008, 0.012)) * vec2(FRAME_ASP, 1.0)) / (size * vec2(FRAME_ASP, 1.0));
    vec2 aqs = abs(qs) - 0.5;
    float sh = 1.0 - smoothstep(-0.02, 0.06, max(aqs.x, aqs.y));
    col *= 1.0 - sh * 0.25;

    float border = 1.0 - smoothstep(0.0, 0.004, d);
    float inner = 1.0 - smoothstep(0.0, 0.004, d + 0.035);
    // each piece maps to a different part of the photo
    vec2 l = vec2(0.5) + q * vec2(0.62 - fi * 0.08, 0.5 - fi * 0.05) * 1.25 + (vec2(hash11(fi + 7.0), hash11(fi + 8.0)) - 0.5) * 0.3;
    vec3 ph = saturateColor(src(clamp(l, 0.0, 1.0)), uSat);
    col = mix(col, vec3(0.98, 0.97, 0.94), border);
    col = mix(col, ph, inner);
  }

  // a couple of small cut-outs on top
  for (int i = 0; i < 2; i++) {
    float fi = float(i) + 11.0;
    vec2 c = (vec2(hash11(fi * 2.3), hash11(fi * 6.7)) - 0.5) * vec2(FRAME_ASP, 1.0) * 0.8;
    vec2 q = rot(uTime * 0.3 + fi) * (p - c) / (1.0 + bounce * 0.12);
    float d = blob(q, 0.045, fi);
    col = mix(col, uC4, 1.0 - smoothstep(0.0, 1.5 / uRes.y, d));
  }

  col = applyGrain(col, uv);
  col = particles(col, uv);
  gl_FragColor = vec4(col, 1.0);
}
