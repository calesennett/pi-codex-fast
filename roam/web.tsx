import { Dropdown } from "@earendil-works/elanor-react";
import { defineFacet, idOf, type SessionId, Translations } from "@earendil-works/pi-roam/v1";
import type { ModelChoice } from "@earendil-works/pi-roam/v1/harness";
import { ModelProvider } from "@earendil-works/pi-roam/v1/providers";
import { ConversationChoice } from "@earendil-works/pi-roam/v1/sessions";
import {
	BoltIcon,
	type Command,
	command,
	thingPage,
	useAction,
	useCommand,
	useHeld,
	useMakeIn,
	useMessages,
	usePopup,
	useThing,
	useThings,
	useWorkspace,
} from "@earendil-works/pi-roam/v1/web";
import { useSessionAgent } from "@earendil-works/pi-roam/v1/web/sessions";
import { type ComposerButtonProps, composerPart } from "@earendil-works/pi-roam/v1/web/transcript";
import styles from "./composer.module.css";
import { applyChange, initial, SpeedModeKind } from "./contract.ts";
import { messages } from "./messages.ts";
import { codexFastPlugin, openAIProvider } from "./plugin.ts";
import { SpeedModeMake, SpeedModeSettings } from "./settings.tsx";
import { type ActiveSpeedMode, modelKey, type SpeedMode, supportedModes, toggleSpeedMode } from "./speed-mode.ts";

const toggleFast: Command = {
	id: codexFastPlugin.id("toggle-fast"),
	title: messages.message("commandFast"),
	icon: BoltIcon,
};
const toggleUltrafast: Command = {
	id: codexFastPlugin.id("toggle-ultrafast"),
	title: messages.message("commandUltrafast"),
	icon: BoltIcon,
};

function useSessionSpeed(session: SessionId, providerId: string) {
	const { t } = useMessages(messages);
	const list = useThings(session, { kind: SpeedModeKind });
	const rows = list.kind === "ready" ? list.rows : undefined;
	const row = rows?.findLast((row) => !row.hidden);
	const hasLocal = rows?.some((row) => row.from === null);
	const current = useThing(SpeedModeKind, session, row && idOf(SpeedModeKind, row), ["settings"]);
	const workspace = useWorkspace(hasLocal === false ? session : undefined, ["makes"]);
	const held = current.kind === "ready" ? current.held : undefined;
	const place = workspace.kind === "ready" ? workspace.held : undefined;
	const action = useAction(hasLocal ? held : place);
	const make = useMakeIn();

	const ready = rows !== undefined && (!row || held !== undefined);
	const settings = held?.data.settings ?? initial;
	const override = settings.byProvider[providerId];
	const mode = override ?? settings.mode;
	const edit = row?.from === null ? held?.can.edit : undefined;
	const canWrite = !!edit || !!place?.data.makes.includes(SpeedModeKind.name);

	function setMode(next: SpeedMode) {
		if (!canWrite || next === mode) return;
		const change = { provider: override === undefined ? undefined : providerId, mode: next };
		if (edit) return action.run((ctx) => edit.set(change, ctx));
		const input = applyChange(settings, change);
		return action.run((ctx) => make(session, SpeedModeKind, { name: t("kindTitle"), input }, ctx));
	}

	return { ready, mode, canWrite, setMode, pending: action.pending, error: action.error };
}

type Props = { session: SessionId; focus: () => void };

export function SpeedModeControl({ where: { session, conversation }, focus }: ComposerButtonProps) {
	const params = session && conversation ? { session, conversation } : undefined;
	const own = useHeld(ConversationChoice, params, ["model"]);
	if (!session) return null;
	if (!conversation) return <SessionDefault session={session} focus={focus} />;
	const model = own.kind === "ready" && own.held.data.model;
	return model ? <SpeedPicker session={session} focus={focus} model={model} /> : null;
}

function SessionDefault({ session, focus }: Props) {
	const agent = useSessionAgent(session, ["model"]);
	const model = agent.kind === "ready" && agent.held.data.model;
	return model ? <SpeedPicker session={session} focus={focus} model={model} /> : null;
}

