import assert from "node:assert/strict";
import { copyFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, afterEach, beforeEach, it } from "node:test";
import { BACKGROUND_CONTEXT as context, idOf } from "@earendil-works/pi-roam/v1";
import { ids, type KindServer, kindServer } from "@earendil-works/pi-roam/v1/testing";
import { GenerationTask } from "@earendil-works/pi-roam/v1/worker";
import {
	InterfaceHarnessParts,
	type InterfaceHeld,
	type SessionObjects,
} from "@earendil-works/pi-roam/v1/worker/harness";
import { initial, SpeedModeKind } from "../contract.ts";
import pkg from "../package.json" with { type: "json" };
import { codexFastPlugin } from "../plugin.ts";
import server from "../server.ts";

const root = mkdtempSync(join(tmpdir(), "codex-fast-"));
after(() => rmSync(root, { recursive: true, force: true }));
for (const file of ["package.json", ...pkg.files]) {
	copyFileSync(new URL(`../${file}`, import.meta.url), join(root, file));
}
const session = ids.session("s1");
let k: KindServer<typeof SpeedModeKind>;

beforeEach(async () => {
	k = await kindServer({ name: codexFastPlugin.name, root, server }, SpeedModeKind, context);
});
afterEach(() => k.close());

it("seeds a single Global setting and refuses duplicate overrides", async () => {
	await assert.rejects(k.thingIn(k.pi, "Speed mode", initial), { code: "invalid" });
	const workspace = await k.workspace(session);
	await k.thingIn(workspace, "Speed mode", initial);
	await assert.rejects(k.thingIn(workspace, "Another", initial), { code: "invalid" });
});

it("edits only the requested field, even with simultaneous provider updates", async () => {
	const workspace = await k.workspace(session);
	const editor = await k.person("Ann", workspace);
	const speed = await k.thingIn(workspace, "Speed mode", initial);
	await k.holding(editor, workspace, speed, async (ref, ctx) => {
		assert.deepEqual(ref.settings?.value, { mode: "off", byProvider: {} });
		assert.ok(ref.set);
		await ref.set({ mode: "fast" }, ctx);
		await Promise.all([
			ref.set({ provider: "work", mode: "ultrafast" }, ctx),
			ref.set({ provider: "personal", mode: "off" }, ctx),
		]);
		assert.deepEqual(ref.settings?.value, { mode: "fast", byProvider: { work: "ultrafast", personal: "off" } });
		await ref.set({ provider: "personal", mode: null }, ctx);
		assert.deepEqual(ref.settings?.value, { mode: "fast", byProvider: { work: "ultrafast" } });
		await ref.set({ mode: null }, ctx);
		assert.deepEqual(ref.settings?.value, { mode: "off", byProvider: { work: "ultrafast" } });
	});
});

it("lets viewers read and session agents apply settings but neither can edit", async () => {
	const workspace = await k.workspace(session);
	const viewer = await k.person("Ann");
	const settings = { mode: "fast", byProvider: { personal: "off" } } as const;
	const speed = await k.thingIn(workspace, "Speed mode", settings);
	await k.role(workspace, speed, { kind: "person", person: viewer.person }, "viewer");
	const agent = { kind: "worker", session } as const;
	assert.ok((await k.granted(agent, workspace, speed)).includes("use"));
	for (const reader of [viewer, agent]) {
		await k.holding(reader, workspace, speed, async (ref) => {
			assert.deepEqual(ref.settings?.value, settings);
			assert.equal(ref.set, undefined);
		});
	}
});

it("does nothing when there is no Speed mode thing", async () => {
	const workspace = await k.workspace(session);
	await k.giving({ session, workspace }, [], async (part) => assert.equal(part.hooks, undefined));
});

it("applies the nearest setting to eligible requests and follows live edits without replacing the hook", async () => {
	const workspace = await k.workspace(session);
	const editor = await k.person("Ann", workspace);
	const speed = await k.thingIn(workspace, "Speed mode", initial);
	const worker = await k.worker(session);
	const [providers] = worker.contributions(InterfaceHarnessParts).flatMap(({ value }) => value);
	assert.ok(providers);
	providers.part(
		[
			{ thing: "work", kind: "pi.providers.openai" },
			{ thing: "personal", kind: "pi.providers.openai-codex" },
			{ thing: "other", kind: "pi.providers.compatible" },
		] as InterfaceHeld[],
		{} as SessionObjects,
	);

	const global = (await k.things.placesIn(k.pi, context)).find((row) => row.kind === SpeedModeKind.name);
	assert.ok(global);
	const owner = await k.person("Owner");
	await k.holding(owner, k.pi, global.thing, async (ref, ctx) => {
		await ref.set!({ mode: "fast" }, ctx);
	});
	await k.giving({ session, workspace }, [idOf(SpeedModeKind, global)!, speed], async (part) => {
		const hook = part.hooks?.find((hook) => hook.task === GenerationTask.definition.name);
		type Request = { model: { provider: string; id: string }; payload: unknown };
		const { beforeProviderRequest } = hook?.handlers as { beforeProviderRequest: (request: Request) => unknown };
		const payload = { service_tier: "auto", input: "hello" };
		const request = (provider: string, id = "gpt-6-astra", body: unknown = payload) =>
			beforeProviderRequest({ model: { provider, id }, payload: body });
		const fast = { payload: { ...payload, service_tier: "priority" } };
		const ultra = { payload: { ...payload, service_tier: "ultrafast" } };
		assert.equal(request("work"), undefined);
		await k.holding(editor, workspace, speed, async (ref, ctx) => {
			assert.ok(ref.set);
			await ref.set({ provider: "personal", mode: "fast" }, ctx);
			assert.deepEqual(request("personal"), fast);
			assert.equal(request("work"), undefined);
			await ref.set({ mode: "ultrafast" }, ctx);
			assert.deepEqual(request("work", "gpt-5.6-sol"), ultra);
			assert.deepEqual(request("personal"), fast);
			assert.equal(request("other"), undefined);
			assert.equal(request("unknown"), undefined);
			assert.equal(request("work", "gpt-6.3-astra"), undefined);
			assert.equal(request("work", "gpt-6-astra", []), undefined);
			await ref.set({ provider: "personal", mode: null }, ctx);
			assert.equal(request("personal", "gpt-5.6-sol"), undefined);
			assert.deepEqual(request("personal"), ultra);
			await ref.set({ provider: "personal", mode: "off" }, ctx);
			assert.equal(request("personal"), undefined);
			assert.deepEqual(request("work"), ultra);
			providers.part([], {} as SessionObjects);
			assert.equal(request("work"), undefined);
			assert.equal(payload.service_tier, "auto");
		});
	});
});
