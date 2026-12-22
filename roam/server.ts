import { defineFacet } from "@earendil-works/pi-roam/v1";
import { thingServer } from "@earendil-works/pi-roam/v1/server";
import { DEFAULT_SPEED_MODE, SpeedModeKind, SpeedModeSchema } from "./contract.ts";
import { codexFastPlugin } from "./plugin.ts";

const ModeValue = codexFastPlugin.thingValue(SpeedModeKind, "mode", {
	version: 1,
	schema: SpeedModeSchema,
	empty: DEFAULT_SPEED_MODE,
});

export default defineFacet((host) => {
	thingServer(host, SpeedModeKind, {
		values: [ModeValue],
		implement: ({ thing, self }) => {
			const mode = ModeValue.at(self, thing);
			return {
				mode: () => mode.value,
				setMode: async ({ mode: next }, ctx) => {
					await mode.update(() => next, ctx);
					return next;
				},
			};
		},
		making: async ({ thing, input }, ctx) => {
			await ModeValue.start(thing, input.mode ?? DEFAULT_SPEED_MODE, ctx);
		},
	});
});
