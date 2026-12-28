import assert from "node:assert/strict";
import { afterEach, beforeEach, it } from "node:test";
import { allow, constant, BACKGROUND_CONTEXT as context, type SessionId } from "@earendil-works/pi-roam/v1";
import type { ModelChoice } from "@earendil-works/pi-roam/v1/harness";
import { builtInKindOf, ModelProvider } from "@earendil-works/pi-roam/v1/providers";
import { AgentKind, ConversationChoice } from "@earendil-works/pi-roam/v1/sessions";
import { ids } from "@earendil-works/pi-roam/v1/testing";
import { type PageStandIns, pageStandIns, standIn, standInValue } from "@earendil-works/pi-roam/v1/testing/page";
import { useThing } from "@earendil-works/pi-roam/v1/web";
import { waitFor } from "@testing-library/dom";
import { applyChange, initial, type Settings, SpeedModeKind } from "../contract.ts";
import { codexFastPlugin } from "../plugin.ts";
import { SpeedModeMake, SpeedModeSettings } from "../settings.tsx";
import web, { SpeedModeControl } from "../web.tsx";

const pi = ids.workspace("pi");
const session = ids.session("local");
const inherited = ids.session("inherited");
const localSpeed = ids.thing("local-speed", SpeedModeKind);
const globalSpeed = ids.thing("global-speed", SpeedModeKind);
const openai = ids.thing("openai", ModelProvider);
const codex = ids.thing("codex", ModelProvider);
const hidden = ids.thing("hidden", ModelProvider);
const other = ids.thing("other", ModelProvider);
const model: ModelChoice = { provider: openai, model: ids.model("gpt-6.3-astra"), thinking: "medium" };
const overrides: Settings = { mode: "fast", byProvider: { [openai]: "off", [codex]: "ultrafast" } };
const provider = { implements: ModelProvider.name, ticks: ["use"] };
const speed = { kind: SpeedModeKind.name, name: "Speed mode" };
const agent = { kind: AgentKind.name, name: "Agent", ticks: ["read"] };
const sessionKind = ids.kind("pi.sessions.session");

let page: PageStandIns;
let settings: ReturnType<typeof standInValue<Settings>>;
let main: ReturnType<typeof standInValue<ModelChoice | null>>;
let sub: ReturnType<typeof standInValue<ModelChoice | null>>;

beforeEach(async () => {
	settings = standInValue(initial);
	main = standInValue<ModelChoice | null>(model);
	sub = standInValue<ModelChoice | null>(model);
	const empty = constant({ rows: [], hasMore: false, total: 0 });
	page = await pageStandIns(
		{
			tree: {
				workspace: pi,
				kind: ids.kind("pi.things.pi"),
				name: "Global",
				things: [
					{ ...provider, thing: openai, kind: builtInKindOf("openai")!.name, name: "Work" },
					{ ...provider, thing: codex, kind: builtInKindOf("openai-codex")!.name, name: "Personal" },
					{ ...provider, thing: hidden, kind: builtInKindOf("openai")!.name, name: "Hidden", hidden: true },
					{ ...provider, thing: other, kind: ids.kind("pi.radius.models"), name: "Radius" },
					{ ...speed, thing: globalSpeed, ticks: ["read"] },
				],
				children: [
					{
						workspace: session,
						kind: sessionKind,
						name: "Local",
						things: [
							{ ...agent, thing: ids.thing("main", AgentKind) },
							{ ...speed, thing: localSpeed, ticks: ["read", "edit"] },
						],
					},
					{
						workspace: inherited,
						kind: sessionKind,
						name: "Inherited",
						makes: [SpeedModeKind.name],
						things: [{ ...agent, thing: ids.thing("another", AgentKind) }],
					},
				],
			},
			serve: [
				standIn(SpeedModeKind, ({ self }) => ({
					settings: () => settings.watch(self),
					set: async (change) => {
						settings.set(applyChange(settings.value, change));
						return null;
					},
				})),
				standIn(
					AgentKind,
					({ self }) =>
						({
							model: main.watch(self),
							location: constant(null),
							main: constant(null),
							conversations: empty,
							subagents: empty,
							archivedSubagents: empty,
							settings: empty,
						}) as never,
				),
				{
					serve(host) {
						host.serve(
							ConversationChoice,
							(_params, _principal, _admitted, self) => ({
								model: sub.watch(self),
								name: constant(null),
								archived: constant(false),
							}),
							{ admit: () => constant(allow({})) },
						);
					},
				},
			],
			builtIns: ["things", "transcript", "mentions", "preferences"],
			facets: [{ name: codexFastPlugin.name, facet: web }],
		},
		context,
	);
});
afterEach(() => page.close(context));

function composer(at: SessionId = session, focus = () => {}) {
	page.render(<SpeedModeControl focus={focus} insert={() => {}} where={{ workspace: at, session: at }} />);
}

async function pick(name: string | RegExp, option: string) {
	await page.user.click(await page.screen.findByRole("combobox", { name }));
	await page.user.click(await page.screen.findByRole("option", { name: option }));
}

it("shows nothing outside a session", () => {
	page.render(<SpeedModeControl focus={() => {}} insert={() => {}} where={{ workspace: pi }} />);
	assert.ok(page.screen.queryByRole("combobox") === null);
});

