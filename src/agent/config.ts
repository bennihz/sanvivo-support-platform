/**
 * OpenAI settings. Read lazily (functions, not constants) so scripts can load
 * dotenv before the first call. Never log the key.
 */

// Fastest candidate that returned valid strict json_schema output in scripts/check-openai.ts.
export const DEFAULT_MODEL = "gpt-5.4-mini";

export const REQUEST_TIMEOUT_MS = 20_000;
export const MAX_RETRIES = 1;

const REASONING_EFFORTS = ["none", "minimal", "low", "medium", "high"] as const;
export type ReasoningEffort = (typeof REASONING_EFFORTS)[number];

export function hasApiKey(): boolean {
  return Boolean(process.env.OPENAI_API_KEY?.trim());
}

export function getModel(): string {
  return process.env.OPENAI_MODEL?.trim() || DEFAULT_MODEL;
}

/** Undefined = don't send the parameter (some models reject it). Unknown values are ignored. */
export function getReasoningEffort(): ReasoningEffort | undefined {
  const value = process.env.OPENAI_REASONING_EFFORT?.trim().toLowerCase();
  return REASONING_EFFORTS.find((e) => e === value);
}
