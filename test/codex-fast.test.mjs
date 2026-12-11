import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import codexFast from "../extensions/codex-fast.ts";

function session(flags = {}) {
	const events = {},
		commands = {},
		entries = [],
		notices = [];
	let status;
	codexFast({
		on: (name, handler) => {
			events[name] = handler;
		},
		registerCommand: (name, command) => {
			commands[name] = command.handler;
		},
		registerFlag: () => {},
		getFlag: (name) => flags[name],
		appendEntry: (customType, data) =>
			entries.push({ type: "custom", customType, data }),
	});
	const ctx = {
		hasUI: true,
		sessionManager: { getEntries: () => entries },
		ui: {
			theme: { fg: (_, label) => label },
			setStatus: (_, label) => {
				status = label;
			},
			notify: (message) => notices.push(message),
		},
	};
	return {
		ctx,
		entries,
		notices,
		get status() {
			return status;
		},
		start: (reason = "startup") => events.session_start({ reason }, ctx),
		toggle: (mode) => commands[`codex-${mode}`]("", ctx),
		request: (payload) => events.before_provider_request({ payload }, ctx),
	};
}

test("flags affect startup only; toggles save the mode, including off", async () => {
	const flags = { fast: true, ultrafast: true, "no-fast": true };
	const s = session(flags);
	await s.start();
	assert.equal(s.status, undefined);
	flags["no-fast"] = false;
	await s.start();
	assert.equal(s.status, "Ultrafast");
	assert.deepEqual(s.entries, []);
	await s.toggle("fast");
	assert.equal(s.status, "Fast");
	assert.match(s.notices.at(-1), /enabled but inactive \(no active model\)/);
	await s.toggle("fast");
	assert.deepEqual(
		s.entries.map((entry) => entry.data),
		["fast", "off"],
	);
	await s.start();
	assert.equal(s.status, "Ultrafast");
	await s.start("resume");
	assert.equal(s.status, undefined);
});

test("requests use the selected tier only for eligible provider/model pairs", async () => {
	const s = session({ fast: true });
	const payload = { model: "unchanged", service_tier: "auto" };
	s.ctx.model = { provider: "openai-codex", id: "gpt-5.6-sol" };
	await s.start();
	assert.deepEqual(s.request(payload), {
		...payload,
		service_tier: "priority",
	});
	await s.toggle("ultrafast");
	assert.match(
		s.notices.at(-1),
		/enabled but inactive \(openai-codex\/gpt-5\.6-sol\)/,
	);
	assert.equal(s.request(payload), undefined);
	s.ctx.model.provider = "openai";
	assert.deepEqual(s.request(payload), {
		...payload,
		service_tier: "ultrafast",
	});
	for (const value of [null, "text", []])
		assert.equal(s.request(value), undefined);
	s.ctx.model.provider = "other";
	assert.equal(s.request(payload), undefined);
	s.ctx.model = { provider: "openai-codex", id: "gpt-6-astra" };
	assert.deepEqual(s.request(payload), {
		...payload,
		service_tier: "ultrafast",
	});
	s.ctx.hasUI = false;
	delete s.ctx.ui;
	await s.toggle("ultrafast");
	assert.equal(s.request(payload), undefined);
	assert.equal(payload.service_tier, "auto");
});

test("gpt-6.3-astra uses priority for both OpenAI providers in Fast mode only", async () => {
	const s = session({ fast: true });
	const payload = { service_tier: "auto" };
	await s.start();
	for (const provider of ["openai", "openai-codex"]) {
		s.ctx.model = { provider, id: "gpt-6.3-astra" };
		assert.deepEqual(s.request(payload), { service_tier: "priority" });
	}
	await s.toggle("ultrafast");
	for (const provider of ["openai", "openai-codex"]) {
		s.ctx.model = { provider, id: "gpt-6.3-astra" };
		assert.equal(s.request(payload), undefined);
	}
});

function settingsSession(t) {
	const dir = mkdtempSync(join(tmpdir(), "pi-codex-fast-"));
	const previous = process.env.PI_CODING_AGENT_DIR;
	process.env.PI_CODING_AGENT_DIR = dir;
	t.after(() => {
		if (previous === undefined) delete process.env.PI_CODING_AGENT_DIR;
		else process.env.PI_CODING_AGENT_DIR = previous;
		rmSync(dir, { recursive: true, force: true });
	});
	const s = session();
	s.ctx.cwd = dir;
	s.ctx.isProjectTrusted = () => true;
	s.ctx.model = { provider: "openai", id: "gpt-6-astra" };
	mkdirSync(join(dir, ".pi"));
	return {
		s,
		project: join(dir, ".pi/settings.json"),
		setGlobal: (mode) =>
			writeFileSync(
				join(dir, "settings.json"),
				JSON.stringify({ "pi-codex-fast": { mode } }),
			),
	};
}

test("saved session > trusted project > global > off", async (t) => {
	const { s, project, setGlobal } = settingsSession(t);
	await s.start();
	assert.equal(s.status, undefined);
	setGlobal("ultrafast");
	await s.start();
	assert.equal(s.status, "Ultrafast");
	writeFileSync(project, '\uFEFF{"pi-codex-fast":{"enabled":true}}');
	await s.start();
	assert.equal(s.status, "Fast");
	s.ctx.isProjectTrusted = () => false;
	await s.start();
	assert.equal(s.status, "Ultrafast");
	await s.toggle("ultrafast");
	s.ctx.isProjectTrusted = () => true;
	await s.start("reload");
	assert.equal(s.status, undefined);
});

for (const [name, mode, expectedCause] of [
	["malformed JSON", 0o600, "SyntaxError"],
	["permission denied", 0, "EACCES"],
]) {
	test(`project settings: ${name} reports the path and disables the tier`, {
		skip:
			mode === 0 && (process.platform === "win32" || process.getuid?.() === 0),
	}, async (t) => {
		const { s, project, setGlobal } = settingsSession(t);
		setGlobal("ultrafast");
		await s.start();
		assert.equal(s.request({}).service_tier, "ultrafast");
		writeFileSync(project, "invalid JSON", { mode });
		await assert.rejects(s.start("reload"), (error) => {
			assert.ok(error.message.includes(project));
			assert.equal(error.cause.code ?? error.cause.name, expectedCause);
			return true;
		});
		assert.equal(s.status, undefined);
		assert.equal(s.request({}), undefined);
	});
}

test("restoring a corrupt session entry disables Fast instead of using the global default", async (t) => {
	const { s, setGlobal } = settingsSession(t);
	setGlobal("fast");
	await s.start();
	assert.equal(s.request({}).service_tier, "priority");
	s.entries.push({
		type: "custom",
		customType: "pi-codex-fast",
		id: "bad-entry",
		data: "invalid",
	});
	await assert.rejects(s.start("reload"), {
		name: "RangeError",
		message: /bad-entry/,
	});
	assert.equal(s.status, undefined);
	assert.equal(s.request({}), undefined);
});