function SpeedPicker({ session, focus, model }: Props & { model: ModelChoice }) {
	const providers = useThings(session, { kind: ModelProvider });
	const row =
		providers.kind === "ready"
			? providers.rows.find((row) => !row.hidden && row.thing === model.provider)
			: undefined;
	const provider = openAIProvider(row?.kind);
	const supported = supportedModes(provider && modelKey(provider, model.model));
	const speed = useSessionSpeed(session, model.provider);
	if (!speed.ready || supported.length === 0 || (!speed.canWrite && speed.mode === "off")) return null;
	return <SpeedDropdown speed={speed} supported={supported} focus={focus} />;
}

type DropdownProps = {
	speed: ReturnType<typeof useSessionSpeed>;
	supported: readonly ActiveSpeedMode[];
	focus: () => void;
};

function SpeedDropdown({ speed, supported, focus }: DropdownProps) {
	const { t } = useMessages(messages);
	const popup = usePopup();
	const { mode, canWrite, setMode, pending, error } = speed;
	const disabled = !canWrite || pending;

	function toggle(target: ActiveSpeedMode) {
		if (disabled || (mode !== target && !supported.includes(target))) return undefined;
		return () => setMode(toggleSpeedMode(mode, target));
	}
	useCommand(toggleFast, toggle("fast"));
	useCommand(toggleUltrafast, toggle("ultrafast"));

	const options: SpeedMode[] = ["off", ...supported];
	const unsupported = !options.includes(mode);
	const active = mode !== "off" && !unsupported;
	if (unsupported) options.push(mode);
	const status = unsupported ? t("composerInactive", t(mode)) : t("composerMode", t(mode));
	const title = error ? `${status} — ${error}` : status;

	return (
		<Dropdown.Root<SpeedMode>
			disabled={disabled}
			value={mode}
			open={popup.open}
			onOpenChange={(open, { reason }) => {
				popup.onOpenChange(open);
				if (!open && ["item-press", "escape-key", "trigger-press"].includes(reason)) queueMicrotask(focus);
			}}
			onValueChange={(next) => {
				if (next !== null) void setMode(next);
			}}
		>
			<Dropdown.Trigger
				aria-label={title}
				title={title}
				className={styles.trigger}
				data-active={active}
				density="compact"
				variant="ghost"
			>
				<span>
					{active ? (
						<svg aria-hidden="true" className={styles.icon} fill="currentColor" viewBox="0 -960 960 960">
							<path d="M336-96l48-264H192l324-504h72l-36 312h216L408-96h-72Z" />
						</svg>
					) : (
						<BoltIcon aria-hidden="true" className={styles.icon} />
					)}
					{mode === "off" ? t("composerTriggerOff") : t(mode)}
				</span>
			</Dropdown.Trigger>
			<Dropdown.Portal>
				<Dropdown.Positioner>
					<Dropdown.Popup finalFocus={false}>
						<Dropdown.List>
							{options.map((option) => (
								<Dropdown.Item key={option} value={option}>
									<Dropdown.ItemText>{t(option)}</Dropdown.ItemText>
									<Dropdown.ItemIndicator />
								</Dropdown.Item>
							))}
						</Dropdown.List>
					</Dropdown.Popup>
				</Dropdown.Positioner>
			</Dropdown.Portal>
		</Dropdown.Root>
	);
}

export default defineFacet((_host, self) => {
	thingPage(self, SpeedModeKind, {
		title: messages.message("kindTitle"),
		icon: BoltIcon,
		views: [],
		configuration: true,
		make: { component: SpeedModeMake },
		settings: { component: SpeedModeSettings },
	});

	composerPart(self, {
		slot: "footer",
		part: codexFastPlugin.id("speed-mode"),
		component: SpeedModeControl,
	});

	command(self, toggleFast);
	command(self, toggleUltrafast);
	self.contribute(Translations, messages.translations);
});
