// Zen: lots of empty paper, a small quiet photo, one ink brush stroke drawn slowly.

float brush(vec2 p, float reveal) {
  // stroke along x with a gentle wave, pressure swells in the middle, dry-brush striations
  float x0 = -0.32, x1 = 0.34;
  float t = clamp((p.x - x0) / (x1 - x0), 0.0, 1.0);
  if (p.x < x0 || p.x > x0 + (x1 - x0) * reveal) return 0.0;
  float y = 0.03 * sin(t * 3.4 + uSeed) + 0.015 * sin(t * 9.0 + uSeed * 2.0);
  float w = 0.004 + 0.016 * pow(sin(3.14159 * pow(t, 0.8)), 0.7);
  float d = abs(p.y - y) - w;
  float ink = 1.0 - smoothstep(0.0, 0.0025, d);
  float dry = smoothstep(0.3, 0.6, noise(vec2(t * 25.0, (p.y - y) / w * 5.0) + uSeed));
  ink *= mix(1.0, dry, smoothstep(0.55, 1.0, t)); // the brush runs dry at the end
  return ink;
}

void main() {
  vec2 uv = vUv;
  setupFrame(uv);
  vec4 r = photoRect();

  // very slow breath, on half beats
  vec2 l = localUv(0.5 + (uv - 0.5) * (1.0 - uPulse * 0.002), r);

  vec3 paper = paperTexture(uv, uC0);
  vec3 col = paper;

  vec2 dd = min(l, 1.0 - l);
  float inside = smoothstep(0.0, 0.012, min(dd.x, dd.y));
  if (inside > 0.0) {
    vec3 c = saturateColor(src(l), uSat);
    c = mix(c, paper, 0.12); // printed on the same paper
    col = mix(paper, c, inside);
  }

  // one ink line under the photo, revealed over the first seconds
  vec2 p = (uv - vec2(0.5, r.y - 0.1)) * vec2(FRAME_ASP, 1.0);
  float reveal = smoothstep(0.5, 7.0, uTime);
  col = mix(col, uC4, brush(p, reveal) * 0.92);

  col = applyGrain(col, uv);
  col = particles(col, uv);
  gl_FragColor = vec4(col, 1.0);
}
