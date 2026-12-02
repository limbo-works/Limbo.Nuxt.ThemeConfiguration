import type { RuleMeta } from 'unocss';

/** Places composite rules before default utilities without changing specificity. */
export function placeBeforePresetUtilities(meta: RuleMeta = {}): RuleMeta {
	return {
		...meta,
		layer: 'shortcuts',
	};
}
