import { codexFastPlugin } from "./plugin.ts";

export const messages = codexFastPlugin.messages({
	en: {
		kindTitle: "Speed mode",
		modeLabel: "Service tier",
		modeHint: "Applies Fast (priority) or Ultrafast service tiers to eligible OpenAI models.",
		modeOff: "Off",
		modeFast: "Fast",
		modeUltrafast: "Ultrafast",
		commandFast: "Toggle Fast mode",
		commandUltrafast: "Toggle Ultrafast mode",
		composerTriggerOff: "Speed",
		composerOff: "Speed mode: Off",
		composerActive: (mode: string) => `${mode} mode (active)`,
		composerInactive: (mode: string) => `${mode} mode (inactive for current model)`,
		tickRead: "Read speed mode",
		tickUse: "Apply speed mode to agent requests",
		tickEdit: "Change speed mode",
	},
});
