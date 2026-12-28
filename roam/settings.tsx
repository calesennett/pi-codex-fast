import type { ThingId, WorkspaceId } from "@earendil-works/pi-roam/v1";
import { ModelProvider } from "@earendil-works/pi-roam/v1/providers";
import {
	ErrorLine,
	type MakeProps,
	PickRow,
	RowList,
	type ThingSettingsProps,
	useAction,
	useMakeState,
	useMessages,
	useOverriddenStart,
	useThings,
	useWatch,
} from "@earendil-works/pi-roam/v1/web";
import { useReducer } from "react";
import { applyChange, type Change, initial, type Settings, SpeedModeKind } from "./contract.ts";
import { messages } from "./messages.ts";
import { openAIProvider } from "./plugin.ts";
import { SPEED_MODES, type SpeedMode } from "./speed-mode.ts";

function ModeRows({
	workspace,
	settings,
	pending,
	onChange,
}: {
	workspace: WorkspaceId;
	settings: Settings;
	pending: boolean;
	onChange: ((change: Change) => void) | undefined;
}) {
	const { t } = useMessages(messages);
	const list = useThings(workspace, { kind: ModelProvider });
	const providers = list.kind === "ready" ? list.rows.filter((row) => !row.hidden && openAIProvider(row.kind)) : [];
	const options = SPEED_MODES.map((value) => ({ value, label: t(value) }));
	const inherit = { value: "default" as const, label: t("providerDefault", t(settings.mode)) };
	return (
		<RowList>
			<PickRow<SpeedMode>
				label={t("modeLabel")}
				description={t("modeHint")}
				options={options}
				value={settings.mode}
				presentation="dropdown"
				pending={pending}
				onPick={onChange && ((mode) => onChange({ mode }))}
			/>
			{providers.map(({ name, thing }) => (
				<PickRow<SpeedMode | "default">
					key={thing}
					label={name}
					description={t("providerHint")}
					options={[inherit, ...options]}
					value={settings.byProvider[thing] ?? "default"}
					presentation="dropdown"
					pending={pending}
					onPick={onChange && ((mode) => onChange({ provider: thing, mode: mode === "default" ? null : mode }))}
				/>
			))}
		</RowList>
	);
}

type Props = MakeProps<Settings>;

export function SpeedModeMake({ overrides, ...props }: Props) {
	return overrides === undefined ? <MakeForm {...props} start={initial} /> : <Override {...props} thing={overrides} />;
}

function Override({ thing, ...props }: Props & { thing: ThingId }) {
	const { start } = useOverriddenStart(
		SpeedModeKind,
		props.workspace,
		thing,
		["settings"],
		(data) => data.settings,
		initial,
	);
	return start && <MakeForm {...props} start={start} />;
}

function MakeForm({ blocked, onState, prefill, start, workspace }: Props & { start: Settings }) {
	const [settings, dispatch] = useReducer(applyChange, { ...start, ...prefill });
	useMakeState(onState, () => ({ kind: "ready", input: settings }), [settings]);
	return (
		<ModeRows workspace={workspace} settings={settings} pending={blocked} onChange={blocked ? undefined : dispatch} />
	);
}

export function SpeedModeSettings({ held, readOnly, workspace }: ThingSettingsProps<typeof SpeedModeKind>) {
	const settings = useWatch(held.can.read?.settings);
	const edit = readOnly ? undefined : held.can.edit;
	const action = useAction(held);
	if (!settings) return null;
	return (
		<>
			<ModeRows
				workspace={workspace}
				settings={settings}
				pending={action.pending}
				onChange={edit && ((change) => action.run((ctx) => edit.set(change, ctx)))}
			/>
			<ErrorLine text={action.error} />
		</>
	);
}
