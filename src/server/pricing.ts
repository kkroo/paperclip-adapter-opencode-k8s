// Token-based cost fallback for OpenAI-compatible providers (LiteLLM).
//
// When the opencode CLI talks to our LiteLLM proxy (openai-compat passthrough),
// `step_finish` events do not populate `part.cost`, so `parse.ts` accumulates
// `costUsd = 0`. We catch that at the execute.ts return site and substitute a
// token-based estimate using the per-model rates below.
//
// TODO(BLO-7436): VERIFY these rates against openai.com/pricing before each
// release that touches this file. Refresh policy: bump whenever LiteLLM's
// `model_prices_and_context_window.json` or OpenAI's published pricing page
// changes. Tag the bump in CHANGELOG so the rollback path is obvious.
//
// Fail-safe shape: unknown model returns null, all-zero usage returns null,
// null model returns null. The caller treats null as "no fallback available"
// and preserves the existing $0 / `billingType: "unknown"` behavior, so an
// out-of-date table cannot produce negative cost or break the run — it just
// misses the cost line until the table is refreshed.
export const OPENAI_PRICING_USD_PER_MTOK: Record<
  string,
  { input: number; cachedInput: number; output: number }
> = {
  "anthropic/claude-opus-5": { input: 5.0, cachedInput: 0.5, output: 25.0 },
  // GPT-6 family, standard API rates as published at launch (GPT-6 Sol/Luna
  // 2026-09-22, GPT-6.1 Sol 2026-09-29; see openai.com/index/introducing-gpt-6-1-sol).
  // Not modelled: the long-context surcharge (requests above 272K input
  // tokens bill 2x input/cached and 1.5x output for the whole request), so
  // this fallback under-estimates runs that cross that line.
  // Standard-speed rates from developers.openai.com/api/docs/pricing, checked 2026-12-13 against the
  // full flagship table (GPT-6.3 Astra, 6.2 Astra/Sol, 6.1 Sol/Terra, 6 Astra/Sol/Luna, 5.6, 5.5, 5.4).
  // `*-pro` rows are omitted: the page lists no cached-input rate for them.
  "openai/gpt-6.3-astra": { input: 8.0, cachedInput: 0.4, output: 40.0 },
  "openai/gpt-6.2-astra": { input: 8.0, cachedInput: 0.4, output: 40.0 },
  "openai/gpt-6.2-sol": { input: 2.0, cachedInput: 0.1, output: 10.0 },
  "openai/gpt-6.1-terra": { input: 1.0, cachedInput: 0.05, output: 5.0 },
  "openai/gpt-6-astra": { input: 10.0, cachedInput: 1.0, output: 50.0 },
  "openai/gpt-6.1-sol": { input: 2.0, cachedInput: 0.1, output: 10.0 },
  "openai/gpt-6-sol": { input: 2.0, cachedInput: 0.2, output: 10.0 },
  "openai/gpt-6-luna": { input: 0.1, cachedInput: 0.01, output: 0.5 },
  "openai/gpt-5.6-sol": { input: 5.0, cachedInput: 0.5, output: 30.0 },
  "openai/gpt-5.6-terra": { input: 2.0, cachedInput: 0.2, output: 12.0 },
  "openai/gpt-5.6-luna": { input: 0.2, cachedInput: 0.02, output: 1.2 },
  "openai/gpt-5.5": { input: 5.0, cachedInput: 0.5, output: 30.0 },
  "openai/gpt-5.4": { input: 2.5, cachedInput: 0.25, output: 15.0 },
  "openai/gpt-5.4-mini": { input: 0.5, cachedInput: 0.05, output: 2.0 },
  "openai/gpt-5.2-codex": { input: 1.5, cachedInput: 0.15, output: 6.0 },
};

export function computeOpenAICompatibleCost(
  model: string | null,
  usage: { inputTokens: number; cachedInputTokens: number; outputTokens: number },
): number | null {
  if (!model) return null;
  const rate = OPENAI_PRICING_USD_PER_MTOK[model];
  if (!rate) return null;
  if (usage.inputTokens + usage.cachedInputTokens + usage.outputTokens === 0) return null;
  return (
    (usage.inputTokens * rate.input) / 1_000_000 +
    (usage.cachedInputTokens * rate.cachedInput) / 1_000_000 +
    (usage.outputTokens * rate.output) / 1_000_000
  );
}
