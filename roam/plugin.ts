import { plugin } from "@earendil-works/pi-roam/v1";

export const codexFastPlugin = plugin("calesennett.codex-fast");

export function openAIProvider(kind: string | undefined) {
	if (kind === "pi.providers.openai") return "openai";
	if (kind === "pi.providers.openai-codex") return "openai-codex";
	return undefined;
}
