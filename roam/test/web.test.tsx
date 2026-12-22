import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import { BACKGROUND_CONTEXT as context } from "@earendil-works/pi-roam/v1";
import type { ConversationKey, ModelChoice } from "@earendil-works/pi-roam/v1/harness";
import { builtInKindOf, type ModelId, ModelProvider, type ProviderId } from "@earendil-works/pi-roam/v1/providers";
import { AgentKind } from "@earendil-works/pi-roam/v1/sessions";
import { ids } from "@earendil-works/pi-roam/v1/testing";
import { type PageStandIns, pageStandIns, standIn, standInValue } from "@earendil-works/pi-roam/v1/testing/page";
import { useThing } from "@earendil-works/pi-roam/v1/web";
import { waitFor } from "@testing-library/dom";
import { SpeedModeControl } from "../composer.tsx";
import { SpeedModeKind } from "../contract.ts";
import { SpeedModeSettings } from "../settings.tsx";
import type { SpeedMode } from "../speed-mode.ts";
import codexFastWeb from "../web.tsx";

const pi = ids.workspace("pi");
const session = ids.session("s1");
const conversation = "c1" as ConversationKey;
const speedThing = ids.thing("sm1", SpeedModeKind);
const agentThing = ids.thing("a1", AgentKind);
const openaiKind = builtInKindOf("openai")!;
const openaiProvider = ids.thing("p-openai", openaiKind) as ProviderId;
const radiusProvider = ids.thing("p-radius", ModelProvider) as ProviderId;

type SettingsList = {
	rows: { conversation: ConversationKey; model?: ModelChoice | null }[];
	hasMore: boolean;
	total: number;
};

let page: PageStandIns;
let storedMode: ReturnType<typeof standInValue<SpeedMode>>;
let storedModel: ReturnType<typeof standInValue<ModelChoice | null>>;
let storedSettings: ReturnType<typeof standInValue<SettingsList>>;

beforeEach(async () => {
	storedMode = standInValue<SpeedMode>("off");
	storedModel = standInValue<ModelChoice | null>({
		provider: openaiProvider,
		model: "gpt-6.3-astra" as ModelId,
		thinking: "medium",
	});
	storedSettings = standInValue<SettingsList>({
		rows: [],
		hasMore: false,
		total: 0,
	});
	const emptyList = standInValue({ rows: [], hasMore: false, total: 0 });
	const emptyNull = standInValue(null);
	page = await pageStandIns(
		{
			tree: {
				workspace: pi,
				kind: ids.kind("pi.things.pi"),
				name: "Global",
				things: [
					{
						thing: openaiProvider,
						kind: openaiKind.name,
						implements: ModelProvider.name,
						name: "OpenAI",
						ticks: ["use"],
					},
					{
						thing: radiusProvider,
						kind: ids.kind("pi.radius.models"),
						implements: ModelProvider.name,
						name: "Radius",
						ticks: ["use"],
					},
				],
				children: [
					{
						workspace: session,
						kind: ids.kind("pi.sessions.session"),
						name: "Session",
						things: [
							{ thing: agentThing, kind: AgentKind.name, name: "Agent", ticks: ["read"] },
							{
								thing: speedThing,
								kind: SpeedModeKind.name,
								name: "Speed mode",
								ticks: ["read", "edit"],
							},
						],
					},
				],
			},
			serve: [
				standIn(SpeedModeKind, ({ self }) => ({
					mode: () => storedMode.watch(self),
					setMode: async ({ mode }) => {
						storedMode.set(mode);
						return mode;
					},
				})),
				standIn(
					AgentKind,
					({ self }) =>
						({
							conversations: emptyList.watch(self),
							subagents: emptyList.watch(self),
							archivedSubagents: emptyList.watch(self),
							settings: storedSettings.watch(self),
							model: storedModel.watch(self),
							location: emptyNull.watch(self),
							main: emptyNull.watch(self),
						}) as never,
				),
			],
			builtIns: ["things", "transcript", "mentions", "preferences"],
			facets: [{ name: "calesennett.codex-fast", facet: codexFastWeb }],
		},
		context,
	);
});

