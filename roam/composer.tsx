import { Dropdown } from "@earendil-works/elanor-react";
import { idOf, type SessionId } from "@earendil-works/pi-roam/v1";
import type { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import { ModelProvider } from "@earendil-works/pi-roam/v1/providers";
import {
	BoltIcon,
	type Command,
	useAction,
	useCommand,
	useMakeIn,
	useMessages,
	useThing,
	useThings,
	useWorkspace,
} from "@earendil-works/pi-roam/v1/web";
import { useSessionAgent } from "@earendil-works/pi-roam/v1/web/sessions";
import type { ComposerButtonProps } from "@earendil-works/pi-roam/v1/web/transcript";
import styles from "./composer.module.css";
import { DEFAULT_SPEED_MODE, SpeedModeKind } from "./contract.ts";
import { messages } from "./messages.ts";
import { codexFastPlugin, providerTypeFromKind } from "./plugin.ts";
import {
	type ActiveSpeedMode,
	modelKey,
	type SpeedMode,
	serviceTier,
	supportedModes,
	toggleSpeedMode,
} from "./speed-mode.ts";

export const ToggleFastCommand: Command = {
	id: codexFastPlugin.id("toggle-fast"),
	title: messages.message("commandFast"),
	icon: BoltIcon,
};

export const ToggleUltrafastCommand: Command = {
	id: codexFastPlugin.id("toggle-ultrafast"),
	title: messages.message("commandUltrafast"),
	icon: BoltIcon,
};

const READ_MODE = ["mode"] as const;
const READ_MODEL_ONLY = ["model"] as const;
const READ_AGENT_MODEL = ["model", "settings"] as const;
const READ_MAKES = ["makes"] as const;

function FilledBoltIcon({ className }: { readonly className?: string }) {
	return (
		<svg aria-hidden="true" className={className} fill="currentColor" viewBox="0 -960 960 960">
			<path d="M336-96l48-264H192l324-504h72l-36 312h216L408-96h-72Z" />
		</svg>
	);
}

function useSessionSpeedMode(session: SessionId) {
	const { t } = useMessages(messages);
	const list = useThings(session, { kind: SpeedModeKind });
	const row = list.kind === "ready" ? list.rows.findLast((each) => !each.hidden) : undefined;
	const hasLocal = list.kind === "ready" && list.rows.some((each) => each.from === null);
	const thing = row === undefined ? undefined : idOf(SpeedModeKind, row);
	const livesHere = row !== undefined && row.from === null;

	const hold = useThing(SpeedModeKind, session, thing, READ_MODE);
	const mode: SpeedMode = hold.kind === "ready" ? hold.held.data.mode : DEFAULT_SPEED_MODE;
	const edit = livesHere && hold.kind === "ready" ? hold.held.can.edit : undefined;
	const editing = useAction(hold.kind === "ready" ? hold.held : undefined);

	const workspace = useWorkspace(list.kind === "ready" && !hasLocal ? session : undefined, READ_MAKES);
	const canMake = !hasLocal && workspace.kind === "ready" && workspace.held.data.makes.includes(SpeedModeKind.name);
	const making = useAction(workspace.kind === "ready" ? workspace.held : undefined);
	const makeIn = useMakeIn();

	const canWrite = edit !== undefined || canMake;
	const pending = editing.pending || making.pending;
	const error = editing.error ?? making.error;

	function setMode(next: SpeedMode) {
		if (next === mode) return undefined;
		if (edit !== undefined) {
			return editing.run((ctx) => edit.setMode({ mode: next }, ctx));
		}
		if (canMake) {
			return making.run((ctx) =>
				makeIn(session, SpeedModeKind, { name: t("kindTitle"), input: { mode: next } }, ctx),
			);
		}
		return undefined;
	}

	return {
		ready: list.kind === "ready" && (thing === undefined || hold.kind === "ready"),
		mode,
		canWrite,
		pending,
		error,
		setMode,
	};
}

function useConversationModelKey(session: SessionId, conversation: ConversationKey | undefined): string | undefined {
	const providers = useThings(session, { kind: ModelProvider });
	const agent = useSessionAgent(session, conversation === undefined ? READ_MODEL_ONLY : READ_AGENT_MODEL);
	if (providers.kind !== "ready" || agent.kind !== "ready") return undefined;

	const conversationModel =
		conversation !== undefined && "settings" in agent.held.data
			? agent.held.data.settings.rows.find((entry) => entry.conversation === conversation)?.model
			: undefined;
	const choice = conversationModel ?? agent.held.data.model;
	if (choice === null) return undefined;

	const providerRow = providers.rows.find((row) => row.thing === choice.provider);
	const providerType = providerRow === undefined ? undefined : providerTypeFromKind(providerRow.kind);
	return providerType === undefined ? undefined : modelKey(providerType, choice.model);
}

export function SpeedModeControl({ where, focus }: ComposerButtonProps) {
	if (where.session === undefined) return null;
	return <SessionSpeedModeControl conversation={where.conversation} focus={focus} session={where.session} />;
}

function SessionSpeedModeControl({
	session,
	conversation,
	focus,
}: {
	readonly session: SessionId;
	readonly conversation: ConversationKey | undefined;
	readonly focus: () => void;
}) {
	const { t } = useMessages(messages);
	const { ready, mode, canWrite, pending, error, setMode } = useSessionSpeedMode(session);
	const currentModel = useConversationModelKey(session, conversation);
	const supported = supportedModes(currentModel);

	const canToggle = ready && canWrite && !pending;
	const toggle = (target: ActiveSpeedMode) => setMode(toggleSpeedMode(mode, target));

	useCommand(
		ToggleFastCommand,
		canToggle && (supported.includes("fast") || mode === "fast") ? () => toggle("fast") : undefined,
	);
	useCommand(
		ToggleUltrafastCommand,
		canToggle && (supported.includes("ultrafast") || mode === "ultrafast") ? () => toggle("ultrafast") : undefined,
	);

	if (!ready || supported.length === 0 || (!canWrite && mode === "off")) return null;

	const options: SpeedMode[] = ["off", ...supported];
	if (!options.includes(mode)) options.push(mode);

	const labels: Record<SpeedMode, string> = {
		off: t("modeOff"),
		fast: t("modeFast"),
		ultrafast: t("modeUltrafast"),
	};

	const active = mode !== "off" && serviceTier(mode, currentModel) !== undefined;
	const baseTitle =
		mode === "off"
			? t("composerOff")
			: active
				? t("composerActive", labels[mode])
				: t("composerInactive", labels[mode]);
	const statusTitle = error === undefined ? baseTitle : `${baseTitle} — ${error}`;

	return (
		<Dropdown.Root
			disabled={!canWrite || pending}
			onValueChange={(picked) => {
				if (picked === null) return;
				void setMode(picked as SpeedMode);
				focus();
			}}
			value={mode}
		>
			<Dropdown.Trigger
				aria-label={statusTitle}
				className={mode === "off" ? `${styles.trigger} ${styles.off}` : styles.trigger}
				data-codex-fast-active={active ? "true" : "false"}
				data-codex-fast-trigger={mode}
				density="compact"
				title={statusTitle}
				variant="ghost"
			>
				<span>
					{active ? (
						<FilledBoltIcon className={styles.icon} />
					) : (
						<BoltIcon aria-hidden="true" className={styles.icon} />
					)}
					{mode === "off" ? t("composerTriggerOff") : labels[mode]}
				</span>
			</Dropdown.Trigger>
			<Dropdown.Portal>
				<Dropdown.Positioner>
					<Dropdown.Popup data-codex-fast-menu="">
						<Dropdown.List>
							{options.map((option) => (
								<Dropdown.Item data-codex-fast-option={option} key={option} value={option}>
									<Dropdown.ItemText>{labels[option]}</Dropdown.ItemText>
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
