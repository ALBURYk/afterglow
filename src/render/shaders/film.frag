// Film: faded colors, gate weave, vignette, drifting light leak, dust, scratches and grain.

void main() {
  vec2 uv = vUv;
  setupFrame(uv);
  vec4 r = photoRect();

  // gate weave at 12 fps
  float t12 = floor(uTime * 12.0);
  vec2 weave = (vec2(hash11(t12), hash11(t12 + 3.3)) - 0.5) * (0.0015 + 0.003 * uMotion);
  vec2 l = localUv(uv + weave, r);

  // rounded film frame
  vec2 d = (abs(l - 0.5) - 0.5) * vec2(FRAME_ASP * (r.z - r.x), r.w - r.y);
  float corner = length(max(d + 0.012, 0.0)) - 0.012;
  float inside = 1.0 - smoothstep(-0.002, 0.002, corner);

  vec3 c = src(l);
  // halation: red glow around highlights
  vec3 hal = vec3(0.0);
  for (int k = 0; k < 5; k++) {
    float a = float(k) * 1.2566;
    hal += max(src(l + vec2(cos(a), sin(a)) * 0.012) - 0.6, 0.0);
  }
  c += hal / 5.0 * vec3(0.9, 0.35, 0.2);

  // fade: lifted blacks, softened highlights, tint from the day's palette
  vec3 tint = mix(uC2, vec3(0.95, 0.85, 0.7), 0.5);
  c = c * 0.82 + 0.1 * tint;
  c = saturateColor(c, uSat);
  c = mix(c, c * tint * 1.3, 0.18);

  // light leak drifting from a corner
  vec2 lp = vec2(0.1 + 0.25 * sin(uTime * 0.11 + uSeed), 0.85 + 0.1 * cos(uTime * 0.07));
  float leak = smoothstep(0.75, 0.0, length((uv - lp) * vec2(1.0, 1.4))) * (0.35 + 0.25 * fbm(uv * 3.0 + uTime * 0.05));
  c = 1.0 - (1.0 - c) * (1.0 - leak * vec3(1.0, 0.45, 0.18)); // screen

  // dust & a scratch
  float dust = step(0.9985, hash12(floor(uv * uRes / 2.0) + t12 * 17.0));
  c = mix(c, vec3(0.08), dust * 0.8);
  float sx = hash11(floor(uTime * 6.0));
  float scratch = step(0.62, hash11(floor(uTime * 6.0) + 9.0)) * (1.0 - smoothstep(0.0, 0.0012, abs(uv.x - sx)));
  c += scratch * 0.25;

  c *= vignette(l, 0.65);
  c *= 1.0 + uPulse * 0.05;

  vec3 frameBg = uC0 * (0.94 + 0.06 * fbm(uv * 12.0));
  // grain lives on the film, the paper around it stays calm
  vec3 col = mix(mix(frameBg, applyGrain(frameBg, uv), 0.3), applyGrain(c, uv), inside);
  col = particles(col, uv);
  gl_FragColor = vec4(col, 1.0);
}
