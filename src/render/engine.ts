// WebGL scene engine: one full-screen triangle, the mode shader, photo textures, frame & beat timing.
import { Mesh, Program, Renderer, Texture, Triangle } from 'ogl';
import { hexToHsl } from '../system/color';
import { createRng, hashString } from '../system/seed';
import type { DesignTokens, GrainType, Hex, ParticleKind, StyleId, Transition } from '../types';
import common from './shaders/common.glsl?raw';
import monet from './shaders/monet.frag?raw';
import kandinsky from './shaders/kandinsky.frag?raw';
import film from './shaders/film.frag?raw';
import zen from './shaders/zen.frag?raw';
import collage from './shaders/collage.frag?raw';

const FRAGMENTS: Record<StyleId, string> = { monet, kandinsky, film, zen, collage };

const VERTEX = /* glsl */ `
attribute vec2 uv;
attribute vec2 position;
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position, 0.0, 1.0); }
`;

const TRANSITION_ID: Record<Transition, number> = { crossfade: 0, dissolve: 1, cut: 2, wipe: 3, bounce: 4 };
/** share of the frame spent transitioning */
const TRANSITION_SHARE: Record<Transition, number> = { crossfade: 0.4, dissolve: 0.3, cut: 0.04, wipe: 0.22, bounce: 0.1 };
const PARTICLE_ID: Record<ParticleKind, number> = { none: 0, snow: 1, leaves: 2, petals: 3, motes: 4, fireflies: 5, rain: 6, stars: 7, confetti: 8, bokeh: 9, sunrays: 10 };
const GRAIN_ID: Record<GrainType, number> = { none: 0, fine: 1, film16: 2, film35: 3, paper: 4 };
const MAX_TEX = 1600;

const rgb = (hex: Hex): [number, number, number] => {
  const n = parseInt(hex.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};

/** Phones & tablets: lower resolution, 30 fps, lighter filters. */
export const isLiteDevice = () =>
  typeof window !== 'undefined' && (window.matchMedia?.('(pointer: coarse)').matches || window.innerWidth < 768);

export type Photo = { canvas: HTMLCanvasElement; aspect: number };

/** Downscale a photo blob onto a canvas (canvas uploads respect flipY, ImageBitmap does not). */
export async function loadPhoto(blob: Blob): Promise<Photo> {
  const bmp = await createImageBitmap(blob);
  const k = Math.min(1, MAX_TEX / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bmp.width * k));
  canvas.height = Math.max(1, Math.round(bmp.height * k));
  canvas.getContext('2d')!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  bmp.close();
  return { canvas, aspect: canvas.width / canvas.height };
}

export type EngineOptions = {
  container: HTMLElement;
  dayId: string;
  tokens: DesignTokens;
  photos: Photo[];
  /** audio clock, if the song is playing */
  audio?: () => HTMLMediaElement | null;
  /** Pro: season particles over the scene */
  pro?: boolean;
  /** render a single still frame at this time (s) instead of animating */
  still?: number;
};

export class SceneEngine {
  readonly canvas: HTMLCanvasElement;
  private renderer: Renderer;
  private program: Program;
  private mesh: Mesh;
  private textures: Texture[];
  private raf = 0;
  private t0 = performance.now();
  private ro: ResizeObserver;
  private crops = new Map<number, [number, number, number]>();
  onFrame?: (fps: number) => void;
  private fpsAcc = { n: 0, t: performance.now() };

  private opts: EngineOptions;

