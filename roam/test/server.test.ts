import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as context, until } from "@earendil-works/pi-roam/v1";
import { ids, type KindServer, kindServer, within } from "@earendil-works/pi-roam/v1/testing";
import { SpeedModeKind } from "../contract.ts";
import { codexFastPlugin } from "../plugin.ts";
import codexFastServer from "../server.ts";

const ROOT = fileURLToPath(new URL("../", import.meta.url));

let k: KindServer<typeof SpeedModeKind>;
beforeEach(async () => {
	k = await kindServer({ name: codexFastPlugin.name, root: ROOT, server: codexFastServer }, SpeedModeKind, context);
});
afterEach(() => k.close());

describe("SpeedModeKind on the server", () => {
	it("seeds one thing at Pi and rejects a second override in the same place", async () => {
		await assert.rejects(() => k.thingIn(k.pi), { code: "invalid" });
	});

	it("starts off in a child workspace and lets an Editor change the mode", async () => {
		const workspace = await k.workspace(ids.session("s1"));
		const ann = await k.person("Ann", workspace);
		const speed = await k.thingIn(workspace);

		await k.holding(ann, workspace, speed, async (ref, ctx) => {
			await until(ref.mode!, (mode) => mode === "off", within("default mode", ctx));
			assert.equal(await ref.setMode!({ mode: "fast" }, ctx), "fast");
			await until(ref.mode!, (mode) => mode === "fast", within("fast mode", ctx));
			assert.equal(await ref.setMode!({ mode: "ultrafast" }, ctx), "ultrafast");
			await until(ref.mode!, (mode) => mode === "ultrafast", within("ultrafast mode", ctx));
			assert.equal(await ref.setMode!({ mode: "off" }, ctx), "off");
			await until(ref.mode!, (mode) => mode === "off", within("off mode", ctx));
		});
	});

	it("starts with input.mode and lets a Viewer read without edit access", async () => {
		const workspace = await k.workspace(ids.session("s2"));
		const ann = await k.person("Ann");
		const speed = await k.thingIn(workspace, "Speed mode", { mode: "fast" });
		await k.role(workspace, speed, { kind: "person", person: ann.person }, "viewer");

		await k.holding(ann, workspace, speed, async (ref, ctx) => {
			assert.equal(ref.setMode, undefined);
			await until(ref.mode!, (mode) => mode === "fast", within("initial fast mode", ctx));
		});
	});

	it("gives a session agent Editor read and use ticks, but not edit", async () => {
		const session = ids.session("s3");
		const workspace = await k.workspace(session);
		const speed = await k.thingIn(workspace, "Speed mode", { mode: "fast" });
		const agent = { kind: "worker" as const, session };

		const granted = await k.granted(agent, workspace, speed);
		assert.ok(granted.includes("read"));
		assert.ok(granted.includes("use"));
		assert.ok(!granted.includes("edit"));

		await k.holding(agent, workspace, speed, async (ref, ctx) => {
			assert.equal(ref.setMode, undefined);
			await until(ref.mode!, (mode) => mode === "fast", within("agent fast mode", ctx));
		});
	});
});
