export const ACTIVE_SPEED_MODES = ["fast", "ultrafast"] as const;
export const SPEED_MODES = ["off", ...ACTIVE_SPEED_MODES] as const;
export type ActiveSpeedMode = (typeof ACTIVE_SPEED_MODES)[number];
export type SpeedMode = (typeof SPEED_MODES)[number];
export type ServiceTier = "priority" | "ultrafast";

function bothProviders(...models: string[]): readonly string[] {
	return models.flatMap((model) => [`openai/${model}`, `openai-codex/${model}`]);
}

const FAST_MODELS: readonly string[] = bothProviders(
	"gpt-5.4",
	"gpt-5.5",
	"gpt-5.6-sol",
	"gpt-5.6-terra",
	"gpt-5.6-luna",
	"gpt-6-astra",
	"gpt-6-sol",
	"gpt-6-luna",
	"gpt-6.1-sol",
	"gpt-6.1-terra",
	"gpt-6.2-sol",
	"gpt-6.2-astra",
	"gpt-6.3-astra",
);

const ULTRAFAST_MODELS: readonly string[] = [
	"openai/gpt-5.6-sol",
	...bothProviders("gpt-6-astra", "gpt-6.1-sol", "gpt-6.2-sol", "gpt-6.2-astra"),
];

export function parseSpeedMode(value: unknown): SpeedMode | undefined {
	if (value === "off" || value === "fast" || value === "ultrafast") {
		return value;
	}
	return undefined;
}

export function toggleSpeedMode(current: SpeedMode, target: ActiveSpeedMode): SpeedMode {
	return current === target ? "off" : target;
}

export function modelKey(provider: string, modelId: string): string {
	return `${provider}/${modelId}`;
}

export function serviceTier(mode: SpeedMode, model: string | undefined): ServiceTier | undefined {
	if (!model) return undefined;
	if (mode === "fast" && FAST_MODELS.includes(model)) return "priority";
	if (mode === "ultrafast" && ULTRAFAST_MODELS.includes(model)) {
		return "ultrafast";
	}
	return undefined;
}

export function supportedModes(model: string | undefined): readonly ActiveSpeedMode[] {
	if (!model) return [];
	return ACTIVE_SPEED_MODES.filter((mode) => serviceTier(mode, model) !== undefined);
}

export function applyServiceTier(payload: unknown, tier: ServiceTier | undefined): Record<string, unknown> | undefined {
	if (!tier || !payload || typeof payload !== "object" || Array.isArray(payload)) {
		return undefined;
	}
	return { ...(payload as Record<string, unknown>), service_tier: tier };
}
