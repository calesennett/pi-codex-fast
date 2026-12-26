import { Stack } from "@earendil-works/elanor-react";
import type { ThingId } from "@earendil-works/pi-roam/v1";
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
	useWatch,
} from "@earendil-works/pi-roam/v1/web";
import { useState } from "react";
import { DEFAULT_SPEED_MODE, SpeedModeKind } from "./contract.ts";
import { messages } from "./messages.ts";
import { SPEED_MODES, type SpeedMode } from "./speed-mode.ts";

type Fields = { readonly mode: SpeedMode };
type Props = MakeProps<Fields>;

const READ = ["mode"] as const;
const FIRST: Fields = { mode: DEFAULT_SPEED_MODE };

function ModePickerRow({
	value,
	pending,
	onPick,
}: {
	readonly value: SpeedMode;
	readonly pending: boolean;
	readonly onPick: ((mode: SpeedMode) => void) | undefined;
}) {
	const { t } = useMessages(messages);
	const labels: Record<SpeedMode, string> = {
		off: t("modeOff"),
		fast: t("modeFast"),
		ultrafast: t("modeUltrafast"),
	};
	const options = SPEED_MODES.map((mode) => ({ value: mode, label: labels[mode] }));
	return (
		<RowList>
			<PickRow
				data={{ "data-codex-fast-mode": "" }}
				description={t("modeHint")}
				label={t("modeLabel")}
				onPick={onPick === undefined ? undefined : (picked) => onPick(picked as SpeedMode)}
				options={options}
				pending={pending}
				presentation="dropdown"
				value={value}
			/>
		</RowList>
	);
}

export function SpeedModeMake({ overrides, ...props }: Props) {
	return overrides === undefined ? <MakeForm {...props} start={FIRST} /> : <FromThing {...props} thing={overrides} />;
}

function FromThing({ thing, ...props }: Props & { readonly thing: ThingId }) {
	const { start } = useOverriddenStart(
		SpeedModeKind,
		props.workspace,
		thing,
		READ,
		(data) => ({ mode: data.mode }),
		FIRST,
	);
	return start === undefined ? null : <MakeForm {...props} start={start} />;
}

function MakeForm({ blocked, onState, prefill, start }: Props & { readonly start: Fields }) {
	const [mode, setMode] = useState<SpeedMode>(prefill?.mode ?? start.mode);
	useMakeState(onState, () => ({ kind: "ready", input: { mode } }), [mode]);
	return <ModePickerRow onPick={blocked ? undefined : setMode} pending={blocked} value={mode} />;
}

export function SpeedModeSettings({ held, readOnly }: ThingSettingsProps<typeof SpeedModeKind>) {
	const mode = useWatch(held.can.read?.mode);
	const edit = readOnly ? undefined : held.can.edit;
	const action = useAction(held);
	if (mode === undefined) return null;
	return (
		<Stack aria-busy={action.pending} data-codex-fast-settings="" gap="xxSmall">
			<ModePickerRow
				onPick={edit === undefined ? undefined : (next) => action.run((ctx) => edit.setMode({ mode: next }, ctx))}
				pending={action.pending}
				value={mode}
			/>
			<ErrorLine text={action.error} />
		</Stack>
	);
}