  constructor(opts: EngineOptions) {
    this.opts = opts;
    this.lite = isLiteDevice();
    const dpr = Math.min(window.devicePixelRatio || 1, this.lite ? 1 : 1.5);
    this.renderer = new Renderer({ dpr, alpha: false, antialias: false, preserveDrawingBuffer: true });
    const gl = this.renderer.gl;
    this.canvas = gl.canvas as HTMLCanvasElement;
    this.canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block';
    opts.container.appendChild(this.canvas);

    this.textures = opts.photos.map((p) => {
      const t = new Texture(gl, { generateMipmaps: false, minFilter: gl.LINEAR, magFilter: gl.LINEAR, wrapS: gl.CLAMP_TO_EDGE, wrapT: gl.CLAMP_TO_EDGE });
      t.image = p.canvas;
      return t;
    });
    if (!this.textures.length) {
      const blank = document.createElement('canvas');
      blank.width = blank.height = 2;
      const t = new Texture(gl, { generateMipmaps: false });
      t.image = blank;
      this.textures.push(t);
      opts.photos = [{ canvas: blank, aspect: 1 }];
    }

    const tk = opts.tokens;
    const sorted = [...tk.palette].sort((a, b) => hexToHsl(a).l - hexToHsl(b).l).map(rgb);
    const seed = (hashString(opts.dayId) % 1000) / 10;

    this.program = new Program(gl, {
      vertex: VERTEX,
      fragment: `${common}\n${FRAGMENTS[tk.style]}`,
      uniforms: {
        uRes: { value: [1, 1] },
        uTime: { value: 0 },
        uBeat: { value: 0 },
        uBeatIdx: { value: 0 },
        uPulse: { value: 0 },
        uMix: { value: 0 },
        uTrans: { value: TRANSITION_ID[tk.transition] },
        uFrame: { value: 0 },
        uProg: { value: 0 },
        uTex0: { value: this.textures[0] },
        uTex1: { value: this.textures[0] },
        uAsp0: { value: 1 },
        uAsp1: { value: 1 },
        uCrop0: { value: [0, 0, 1] },
        uCrop1: { value: [0, 0, 1] },
        uC0: { value: rgb(tk.palette[0]) },
        uC1: { value: rgb(tk.palette[1]) },
        uC2: { value: rgb(tk.palette[2]) },
        uC3: { value: rgb(tk.palette[3]) },
        uC4: { value: rgb(tk.palette[4]) },
        uS0: { value: sorted[0] },
        uS1: { value: sorted[1] },
        uS2: { value: sorted[2] },
        uS3: { value: sorted[3] },
        uS4: { value: sorted[4] },
        uGrain: { value: tk.grain.amount },
        uGrainType: { value: GRAIN_ID[tk.grain.type] },
        uBlur: { value: tk.blur },
        uMotion: { value: tk.motionAmp },
        uAir: { value: tk.airiness },
        uSat: { value: tk.saturation },
        uSeed: { value: seed },
        uParticles: { value: opts.pro ? PARTICLE_ID[tk.particles ?? 'none'] : 0 },
        uLite: { value: this.lite ? 1 : 0 },
      },
    });
    this.mesh = new Mesh(gl, { geometry: new Triangle(gl), program: this.program });

    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(opts.container);
    // do not render what nobody sees (offscreen card, hidden tab): saves battery on phones
    this.io = new IntersectionObserver((e) => (this.visible = e.some((x) => x.isIntersecting)));
    this.io.observe(opts.container);
    this.resize();
    this.loop = this.loop.bind(this);
    if (opts.still !== undefined) this.renderAt(opts.still, opts.still);
    else this.raf = requestAnimationFrame(this.loop);
  }

  /** Time (s) of a calm, fully drawn frame for covers: inside the first frame, outside transitions. */
  static coverTime(tokens: DesignTokens): number {
    const cut = tokens.cutRateSec;
    const calm = cut * (1 - TRANSITION_SHARE[tokens.transition]) * 0.9;
    return tokens.style === 'zen' ? Math.min(7.5, calm) : Math.min(cut * 0.35, calm);
  }

