import { codexFastPlugin } from "./plugin.ts";

export const messages = codexFastPlugin.messages({
	en: {
		kindTitle: "Speed mode",
		modeLabel: "Service tier",
		modeHint: "Applies Fast (priority) or Ultrafast service tiers to eligible OpenAI models.",
		providerDefault: (mode: string) => `Default (${mode})`,
		providerHint: "Override service tier for this model provider.",
		off: "Off",
		fast: "Fast",
		ultrafast: "Ultrafast",
		commandFast: "Toggle Fast mode",
		commandUltrafast: "Toggle Ultrafast mode",
		composerTriggerOff: "Speed",
		composerMode: (mode: string) => `Speed mode: ${mode}`,
		composerInactive: (mode: string) => `Speed mode: ${mode} (unsupported by current model)`,
		tickRead: "Read speed mode",
		tickUse: "Apply speed mode to agent requests",
		tickEdit: "Change speed mode",
	},
});
