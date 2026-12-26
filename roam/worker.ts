import {
	agentKind,
	agentTool,
	defineFacet,
	type IdOf,
	obj,
	opt,
	str,
	Workspace,
	WorkspaceId,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { ModelProvider } from "@earendil-works/pi-roam/v1/providers";
import { chord, GenerationTask, hook } from "@earendil-works/pi-roam/v1/worker";
import {
	answered,
	defineTool,
	getThingWith,
	makeAsAgents,
	thingHarness,
	thingTools,
} from "@earendil-works/pi-roam/v1/worker/harness";
import { changeFields, initial, Mode, Overrides, Settings, SpeedModeKind } from "./contract.ts";
import { openAIProvider } from "./plugin.ts";
import { applyServiceTier, modelKey, serviceTier } from "./speed-mode.ts";

const thing = str<IdOf<typeof SpeedModeKind>>();

export default defineFacet((_host, self) => {
	const providers = new Map<string, string>();
	thingHarness(self, ModelProvider, (held) => {
		providers.clear();
		for (const { thing, kind } of held) {
			const provider = openAIProvider(kind);
			if (provider) providers.set(thing, provider);
		}
		return {};
	});

	thingHarness(self, SpeedModeKind, (things) => {
		const nearest = things.at(-1);
		if (!nearest?.granted.has("use")) return {};
		const requests = hook(GenerationTask, {
			beforeProviderRequest({ model, payload }) {
				const settings = withTicks(nearest.ref, "use")?.settings.value;
				if (!settings) return;
				const mode = settings.byProvider[model.provider] ?? settings.mode;
				if (mode === "off") return;
				const provider = providers.get(model.provider);
				if (!provider) return;
				const tier = serviceTier(mode, modelKey(provider, model.id));
				const updated = applyServiceTier(payload, tier);
				return updated && { payload: updated };
			},
		});
		return { hooks: [requests] };
	});

	thingTools(self, SpeedModeKind, {
		description: "OpenAI speed mode: off, fast or ultrafast. Nearest place wins.",
		instructions: `Find things with ${agentTool(Workspace.name, "things")}({ kind: "${agentKind(SpeedModeKind.name)}" }). Provider keys are model provider thing IDs. Changes require Admin.`,
		tools: ({ here }) => [
			defineTool({
				name: "get",
				description: "Read the default and per-provider overrides.",
				parameters: obj({ thing }),
				structuredOutputSchema: Settings,
				replay: "safe",
				execute: ({ thing }, _api, context) =>
					chord(async (ctx) => {
						const ref = await getThingWith(SpeedModeKind, thing, "read", ctx);
						return answered(ref.settings.value);
					}, context),
			}),
			defineTool({
				name: "set",
				description: "Set the default or one provider. null clears an override or resets the default to off.",
				parameters: obj({ thing, ...changeFields }),
				structuredOutputSchema: Settings,
				execute: ({ thing, ...change }, _api, context) =>
					chord(async (ctx) => {
						const ref = await getThingWith(SpeedModeKind, thing, "edit", ctx);
						await ref.set(change, ctx);
						return answered(ref.settings.value);
					}, context),
			}),
			defineTool({
				name: "make",
				description: "Create a speed mode override here or in a workspace.",
				parameters: obj({ workspace: opt(WorkspaceId), mode: opt(Mode), byProvider: opt(Overrides) }),
				structuredOutputSchema: obj({ thing }),
				execute: ({ workspace, mode = initial.mode, byProvider = {} }, _api, context) =>
					chord(async (ctx) => {
						const input = { mode, byProvider };
						const thing = await makeAsAgents(here, workspace, SpeedModeKind, { name: "Speed mode", input }, ctx);
						return answered({ thing });
					}, context),
			}),
		],
	});
});
