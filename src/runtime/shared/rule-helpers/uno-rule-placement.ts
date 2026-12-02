import type { Rule, RuleMeta } from 'unocss';

const placementKey = 'themeConfigurationPlacement';
const beforePresetUtilities = 'beforePresetUtilities';

/** Marks rule metadata for early placement by the Nuxt integration. */
export function placeBeforePresetUtilities(meta: RuleMeta = {}): RuleMeta {
	return {
		...meta,
		custom: {
			...meta.custom,
			[placementKey]: beforePresetUtilities,
		},
	};
}

export function isBeforePresetUtilitiesRule<Theme extends object>(
	rule: Rule<Theme>
): boolean {
	return rule[2]?.custom?.[placementKey] === beforePresetUtilities;
}