  /** Deterministic crop for frame k: offset & zoom from the day seed. */
  private crop(k: number): [number, number, number] {
    let c = this.crops.get(k);
    if (!c) {
      const r = createRng(`${this.opts.dayId}:${k}`);
      const zoom = 1 + 0.08 + r() * 0.22 * (0.5 + this.opts.tokens.motionAmp);
      const span = (1 - 1 / zoom) * 0.5;
      c = [(r() * 2 - 1) * span, (r() * 2 - 1) * span, zoom];
      this.crops.set(k, c);
    }
    return c;
  }

  private forced: { w: number; h: number } | null = null;

  private resize() {
    if (this.forced) {
      const dpr = this.renderer.dpr;
      this.renderer.setSize(this.forced.w / dpr, this.forced.h / dpr);
    } else {
      const { width, height } = this.opts.container.getBoundingClientRect();
      if (!width || !height) return;
      this.renderer.setSize(width, height);
    }
    // ogl sets px sizes on the element; the frame always fills its container
    this.canvas.style.width = '100%';
    this.canvas.style.height = '100%';
    this.program.uniforms.uRes.value = [this.canvas.width, this.canvas.height];
  }

  /** Render at a fixed pixel size (e.g. 1080×1350 for video export); null returns to the container size. */
  setOutputSize(size: { w: number; h: number } | null) {
    this.forced = size;
    this.recording = !!size;
    this.resize();
  }

  /** Start the scene from its first frame (for recording). */
  restart() {
    this.t0 = performance.now();
  }

  /** Clock: song position when it plays (keeps the pulse on the beat), wall time otherwise. */
  private clock(): number {
    const a = this.opts.audio?.();
    if (a && !a.paused && a.currentTime > 0) return a.currentTime;
    return (performance.now() - this.t0) / 1000;
  }

  private lite = false;
  private visible = true;
  private io!: IntersectionObserver;
  private lastFrame = 0;
  private recording = false;

  private loop() {
    this.raf = requestAnimationFrame(this.loop);
    if (!this.recording && (document.hidden || !this.visible)) return;
    const now = performance.now();
    if (this.lite && !this.recording && now - this.lastFrame < 32) return; // ~30 fps on phones
    this.lastFrame = now;
    this.renderAt((now - this.t0) / 1000, this.clock());
  }

  private renderAt(wall: number, t: number) {
    const tk = this.opts.tokens;
    const u = this.program.uniforms;

    // beat
    const beats = (t * tk.pulseBpm) / 60;
    const phase = beats - Math.floor(beats);
    u.uBeat.value = phase;
    u.uBeatIdx.value = Math.floor(beats);
    u.uPulse.value = Math.exp(-phase * 5) * tk.motionAmp;

    // frames (wall clock so cuts never jump back when the preview loops)
    const cut = tk.cutRateSec;
    const f = Math.floor(wall / cut);
    const prog = wall / cut - f;
    const share = TRANSITION_SHARE[tk.transition];
    const mix = Math.min(1, Math.max(0, (prog - (1 - share)) / share));
    const n = this.textures.length;
    const a = f % n, b = (f + 1) % n;
    u.uTex0.value = this.textures[a];
    u.uTex1.value = this.textures[b];
    u.uAsp0.value = this.opts.photos[a].aspect;
    u.uAsp1.value = this.opts.photos[b].aspect;
    u.uCrop0.value = this.crop(f);
    u.uCrop1.value = this.crop(f + 1);
    u.uFrame.value = f;
    u.uProg.value = prog;
    u.uMix.value = mix;
    u.uTime.value = wall;

    this.renderer.render({ scene: this.mesh });

    if (this.onFrame) {
      this.fpsAcc.n++;
      const now = performance.now();
      if (now - this.fpsAcc.t > 1000) {
        this.onFrame((this.fpsAcc.n * 1000) / (now - this.fpsAcc.t));
        this.fpsAcc = { n: 0, t: now };
      }
    }
  }

  destroy() {
    cancelAnimationFrame(this.raf);
    this.ro.disconnect();
    this.io?.disconnect();
    const gl = this.renderer.gl;
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    this.canvas.remove();
  }
}