afterEach(() => page.close(context));

function SettingsHarness() {
	const hold = useThing(SpeedModeKind, session, speedThing, []);
	if (hold.kind !== "ready") return null;
	return (
		<SpeedModeSettings
			held={hold.held}
			kept={null}
			readOnly={false}
			route={undefined as never}
			thing={speedThing}
			workspace={session}
		/>
	);
}

describe("SpeedModeControl", () => {
	it("renders nothing outside a session", () => {
		page.render(<SpeedModeControl focus={() => {}} insert={() => {}} where={{ workspace: pi }} />);
		assert.equal(document.querySelector("[data-codex-fast-trigger]"), null);
		assert.deepEqual(page.errors, []);
	});

	it("renders nothing for non-applicable models like Gemini on Radius", async () => {
		storedModel.set({ provider: radiusProvider, model: "gemini-4-neon" as ModelId, thinking: "medium" });
		page.render(<SpeedModeControl focus={() => {}} insert={() => {}} where={{ workspace: session, session }} />);
		await waitFor(() => {
			assert.equal(document.querySelector("[data-codex-fast-trigger]"), null);
		});
		assert.deepEqual(page.errors, []);
	});

	it("falls back to session model when a conversation model override is cleared to null", async () => {
		storedSettings.set({ rows: [{ conversation, model: null }], hasMore: false, total: 1 });
		page.render(
			<SpeedModeControl focus={() => {}} insert={() => {}} where={{ workspace: session, session, conversation }} />,
		);
		await waitFor(() => {
			assert.ok(document.querySelector("[data-codex-fast-trigger='off']") !== null);
		});
		assert.deepEqual(page.errors, []);
	});

	it("shows inactive state when mode is unsupported by the current model", async () => {
		storedMode.set("ultrafast");
		page.render(<SpeedModeControl focus={() => {}} insert={() => {}} where={{ workspace: session, session }} />);
		await waitFor(() => {
			assert.ok(
				document.querySelector("[data-codex-fast-trigger='ultrafast'][data-codex-fast-active='false']") !== null,
			);
		});
		assert.deepEqual(page.errors, []);
	});

	it("shows only supported modes for Fast-only models and updates the mode when picked", async () => {
		let focused = false;
		page.render(
			<SpeedModeControl
				focus={() => {
					focused = true;
				}}
				insert={() => {}}
				where={{ workspace: session, session }}
			/>,
		);

		const trigger = await waitFor(() => {
			const el = document.querySelector<HTMLButtonElement>("[data-codex-fast-trigger='off']");
			assert.ok(el !== null, "trigger rendered for eligible OpenAI model");
			return el;
		});

		await page.user.click(trigger);
		const fastOption = await page.screen.findByText("Fast");
		assert.equal(page.screen.queryByText("Ultrafast"), null, "Ultrafast hidden for Fast-only model");
		await page.user.click(fastOption);

		await waitFor(() => {
			assert.equal(storedMode.value, "fast");
			assert.ok(document.querySelector("[data-codex-fast-trigger='fast'][data-codex-fast-active='true']") !== null);
		});
		assert.equal(focused, true);
		assert.deepEqual(page.errors, []);
	});
});

describe("SpeedModeSettings", () => {
	it("shows the current mode and updates it when picked", async () => {
		page.render(<SettingsHarness />);
		const trigger = await waitFor(() => {
			const el = document.querySelector<HTMLButtonElement>("[data-codex-fast-mode] button");
			assert.ok(el !== null, "settings picker button rendered");
			return el;
		});

		await page.user.click(trigger);
		const ultrafastOption = await page.screen.findByRole("option", { name: "Ultrafast" });
		await page.user.click(ultrafastOption);

		await waitFor(() => {
			assert.equal(storedMode.value, "ultrafast");
		});
		assert.deepEqual(page.errors, []);
	});
});
