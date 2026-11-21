// Monet: Kuwahara paint + strokes along the image gradient + warm bloom + soft, dissolving edges.

vec3 kuwahara(vec2 l, vec2 px) {
  vec3 m[4];
  vec3 s[4];
  for (int k = 0; k < 4; k++) { m[k] = vec3(0.0); s[k] = vec3(0.0); }
  // 4 overlapping quadrants, 3x3 taps each
  float taps = uLite > 0.5 ? 4.0 : 9.0;
  for (int j = 0; j <= 2; j++) {
    if (uLite > 0.5 && j == 2) break;
    for (int i = 0; i <= 2; i++) {
      if (uLite > 0.5 && i == 2) break;
      vec2 o = vec2(float(i), float(j)) * px;
      vec3 c0 = src(l + vec2(-o.x, -o.y));
      vec3 c1 = src(l + vec2( o.x, -o.y));
      vec3 c2 = src(l + vec2(-o.x,  o.y));
      vec3 c3 = src(l + vec2( o.x,  o.y));
      m[0] += c0; s[0] += c0 * c0;
      m[1] += c1; s[1] += c1 * c1;
      m[2] += c2; s[2] += c2 * c2;
      m[3] += c3; s[3] += c3 * c3;
    }
  }
  vec3 best = vec3(0.0);
  float minV = 1e9;
  for (int k = 0; k < 4; k++) {
    vec3 mean = m[k] / taps;
    vec3 v = abs(s[k] / taps - mean * mean);
    float vs = v.r + v.g + v.b;
    if (vs < minV) { minV = vs; best = mean; }
  }
  return best;
}

void main() {
  vec2 uv = vUv;
  setupFrame(uv);
  vec4 r = photoRect();

  // gentle breathing on the beat
  uv = 0.5 + (uv - 0.5) * (1.0 - uPulse * 0.006);
  vec2 l = localUv(uv, r);
  vec2 px = 1.0 / (uRes * (r.zw - r.xy));

  // stroke direction: perpendicular to the luminance gradient, bent by a slow noise field
  float e = 3.0;
  float gx = luma(src(l + vec2(px.x * e, 0.0))) - luma(src(l - vec2(px.x * e, 0.0)));
  float gy = luma(src(l + vec2(0.0, px.y * e))) - luma(src(l - vec2(0.0, px.y * e)));
  float field = fbm(l * 2.5 + uSeed + uTime * 0.015 * (0.3 + uMotion)) * 6.2831;
  vec2 grad = vec2(gx, gy);
  vec2 dir = length(grad) > 0.004 ? normalize(vec2(-grad.y, grad.x)) : vec2(cos(field), sin(field));
  dir = normalize(mix(dir, vec2(cos(field), sin(field)), 0.35));

  // elongated stroke noise along dir
  vec2 q = mat2(dir.x, -dir.y, dir.y, dir.x) * (l * uRes / 6.0);
  float stroke = noise(q * vec2(0.18, 1.1) + uSeed);
  vec2 lw = l + dir * (stroke - 0.5) * px * (10.0 + 18.0 * uBlur);

  vec3 col = kuwahara(lw, px * (2.2 + 2.6 * uBlur));
  col = mix(col, src(lw), 0.15);   // keep a trace of the photo's own detail
  col *= 0.96 + 0.08 * stroke;     // visible strokes, never muddy
  // light over form: lift shadows into pastel, wash with daylight
  col = mix(col, vec3(1.0), 0.10 + 0.12 * uBlur);
  col = pow(col, vec3(0.82));

  // warm bloom from highlights
  vec3 bloom = vec3(0.0);
  for (int k = 0; k < 6; k++) {
    float a = float(k) * 1.0472 + uSeed;
    vec3 c = src(l + vec2(cos(a), sin(a)) * 0.05);
    bloom += max(c - 0.55, 0.0);
  }
  vec3 warm = mix(uC1, vec3(1.0, 0.86, 0.62), 0.55);
  col += bloom / 6.0 * warm * (0.9 + uPulse * 0.6);

  col = saturateColor(col, uSat);
  col = mix(col, col * mix(vec3(1.0), uC2 * 1.4, 0.18), 0.5); // tint toward the day's palette

  // soft, painterly edge dissolving into paper
  vec2 d = min(l, 1.0 - l) * vec2(FRAME_ASP * (r.z - r.x), r.w - r.y) / FRAME_ASP;
  float edgeNoise = fbm(uv * 4.0 + uSeed) * 0.045 + stroke * 0.012;
  float inside = smoothstep(-0.01, 0.07 + 0.05 * uBlur, min(d.x, d.y) - edgeNoise + 0.02);

  vec3 paper = paperTexture(uv, uC0);
  col = mix(paper, col, inside);
  col *= mix(1.0, vignette(uv, 0.35), 0.6);
  col = applyGrain(col, uv);
  col = particles(col, uv);
  gl_FragColor = vec4(col, 1.0);
}
