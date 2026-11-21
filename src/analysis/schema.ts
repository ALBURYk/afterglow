// Strict shape of the text analysis, shared by /api/analyze and the client.
import { z } from 'zod';

const unit = z.number().transform((x) => Math.min(1, Math.max(0, x)));

/** What the LLM is asked to return (no numeric bounds: structured outputs ignore them). */
export const LlmTextAnalysis = z.object({
  valence: z.number(),
  energy: z.number(),
  intimacy: z.number(),
  timeOfDay: z.enum(['morning', 'day', 'evening', 'night']),
  season: z.enum(['winter', 'spring', 'summer', 'autumn']),
  places: z.array(z.string()),
  people: z.array(z.string()),
  keyDetails: z.array(z.string()),
  title: z.string(),
  caption: z.string(),
});

/** Validation + clamping of any incoming analysis. */
export const TextAnalysisSchema = LlmTextAnalysis.extend({
  valence: unit,
  energy: unit,
  intimacy: unit,
  places: z.array(z.string()).max(8),
  people: z.array(z.string()).max(8),
  keyDetails: z.array(z.string()).max(8),
  title: z.string().min(2).max(80),
  caption: z.string().max(160),
});
