// Core system types. See CLAUDE.md «Ядро системы» — do not break.

export type TimeOfDay = 'morning' | 'day' | 'evening' | 'night';
export type Season = 'winter' | 'spring' | 'summer' | 'autumn';

/** All numeric axes are normalized to 0..1. */
export type MoodVector = {
  valence: number; // 0 грусть … 1 радость
  energy: number; // 0 тихо … 1 насыщенно
  warmth: number; // 0 холод … 1 тепло (фото + сезон + текст)
  intimacy: number; // 0 один/толпа … 1 близкие люди
  tempo: number; // BPM нормализованный
  major: boolean; // лад песни
  timeOfDay: TimeOfDay;
  season: Season;
};

export type StyleId = 'monet' | 'kandinsky' | 'film' | 'zen' | 'collage';

export type Transition = 'crossfade' | 'cut' | 'dissolve' | 'wipe' | 'bounce';

export type GrainType = 'none' | 'fine' | 'film16' | 'film35' | 'paper';

/** Pro season effect layered over the scene — chosen by the rules, like everything else. */
export type ParticleKind = 'none' | 'snow' | 'leaves' | 'petals' | 'motes' | 'fireflies' | 'rain' | 'stars' | 'confetti' | 'bokeh' | 'sunrays';

export type CaptionFont = 'caveat' | 'marck' | 'amatic' | 'neucha';

export type VoiceProfile = {
  /** soft & warm for calm days, lively for intense ones */
  kind: 'soft' | 'warm' | 'lively' | 'low';
  /** speech rate multiplier, ~0.8..1.2 */
  rate: number;
};

/** Hex color like "#aabbcc". */
export type Hex = string;

export type DesignTokens = {
  style: StyleId;
  palette: [Hex, Hex, Hex, Hex, Hex];
  grain: { type: GrainType; amount: number }; // amount 0..1
  blur: number; // 0..1
  cutRateSec: number; // seconds per frame
  pulseBpm: number; // beat pulse frequency
  transition: Transition;
  motionAmp: number; // 0..1
  airiness: number; // 0..1, empty space around the photo
  saturation: number; // 0..1.5 multiplier
  captionFont: CaptionFont;
  voice: VoiceProfile;
  particles: ParticleKind;
};

/** Output of /api/analyze. */
export type TextAnalysis = {
  valence: number;
  energy: number;
  intimacy: number;
  timeOfDay: TimeOfDay;
  season: Season;
  places: string[];
  people: string[];
  keyDetails: string[];
  title: string; // 3–7 words, warm diary tone
  caption: string; // one first-person line
};

export type PhotoAnalysis = {
  palette: Hex[]; // dominant colors, most prominent first
  brightness: number; // 0..1
  contrast: number; // 0..1
  warmth: number; // 0 cold … 1 warm
};

export type SongRef = {
  title: string;
  artist: string;
  year?: number;
  genre?: string;
  previewUrl?: string; // official 30s iTunes preview
  externalUrl?: string; // Spotify / Apple Music link, shown only
  artworkUrl?: string;
  source: 'itunes' | 'file';
};

export type MusicAnalysis = {
  bpm: number;
  energy: number; // 0..1 (RMS-based)
  major: boolean;
  /** true if measured from audio, false if estimated from genre/year */
  measured: boolean;
};

export type DayEntry = {
  id: string;
  date: string; // ISO date, YYYY-MM-DD
  createdAt: number;
  text: string;
  photos: Blob[];
  song: SongRef;
  /** user-uploaded audio file, never shipped in repo */
  songFile?: Blob;
  analysis: {
    text: TextAnalysis;
    photo: PhotoAnalysis;
    music: MusicAnalysis;
  };
  mood: MoodVector;
  tokens: DesignTokens;
  title: string;
  caption: string;
  voice?: Blob; // cached TTS mp3
  cover?: Blob; // still frame of the scene for the archive
  coverKey?: string; // tokens the cover was rendered with
  isDemo?: boolean;
  /** translations of the entry (demo days follow the interface language) */
  i18n?: Partial<Record<string, { title: string; caption: string; text: string }>>;
};
