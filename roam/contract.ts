import { admin, editor, type IdOf, method, obj, oneOf, opt, str, viewer } from "@earendil-works/pi-roam/v1";
import { messages } from "./messages.ts";
import { codexFastPlugin } from "./plugin.ts";
import { SPEED_MODES, type SpeedMode } from "./speed-mode.ts";

export type { SpeedMode };

export const SpeedModeSchema = oneOf(...SPEED_MODES);

export const DEFAULT_SPEED_MODE: SpeedMode = "off";

export const SpeedModeInput = obj({
	mode: opt(SpeedModeSchema),
});

export const SpeedModeKind = codexFastPlugin.thing("speed-mode", {
	version: 1,
	override: true,
	make: { atLeast: { people: editor, agents: admin } },
	state: { mode: SpeedModeSchema },
	methods: {
		setMode: method(obj({ mode: SpeedModeSchema }), SpeedModeSchema),
	},
	ticks: {
		read: { label: messages.message("tickRead"), gives: ["mode"], atLeast: viewer },
		use: { label: messages.message("tickUse"), for: "agents", gives: ["read"], atLeast: viewer },
		edit: {
			label: messages.message("tickEdit"),
			gives: ["read", "setMode"],
			atLeast: { people: editor, agents: admin },
		},
	},
	input: SpeedModeInput,
	seed: { name: "Speed mode", input: {} },
});

export type SpeedModeId = IdOf<typeof SpeedModeKind>;
export const SpeedModeId = str<SpeedModeId>();
