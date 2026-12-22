import { defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import { BoltIcon, command, thingPage } from "@earendil-works/pi-roam/v1/web";
import { composerPart } from "@earendil-works/pi-roam/v1/web/transcript";
import { SpeedModeControl, ToggleFastCommand, ToggleUltrafastCommand } from "./composer.tsx";
import { SpeedModeKind } from "./contract.ts";
import { messages } from "./messages.ts";
import { codexFastPlugin } from "./plugin.ts";
import { SpeedModeMake, SpeedModeSettings } from "./settings.tsx";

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

	command(self, ToggleFastCommand);
	command(self, ToggleUltrafastCommand);
	self.contribute(Translations, messages.translations);
});
