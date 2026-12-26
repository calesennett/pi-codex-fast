import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { ThingId } from "@earendil-works/pi-roam/v1";
import { ModelProvider } from "@earendil-works/pi-roam/v1/providers";
import { type HeldThing, type Holding, interfaceSlot } from "@earendil-works/pi-roam/v1/worker/harness";
import { providerTypeFor, rewriteProviderPayload } from "../worker.ts";

const PROVIDER_SLOT = interfaceSlot(ModelProvider.name, "pi.providers");

function holdingWithProviders(entries: readonly { id: string; providerType: string }[]): Holding {
	return {
		here: {} as Holding["here"],
		agent: {} as Holding["agent"],
		things: new Map([
			[
				PROVIDER_SLOT,
				entries.map(({ id, providerType }) => ({
					thing: id as ThingId,
					workspace: "w1" as Holding["things"] extends ReadonlyMap<string, readonly (infer T)[]>
						? T extends { workspace: infer W }
							? W
							: never
						: never,
					depth: 0,
					kind: `pi.providers.${providerType}` as never,
					implements: ModelProvider.name,
					ref: { info: { value: { providerType } } } as unknown as HeldThing["ref"],
					granted: new Set(["read", "use"]),
				})),
			],
		]),
	};
}

describe("providerTypeFor", () => {
	it("maps a Pi Roam provider thing id to its pi-ai providerType", () => {
		const holding = holdingWithProviders([
			{ id: "prov-openai", providerType: "openai" },
			{ id: "prov-codex", providerType: "openai-codex" },
		]);
		assert.equal(providerTypeFor(holding, "prov-openai"), "openai");
		assert.equal(providerTypeFor(holding, "prov-codex"), "openai-codex");
		assert.equal(providerTypeFor(holding, "prov-unknown"), undefined);
		assert.equal(providerTypeFor(undefined, "prov-openai"), undefined);
		assert.equal(providerTypeFor(null, "prov-openai"), undefined);
	});
});

describe("rewriteProviderPayload", () => {
	it("sets service_tier for eligible OpenAI and OpenAI Codex models without mutating input", () => {
		const payload = { model: "gpt-6.3-astra", service_tier: "auto" };
		assert.deepEqual(rewriteProviderPayload("fast", "openai", "gpt-6.3-astra", payload), {
			payload: { model: "gpt-6.3-astra", service_tier: "priority" },
		});
		assert.deepEqual(rewriteProviderPayload("fast", "openai-codex", "gpt-6.3-astra", payload), {
			payload: { model: "gpt-6.3-astra", service_tier: "priority" },
		});
		assert.equal(payload.service_tier, "auto");
	});

	it("returns undefined for off mode, ineligible models, unknown providers, or non-object payloads", () => {
		const payload = { model: "gpt-5.6-sol" };
		assert.equal(rewriteProviderPayload("off", "openai", "gpt-5.6-sol", payload), undefined);
		assert.equal(rewriteProviderPayload("ultrafast", "openai-codex", "gpt-5.6-sol", payload), undefined);
		assert.deepEqual(rewriteProviderPayload("ultrafast", "openai", "gpt-5.6-sol", payload), {
			payload: { model: "gpt-5.6-sol", service_tier: "ultrafast" },
		});
		assert.equal(rewriteProviderPayload("fast", "anthropic", "claude-opus-4", payload), undefined);
		assert.equal(rewriteProviderPayload("fast", undefined, "gpt-6-astra", payload), undefined);
		assert.equal(rewriteProviderPayload("fast", "openai", "gpt-6-astra", null), undefined);
		assert.equal(rewriteProviderPayload("fast", "openai", "gpt-6-astra", []), undefined);
	});
});