it("closes and hides the picker when the provider becomes hidden or unsupported", async () => {
	composer();
	for (const provider of [hidden, other]) {
		await page.user.click(await page.screen.findByRole("combobox"));
		await page.screen.findByRole("option", { name: "Fast" });
		main.set({ ...model, provider });
		await waitFor(() => assert.ok(page.screen.queryByRole("combobox", { hidden: true }) === null));
		main.set(model);
		const restored = await page.screen.findByRole("combobox");
		assert.equal(restored.getAttribute("aria-expanded"), "false");
	}
});

it("fills the bolt only when the conversation model supports the selected mode", async () => {
	main.set({ ...model, provider: other });
	sub.set({ ...model, provider: codex, model: ids.model("gpt-6-astra") });
	page.render(
		<SpeedModeControl
			focus={() => {}}
			insert={() => {}}
			where={{ workspace: session, session, conversation: ids.conversation("2") }}
		/>,
	);
	const bolt = async (name: string | RegExp) => {
		const trigger = await page.screen.findByRole("combobox", { name });
		return trigger.querySelector("svg path")?.getAttribute("d");
	};
	const outline = await bolt("Speed mode: Off");
	assert.ok(outline);
	await pick("Speed mode: Off", "Fast");
	const filled = await bolt("Speed mode: Fast");
	assert.ok(filled && filled !== outline);
	await pick("Speed mode: Fast", "Ultrafast");
	assert.equal(await bolt("Speed mode: Ultrafast"), filled);
	sub.set(model);
	assert.equal(await bolt(/unsupported by current model/), outline);
});

it("offers only supported modes, edits the session default and restores composer focus", async () => {
	const field = document.body.appendChild(document.createElement("textarea"));
	composer(session, () => field.focus());
	await page.user.click(await page.screen.findByRole("combobox", { name: "Speed mode: Off" }));
	const fast = await page.screen.findByRole("option", { name: "Fast" });
	assert.ok(page.screen.queryByRole("option", { name: "Ultrafast" }) === null);
	await page.user.click(fast);
	await page.screen.findByRole("combobox", { name: "Speed mode: Fast", expanded: false });
	assert.equal(settings.value.mode, "fast");
	await page.user.keyboard("hello");
	assert.equal(field.value, "hello");
});

it("closes the speed picker on Back", async () => {
	composer();
	window.history.pushState(null, "", "/next");
	const trigger = await page.screen.findByRole("combobox");
	await page.user.click(trigger);
	await page.screen.findByRole("option", { name: "Fast" });
	page.back();
	await waitFor(() => assert.equal(trigger.getAttribute("aria-expanded"), "false"));
});

it("updates just the selected provider if it has an override", async () => {
	settings.set(overrides);
	composer();
	await pick("Speed mode: Off", "Fast");
	await waitFor(() =>
		assert.deepEqual(settings.value, { mode: "fast", byProvider: { [openai]: "fast", [codex]: "ultrafast" } }),
	);
});

for (const [scenario, start, expected] of [
	[
		"default",
		{ mode: "off", byProvider: { [codex]: "ultrafast" } },
		{ mode: "fast", byProvider: { [codex]: "ultrafast" } },
	],
	["provider", overrides, { mode: "fast", byProvider: { [openai]: "fast", [codex]: "ultrafast" } }],
] as const) {
	it(`copies the inherited settings when changing the session ${scenario}`, async () => {
		settings.set(start);
		composer(inherited);
		await pick("Speed mode: Off", "Fast");
		await waitFor(() => {
			const make = page.log.calls.find((call) => call.method === "makeThing");
			assert.deepEqual((make?.args as { input?: unknown })?.input, expected);
		});
		assert.deepEqual(settings.value, start);
	});
}

function SettingsPanel({ readOnly = false }) {
	const hold = useThing(SpeedModeKind, session, localSpeed, []);
	return (
		hold.kind === "ready" && (
			<SpeedModeSettings
				held={hold.held}
				kept={null}
				readOnly={readOnly}
				route={undefined as never}
				thing={localSpeed}
				workspace={session}
			/>
		)
	);
}

it("edits and clears overrides in Settings, showing only eligible providers", async () => {
	page.render(<SettingsPanel />);
	await pick(/^Service tier/, "Ultrafast");
	await pick(/^Work/, "Off");
	await waitFor(() => assert.deepEqual(settings.value, { mode: "ultrafast", byProvider: { [openai]: "off" } }));
	assert.ok(page.screen.queryByText("Hidden") === null);
	assert.ok(page.screen.queryByText("Radius") === null);
	await pick(/^Work/, "Default (Ultrafast)");
	await waitFor(() => assert.deepEqual(settings.value.byProvider, {}));
});

it("renders inherited settings read-only", async () => {
	page.render(<SettingsPanel readOnly />);
	await page.screen.findByText("Work");
	assert.ok(page.screen.queryByRole("combobox") === null);
});

it("prefills Override here without mutating the source", async () => {
	settings.set(overrides);
	let input: Settings | undefined;
	page.render(
		<SpeedModeMake
			workspace={inherited}
			overrides={globalSpeed}
			blocked={false}
			onState={(state) => {
				if (state.kind === "ready") input = state.input;
			}}
		/>,
	);
	await waitFor(() => assert.deepEqual(input, overrides));
	await pick(/^Work/, "Default (Fast)");
	await waitFor(() => assert.deepEqual(input, { mode: "fast", byProvider: { [codex]: "ultrafast" } }));
	assert.deepEqual(settings.value, overrides);
});
