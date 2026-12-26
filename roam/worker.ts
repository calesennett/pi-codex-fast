import {
	agentTool,
	contribute,
	defineFacet,
	obj,
	opt,
	Workspace,
	WorkspaceId,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { ModelProvider } from "@earendil-works/pi-roam/v1/providers";
import { chord, GenerationTask, hook } from "@earendil-works/pi-roam/v1/worker";
import {
	againWhen,
	answered,
	defineTool,
	getThingWith,
	HeldThings,
	type Holding,
	interfaceSlot,
	MAKER_NOTE,
	makeAsAgents,
	thingHarness,
	thingTools,
	WORKSPACE_FROM,
} from "@earendil-works/pi-roam/v1/worker/harness";
import { DEFAULT_SPEED_MODE, SpeedModeId, SpeedModeKind, SpeedModeSchema } from "./contract.ts";
import { codexFastPlugin, providerTypeFromKind } from "./plugin.ts";
import { applyServiceTier, modelKey, type SpeedMode, serviceTier } from "./speed-mode.ts";

const PROVIDER_SLOT = interfaceSlot(ModelProvider.name, "pi.providers");
const SPEED_MODE_FROM = `\`thing\` from ${agentTool(Workspace.name, "things")}({ kind: "${SpeedModeKind.name}" }) or a make's answer`;

export function providerTypeFor(holding: Holding | undefined | null, providerId: string): string | undefined {
	const match = holding?.things.get(PROVIDER_SLOT)?.find((item) => item.thing === providerId);
	if (match === undefined) return undefined;
	const ref = match.ref as { readonly info?: { readonly value?: { readonly providerType?: string } } } | undefined;
	return ref?.info?.value?.providerType ?? providerTypeFromKind(match.kind);
}

export function rewriteProviderPayload(
	mode: SpeedMode,
	providerType: string | undefined,
	modelId: string,
	payload: unknown,
): { payload: Record<string, unknown> } | undefined {
	if (providerType === undefined) return undefined;
	const tier = serviceTier(mode, modelKey(providerType, modelId));
	const updated = applyServiceTier(payload, tier);
	return updated === undefined ? undefined : { payload: updated };
}

export default defineFacet((host) => {
	contribute(host, codexFastPlugin.id("speed-mode-part"), (part) => {
		const holding = part.registry(HeldThings);

		thingHarness(part, SpeedModeKind, (things) => {
			const effective = things.at(-1);
			const usable = effective === undefined ? undefined : withTicks(effective.ref, "use");
			if (usable === undefined) return {};

			const mode: SpeedMode = usable.mode.value ?? DEFAULT_SPEED_MODE;
			const again = againWhen([usable.mode], (value) => value);
			if (mode === "off") return { again };

			return {
				again,
				hooks: [
					hook(GenerationTask, {
						beforeProviderRequest: ({ model, payload }) => {
							const providerType = providerTypeFor(holding.value, model.provider);
							return rewriteProviderPayload(mode, providerType, model.id, payload);
						},
					}),
				],
			};
		});

		thingTools(part, SpeedModeKind, {
			description: "Codex Fast: Fast and Ultrafast OpenAI service tiers (off, fast, ultrafast).",
			instructions:
				"Read or change the speed mode for a session, project, or Pi. One thing per place (override); nearest wins.",
			tools: ({ here }) => [
				defineTool({
					name: "get",
					description: `Reads a speed mode thing (${SPEED_MODE_FROM}). Answers \`{ mode }\`.`,
					parameters: obj({ thing: SpeedModeId }),
					structuredOutputSchema: obj({ mode: SpeedModeSchema }),
					replay: "safe",
					execute: async ({ thing }, _api, context) =>
						answered(
							await chord(async (ctx) => {
								const ref = await getThingWith(SpeedModeKind, thing, "read", ctx);
								return { mode: ref.mode.value };
							}, context),
						),
				}),
				defineTool({
					name: "set",
					description: `Changes a speed mode thing (${SPEED_MODE_FROM}) to \`off\`, \`fast\`, or \`ultrafast\`. Answers \`{ mode }\`.`,
					parameters: obj({ thing: SpeedModeId, mode: SpeedModeSchema }),
					structuredOutputSchema: obj({ mode: SpeedModeSchema }),
					execute: async ({ thing, mode }, _api, context) =>
						answered(
							await chord(async (ctx) => {
								const ref = await getThingWith(SpeedModeKind, thing, "edit", ctx);
								const written = await ref.setMode({ mode }, ctx);
								return { mode: written };
							}, context),
						),
				}),
				defineTool({
					name: "make",
					description: `Makes a speed mode override in your session or in a place (${WORKSPACE_FROM}; needs Admin there: your session's own agents are Editor of it). ${MAKER_NOTE}`,
					parameters: obj({ workspace: opt(WorkspaceId), mode: opt(SpeedModeSchema) }),
					structuredOutputSchema: obj({ thing: SpeedModeId }),
					execute: async ({ workspace, mode }, _api, context) =>
						answered(
							await chord(async (ctx) => {
								const thing = await makeAsAgents(
									here,
									workspace,
									SpeedModeKind,
									{ name: "Speed mode", input: { mode } },
									ctx,
								);
								return { thing };
							}, context),
						),
				}),
			],
		});
	});
});
