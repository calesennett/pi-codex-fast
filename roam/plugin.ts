import { plugin } from "@earendil-works/pi-roam/v1";

export const codexFastPlugin = plugin("calesennett.codex-fast");

const PROVIDER_KIND_PREFIX = "pi.providers.";

export function providerTypeFromKind(kind: string): string | undefined {
	return kind.startsWith(PROVIDER_KIND_PREFIX) ? kind.slice(PROVIDER_KIND_PREFIX.length) : undefined;
}
