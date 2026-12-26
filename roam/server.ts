import { defineFacet } from "@earendil-works/pi-roam/v1";
import { thingServer } from "@earendil-works/pi-roam/v1/server";
import { initial, Mode, Overrides, SpeedModeKind, withOverride } from "./contract.ts";
import { codexFastPlugin } from "./plugin.ts";

const DefaultMode = codexFastPlugin.thingValue(SpeedModeKind, "mode", {
	version: 1,
	schema: Mode,
	empty: initial.mode,
});
const ProviderModes = codexFastPlugin.thingValue(SpeedModeKind, "by-provider", {
	version: 1,
	schema: Overrides,
	empty: initial.byProvider,
});

export default defineFacet((host) => {
	thingServer(host, SpeedModeKind, {
		values: [DefaultMode, ProviderModes],
		making: async ({ thing, input }, ctx) => {
			await DefaultMode.start(thing, input.mode, ctx);
			await ProviderModes.start(thing, input.byProvider, ctx);
		},
		implement: ({ thing, self }) => {
			const mode = DefaultMode.at(self, thing);
			const providers = ProviderModes.at(self, thing);
			return {
				settings: () => self.derive([mode.value, providers.value], ([mode, byProvider]) => ({ mode, byProvider })),
				set: ({ provider, mode: next }, ctx) =>
					provider === undefined
						? mode.update(() => next ?? initial.mode, ctx)
						: providers.update((current) => withOverride(current, provider, next), ctx),
			};
		},
	});
});
