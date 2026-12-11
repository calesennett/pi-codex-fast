import { readFile } from "node:fs/promises";
import { join } from "node:path";
import {
	CONFIG_DIR_NAME,
	getAgentDir,
	type ExtensionAPI,
	type ExtensionContext,
} from "@earendil-works/pi-coding-agent";

const STATUS_KEY = "fast-priority";
const SETTINGS_KEY = "pi-codex-fast";

function bothProviders(...models: string[]): string[] {
	return models.flatMap((model) => [`openai/${model}`, `openai-codex/${model}`]);
}

const FAST_MODELS = bothProviders(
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
const ULTRAFAST_MODELS = [
	"openai/gpt-5.6-sol",
	...bothProviders("gpt-6-astra", "gpt-6.1-sol", "gpt-6.2-sol", "gpt-6.2-astra"),
];

const MODE_LABEL = { fast: "Fast", ultrafast: "Ultrafast" };
type SpeedMode = "off" | "fast" | "ultrafast";

function parseSpeedMode(value: unknown): SpeedMode | undefined {
	if (value === "off" || value === "fast" || value === "ultrafast")
		return value;
}

function currentModelName(ctx: ExtensionContext): string | undefined {
	return ctx.model ? `${ctx.model.provider}/${ctx.model.id}` : undefined;
}

function serviceTier(
	mode: SpeedMode,
	model: string | undefined,
): string | undefined {
	if (!model) return;
	if (mode === "fast" && FAST_MODELS.includes(model)) return "priority";
	if (mode === "ultrafast" && ULTRAFAST_MODELS.includes(model))
		return "ultrafast";
}

function asObject(value: unknown): Record<string, unknown> | null {
	if (!value || typeof value !== "object" || Array.isArray(value)) return null;
	return value as Record<string, unknown>;
}

function speedModeFromSettings(settings: unknown): SpeedMode | undefined {
	const extensionSettings = asObject(asObject(settings)?.[SETTINGS_KEY]);
	const mode = parseSpeedMode(extensionSettings?.mode);
	if (mode !== undefined) return mode;
	const legacyEnabled = extensionSettings?.enabled;
	if (typeof legacyEnabled === "boolean") return legacyEnabled ? "fast" : "off";
}

async function readSpeedMode(path: string): Promise<SpeedMode | undefined> {
	try {
		const content = await readFile(path, "utf8");
		return speedModeFromSettings(JSON.parse(content.replace(/^\uFEFF/, "")));
	} catch (error) {
		if (asObject(error)?.code === "ENOENT") return;
		const detail = error instanceof Error ? error.message : String(error);
		throw new Error(`pi-codex-fast: failed to read ${path}: ${detail}`, {
			cause: error,
		});
	}
}

async function loadDefaultSpeedMode(ctx: ExtensionContext): Promise<SpeedMode> {
	if (ctx.isProjectTrusted()) {
		const projectMode = await readSpeedMode(
			join(ctx.cwd, CONFIG_DIR_NAME, "settings.json"),
		);
		if (projectMode !== undefined) return projectMode;
	}

	return (await readSpeedMode(join(getAgentDir(), "settings.json"))) ?? "off";
}

function loadSessionSpeedMode(ctx: ExtensionContext): SpeedMode | undefined {
	const entry = ctx.sessionManager
		.getEntries()
		.findLast(
			(entry) => entry.type === "custom" && entry.customType === SETTINGS_KEY,
		);
	if (entry?.type !== "custom") return;
	const mode = parseSpeedMode(entry.data);
	if (mode === undefined) {
		throw new RangeError(
			`pi-codex-fast: invalid mode in session entry ${entry.id}; expected off, fast, or ultrafast`,
		);
	}
	return mode;
}

export default function codexFastExtension(pi: ExtensionAPI): void {
	let speedMode: SpeedMode = "off";

	function startupSpeedMode(): SpeedMode | undefined {
		if (pi.getFlag("no-fast") === true) return "off";
		if (pi.getFlag("ultrafast") === true) return "ultrafast";
		if (pi.getFlag("fast") === true) return "fast";
	}

	function updateStatus(ctx: ExtensionContext): void {
		if (!ctx.hasUI) return;
		const label =
			speedMode === "off"
				? undefined
				: ctx.ui.theme.fg("accent", MODE_LABEL[speedMode]);
		ctx.ui.setStatus(STATUS_KEY, label);
	}

	function notifyState(ctx: ExtensionContext): void {
		if (!ctx.hasUI) return;
		if (speedMode === "off") {
			ctx.ui.notify(
				"Speed mode disabled. Requests will use the default service tier.",
				"info",
			);
			return;
		}

		const model = currentModelName(ctx);
		const state = serviceTier(speedMode, model)
			? "enabled"
			: "enabled but inactive";
		ctx.ui.notify(
			`${MODE_LABEL[speedMode]} mode ${state} (${model ?? "no active model"}).`,
			"info",
		);
	}

	for (const mode of ["fast", "ultrafast"] as const) {
		pi.registerFlag(mode, {
			description: `Start with ${mode} mode enabled`,
			type: "boolean",
			default: false,
		});
		pi.registerCommand(`codex-${mode}`, {
			description: `Toggle ${mode} mode`,
			handler: async (_args, ctx) => {
				const nextMode = speedMode === mode ? "off" : mode;
				pi.appendEntry(SETTINGS_KEY, nextMode);
				speedMode = nextMode;
				updateStatus(ctx);
				notifyState(ctx);
			},
		});
	}

	pi.registerFlag("no-fast", {
		description: "Start with Fast and Ultrafast modes disabled",
		type: "boolean",
		default: false,
	});

	pi.on("session_start", async (event, ctx) => {
		const flagMode =
			event.reason === "startup" ? startupSpeedMode() : undefined;
		speedMode = "off";
		try {
			speedMode =
				flagMode ??
				loadSessionSpeedMode(ctx) ??
				(await loadDefaultSpeedMode(ctx));
		} finally {
			updateStatus(ctx);
		}
	});

	pi.on("before_provider_request", (event, ctx) => {
		const tier = serviceTier(speedMode, currentModelName(ctx));
		if (!tier) return;
		const payload = asObject(event.payload);
		if (payload === null) return;

		return { ...payload, service_tier: tier };
	});
}
