import assert from "node:assert/strict";
import test from "node:test";
import {
	applyServiceTier,
	modelKey,
	parseSpeedMode,
	serviceTier,
	supportedModes,
	toggleSpeedMode,
} from "../roam/speed-mode.ts";

test("parseSpeedMode accepts only off, fast, and ultrafast", () => {
	assert.equal(parseSpeedMode("off"), "off");
	assert.equal(parseSpeedMode("fast"), "fast");
	assert.equal(parseSpeedMode("ultrafast"), "ultrafast");
	for (const invalid of ["", "priority", true, null, undefined, 1, {}]) {
		assert.equal(parseSpeedMode(invalid), undefined);
	}
});

test("toggleSpeedMode switches between modes and toggles off when repeated", () => {
	assert.equal(toggleSpeedMode("off", "fast"), "fast");
	assert.equal(toggleSpeedMode("fast", "fast"), "off");
	assert.equal(toggleSpeedMode("fast", "ultrafast"), "ultrafast");
	assert.equal(toggleSpeedMode("ultrafast", "ultrafast"), "off");
	assert.equal(toggleSpeedMode("ultrafast", "fast"), "fast");
});

test("serviceTier matches eligible OpenAI and OpenAI Codex models only", () => {
	assert.equal(serviceTier("off", modelKey("openai", "gpt-6-astra")), undefined);
	assert.equal(serviceTier("fast", modelKey("openai", "gpt-6.3-astra")), "priority");
	assert.equal(serviceTier("fast", modelKey("openai-codex", "gpt-6.3-astra")), "priority");
	assert.equal(serviceTier("ultrafast", modelKey("openai", "gpt-5.6-sol")), "ultrafast");
	assert.equal(serviceTier("ultrafast", modelKey("openai-codex", "gpt-5.6-sol")), undefined);
	assert.equal(serviceTier("ultrafast", modelKey("openai-codex", "gpt-6.2-astra")), "ultrafast");
	assert.equal(serviceTier("fast", modelKey("anthropic", "claude-opus-4")), undefined);
	assert.equal(serviceTier("fast", undefined), undefined);
});

test("supportedModes returns only the active speed modes supported by a model", () => {
	assert.deepEqual(supportedModes(undefined), []);
	assert.deepEqual(supportedModes(modelKey("radius", "gemini-4-neon")), []);
	assert.deepEqual(supportedModes(modelKey("openai", "gpt-6.3-astra")), ["fast"]);
	assert.deepEqual(supportedModes(modelKey("openai-codex", "gpt-5.6-sol")), ["fast"]);
	assert.deepEqual(supportedModes(modelKey("openai", "gpt-5.6-sol")), ["fast", "ultrafast"]);
	assert.deepEqual(supportedModes(modelKey("openai-codex", "gpt-6-astra")), ["fast", "ultrafast"]);
});

test("applyServiceTier returns a new object without mutating the original payload", () => {
	const original = { model: "gpt-6-astra", service_tier: "auto" };
	assert.deepEqual(applyServiceTier(original, "priority"), {
		model: "gpt-6-astra",
		service_tier: "priority",
	});
	assert.equal(original.service_tier, "auto");
	assert.equal(applyServiceTier(original, undefined), undefined);
	for (const nonObject of [null, undefined, "text", 42, []]) {
		assert.equal(applyServiceTier(nonObject, "priority"), undefined);
	}
});
