import {
	admin,
	editor,
	map,
	method,
	nul,
	obj,
	oneOf,
	opt,
	type Static,
	str,
	union,
	viewer,
} from "@earendil-works/pi-roam/v1";
import { messages } from "./messages.ts";
import { codexFastPlugin } from "./plugin.ts";
import { SPEED_MODES, type SpeedMode } from "./speed-mode.ts";

export const Mode = oneOf(...SPEED_MODES);
export const Overrides = map(Mode);
export const Settings = obj({ mode: Mode, byProvider: Overrides });
export type Settings = Static<typeof Settings>;
export const initial: Settings = { mode: "off", byProvider: {} };

export const changeFields = { provider: opt(str({ min: 1 })), mode: union([Mode, nul()]) };
const Change = obj(changeFields);
export type Change = Static<typeof Change>;

export function withOverride(current: Settings["byProvider"], provider: string, mode: SpeedMode | null) {
	const next = { ...current };
	if (mode === null) delete next[provider];
	else next[provider] = mode;
	return next;
}

export function applyChange(settings: Settings, { provider, mode }: Change): Settings {
	return provider === undefined
		? { ...settings, mode: mode ?? initial.mode }
		: { ...settings, byProvider: withOverride(settings.byProvider, provider, mode) };
}

const editors = { people: editor, agents: admin } as const;

export const SpeedModeKind = codexFastPlugin.thing("speed-mode", {
	version: 1,
	override: true,
	make: { atLeast: editors },
	state: { settings: Settings },
	methods: { set: method(Change) },
	ticks: {
		read: { label: messages.message("tickRead"), gives: ["settings"], atLeast: viewer },
		use: { label: messages.message("tickUse"), for: "agents", gives: ["read"], atLeast: viewer },
		edit: { label: messages.message("tickEdit"), gives: ["read", "set"], atLeast: editors },
	},
	input: Settings,
	seed: { name: "Speed mode", input: initial },
});
