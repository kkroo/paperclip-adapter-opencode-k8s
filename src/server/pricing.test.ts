import { describe, it, expect } from "vitest";
import { computeOpenAICompatibleCost, OPENAI_PRICING_USD_PER_MTOK } from "./pricing.js";

describe("computeOpenAICompatibleCost", () => {
  it("prices the GPT-6 family at the published standard rates", () => {
    expect(OPENAI_PRICING_USD_PER_MTOK["openai/gpt-6.3-astra"]).toEqual({ input: 8.0, cachedInput: 0.4, output: 40.0 });
    expect(OPENAI_PRICING_USD_PER_MTOK["openai/gpt-6.2-astra"]).toEqual({ input: 8.0, cachedInput: 0.4, output: 40.0 });
    expect(OPENAI_PRICING_USD_PER_MTOK["openai/gpt-6.2-sol"]).toEqual({ input: 2.0, cachedInput: 0.1, output: 10.0 });
    expect(OPENAI_PRICING_USD_PER_MTOK["openai/gpt-6.1-terra"]).toEqual({ input: 1.0, cachedInput: 0.05, output: 5.0 });
    // 1M input + 1M cached + 1M output on 6.3 Astra = 8 + 0.4 + 40
    expect(
      computeOpenAICompatibleCost("openai/gpt-6.3-astra", { inputTokens: 1_000_000, cachedInputTokens: 1_000_000, outputTokens: 1_000_000 }),
    ).toBeCloseTo(48.4, 6);
    expect(OPENAI_PRICING_USD_PER_MTOK["openai/gpt-6-astra"]).toEqual({ input: 10.0, cachedInput: 1.0, output: 50.0 });
    expect(OPENAI_PRICING_USD_PER_MTOK["openai/gpt-6.1-sol"]).toEqual({ input: 2.0, cachedInput: 0.1, output: 10.0 });
    expect(OPENAI_PRICING_USD_PER_MTOK["openai/gpt-6-sol"]).toEqual({ input: 2.0, cachedInput: 0.2, output: 10.0 });
    expect(OPENAI_PRICING_USD_PER_MTOK["openai/gpt-6-luna"]).toEqual({ input: 0.1, cachedInput: 0.01, output: 0.5 });
    // 1M input + 1M cached + 1M output on 6.1 Sol = 2 + 0.1 + 10
    expect(
      computeOpenAICompatibleCost("openai/gpt-6.1-sol", { inputTokens: 1_000_000, cachedInputTokens: 1_000_000, outputTokens: 1_000_000 }),
    ).toBeCloseTo(12.1, 6);
  });

  it("returns a positive cost for gpt-5.6-sol with non-zero usage", () => {
    const cost = computeOpenAICompatibleCost("openai/gpt-5.6-sol", {
      inputTokens: 100_000,
      cachedInputTokens: 0,
      outputTokens: 5_000,
    });
    // 100k input @ $5/M + 5k output @ $30/M = $0.50 + $0.15 = $0.65
    expect(cost).not.toBeNull();
    expect(cost).toBeCloseTo(0.65, 4);
  });

  it("prices Claude Opus 5 by Anthropic list rates", () => {
    expect(OPENAI_PRICING_USD_PER_MTOK["anthropic/claude-opus-5"]).toEqual({
      input: 5.0,
      cachedInput: 0.5,
      output: 25.0,
    });
    expect(
      computeOpenAICompatibleCost("anthropic/claude-opus-5", {
        inputTokens: 1_000_000,
        cachedInputTokens: 1_000_000,
        outputTokens: 1_000_000,
      }),
    ).toBeCloseTo(30.5, 6);
  });

  it("prices GPT-5.6 Codex variants by their public tiers", () => {
    expect(OPENAI_PRICING_USD_PER_MTOK["openai/gpt-5.6-sol"]).toEqual({
      input: 5.0,
      cachedInput: 0.5,
      output: 30.0,
    });
    expect(OPENAI_PRICING_USD_PER_MTOK["openai/gpt-5.6-terra"]).toEqual({
      input: 2.0,
      cachedInput: 0.2,
      output: 12.0,
    });
    expect(OPENAI_PRICING_USD_PER_MTOK["openai/gpt-5.6-luna"]).toEqual({
      input: 0.2,
      cachedInput: 0.02,
      output: 1.2,
    });
    expect(OPENAI_PRICING_USD_PER_MTOK["openai/gpt-5.5"]).toEqual({ input: 5.0, cachedInput: 0.5, output: 30.0 });
    expect(OPENAI_PRICING_USD_PER_MTOK["openai/gpt-5.4"]).toEqual({ input: 2.5, cachedInput: 0.25, output: 15.0 });
  });

  it("returns a positive cost for a known model with non-zero usage", () => {
    const cost = computeOpenAICompatibleCost("openai/gpt-5.5", {
      inputTokens: 100_000,
      cachedInputTokens: 0,
      outputTokens: 5_000,
    });
    // 100k input @ $5/M + 5k output @ $30/M = $0.50 + $0.15 = $0.65
    expect(cost).not.toBeNull();
    expect(cost).toBeCloseTo(0.65, 4);
  });

  it("returns null for an unknown model so the caller falls back to $0", () => {
    const cost = computeOpenAICompatibleCost("openai/unknown-model", {
      inputTokens: 1000,
      cachedInputTokens: 0,
      outputTokens: 100,
    });
    expect(cost).toBeNull();
  });

  it("returns null when total usage is zero", () => {
    const cost = computeOpenAICompatibleCost("openai/gpt-5.5", {
      inputTokens: 0,
      cachedInputTokens: 0,
      outputTokens: 0,
    });
    expect(cost).toBeNull();
  });

  it("returns null when model is null", () => {
    const cost = computeOpenAICompatibleCost(null, {
      inputTokens: 100,
      cachedInputTokens: 0,
      outputTokens: 50,
    });
    expect(cost).toBeNull();
  });

  it("matches Ally-sized run within plausible range", () => {
    // From the BLO-7436 issue body, a real Ally run on gpt-5.5:
    // 138336 input + 1400320 cached + 5226 output
    const cost = computeOpenAICompatibleCost("openai/gpt-5.5", {
      inputTokens: 138_336,
      cachedInputTokens: 1_400_320,
      outputTokens: 5_226,
    });
    // input: 138336 * 5 / 1e6 = 0.692
    // cached: 1400320 * 0.5 / 1e6 = 0.700
    // output: 5226 * 30 / 1e6 = 0.157
    // total ~= $1.549
    expect(cost).not.toBeNull();
    expect(cost).toBeGreaterThan(1.4);
    expect(cost).toBeLessThan(1.7);
  });

  it("sanity-checks every priced model has positive rates", () => {
    for (const [model, rate] of Object.entries(OPENAI_PRICING_USD_PER_MTOK)) {
      expect(rate.input, `${model} input rate`).toBeGreaterThan(0);
      expect(rate.output, `${model} output rate`).toBeGreaterThan(0);
      // cachedInput can in principle be zero on some providers, but we don't
      // expect that for OpenAI today — flag if it ever drops.
      expect(rate.cachedInput, `${model} cachedInput rate`).toBeGreaterThan(0);
    }
  });
});
