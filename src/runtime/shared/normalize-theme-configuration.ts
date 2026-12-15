import type {
	ResolvedThemeOptions,
	ThemeConfiguration,
	ThemeOptions,
} from '../utils/theme-configuration.types';

export const defaultThemeOptions: ResolvedThemeOptions = {
	minify: false,
	round: false,
	disableBreakpointSpecificCustomProperties: false,
	baseFontSize: 16,
	viewportWidth: '100dvw',
	namedBreaks: { sm: 375, md: 1440, lg: 1920 },
};

export function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function unwrapThemeModule(value: unknown): ThemeConfiguration {
	if (!isRecord(value))
		throw new Error('themeConfiguration: theme must export an object.');
	return isRecord(value.default) ? value.default : value;
}

function cloneMigrationValue(value: unknown): unknown {
	if (Array.isArray(value))
		return value.map((entry) => cloneMigrationValue(entry));
	if (isRecord(value)) {
		return Object.fromEntries(
			Object.entries(value).map(([key, entry]) => [
				key,
				cloneMigrationValue(entry),
			])
		);
	}
	return value;
}

function migrationValuesEqual(left: unknown, right: unknown): boolean {
	if (Object.is(left, right)) return true;
	if (Array.isArray(left) && Array.isArray(right)) {
		return (
			left.length === right.length &&
			left.every((entry, index) =>
				migrationValuesEqual(entry, right[index])
			)
		);
	}
	if (isRecord(left) && isRecord(right)) {
		const leftKeys = Object.keys(left);
		const rightKeys = Object.keys(right);
		return (
			leftKeys.length === rightKeys.length &&
			leftKeys.every(
				(key) =>
					Object.hasOwn(right, key) &&
					migrationValuesEqual(left[key], right[key])
			)
		);
	}
	return false;
}

function isMigratableColor(value: unknown): boolean {
	if (typeof value === 'string')
		return !/(?:linear-gradient|radial-gradient|conic-gradient|url\(|repeating-(?:linear|radial|conic)-gradient)\s*\(/i.test(
			value
		);
	if (
		Array.isArray(value) &&
		(value.length === 3 || value.length === 4) &&
		value.every(
			(channel) => typeof channel === 'number' && Number.isFinite(channel)
		)
	)
		return true;
	return (
		isRecord(value) &&
		'value' in value &&
		(typeof value.value === 'string' ||
			(Array.isArray(value.value) &&
				(value.value.length === 3 || value.value.length === 4)))
	);
}

function mergeMigratedMap(
	target: Record<string, unknown>,
	source: unknown,
	section: string
): void {
	if (!isRecord(source))
		throw new Error(
			`themeConfiguration: legacy ${section} must be an object.`
		);
	for (const [name, value] of Object.entries(source)) {
		if (Object.hasOwn(target, name)) {
			if (!migrationValuesEqual(target[name], value))
				throw new Error(
					`themeConfiguration: migration found conflicting ${section} token "${name}". Rename or merge tokens explicitly.`
				);
			continue;
		}
		target[name] = cloneMigrationValue(value);
	}
}

export function themeConfigurationsMigrateV5(
	input: unknown
): ThemeConfiguration {
	if (!isRecord(input))
		throw new Error(
			'themeConfiguration: migration input must be an object.'
		);

	const migrated = cloneMigrationValue(input) as Record<string, unknown>;
	const oldOptionKeys = [
		'minify',
		'round',
		'disableBreakpointSpecificCustomProperties',
		'baseFontSize',
		'viewportWidth',
	] as const;
	const existingOptions = isRecord(migrated.options)
		? { ...migrated.options }
		: {};
	const options: Record<string, unknown> = { ...existingOptions };

	for (const key of oldOptionKeys) {
		if (key in migrated && !(key in options)) options[key] = migrated[key];
		delete migrated[key];
	}

	const viewportKeys = {
		sm: 'smViewport',
		md: 'mdViewport',
		lg: 'lgViewport',
	} as const;
	const hasOldViewport = Object.values(viewportKeys).some(
		(key) => key in migrated
	);
	if (!isRecord(options.namedBreaks) && hasOldViewport) {
		options.namedBreaks = {
			sm: migrated.smViewport ?? 375,
			md: migrated.mdViewport ?? 1440,
			lg: migrated.lgViewport ?? 1920,
		};
	}
	for (const key of Object.values(viewportKeys)) delete migrated[key];

	delete migrated.handlers;
	delete options.handlers;

	if (isRecord(migrated.spacing)) {
		const spacing = { ...migrated.spacing };
		if ('horizontalSpacing' in migrated)
			mergeMigratedMap(
				spacing,
				migrated.horizontalSpacing,
				'horizontalSpacing'
			);
		if ('verticalSpacing' in migrated)
			mergeMigratedMap(
				spacing,
				migrated.verticalSpacing,
				'verticalSpacing'
			);
		migrated.spacing = spacing;
	} else if (
		'horizontalSpacing' in migrated ||
		'verticalSpacing' in migrated
	) {
		const spacing: Record<string, unknown> = {};
		if ('horizontalSpacing' in migrated)
			mergeMigratedMap(
				spacing,
				migrated.horizontalSpacing,
				'horizontalSpacing'
			);
		if ('verticalSpacing' in migrated)
			mergeMigratedMap(
				spacing,
				migrated.verticalSpacing,
				'verticalSpacing'
			);
		migrated.spacing = spacing;
	}
	delete migrated.horizontalSpacing;
	delete migrated.verticalSpacing;

	if ('background' in migrated) {
		const backgroundColors = isRecord(migrated.backgroundColors)
			? { ...migrated.backgroundColors }
			: {};
		if (!isRecord(migrated.background))
			throw new Error(
				'themeConfiguration: legacy background must be an object.'
			);
		for (const [name, value] of Object.entries(migrated.background)) {
			if (!isMigratableColor(value))
				throw new Error(
					`themeConfiguration: migration cannot convert background "${name}" to a background color. Move gradients/images to project CSS or a project rule.`
				);
		}
		mergeMigratedMap(backgroundColors, migrated.background, 'background');
		migrated.backgroundColors = backgroundColors;
		delete migrated.background;
	}

	if (isRecord(migrated.layout)) {
		const layout = { ...migrated.layout };
		delete layout.columns;
		delete layout.columnCount;
		migrated.layout = layout;
	}

	if (Object.keys(options).length) migrated.options = options;
	else delete migrated.options;

	return migrated as ThemeConfiguration;
}

export function defineThemeConfig<T extends ThemeConfiguration>(config: T): T {
	return config;
}

export function resolveThemeOptions(
	options: ThemeOptions = {},
	defaults: ThemeOptions = {}
): ResolvedThemeOptions {
	const defined = (value: ThemeOptions): ThemeOptions =>
		Object.fromEntries(
			Object.entries(value).filter(([, entry]) => entry !== undefined)
		);
	const resolved: ResolvedThemeOptions = {
		...defaultThemeOptions,
		...defined(defaults),
		...defined(options),
	};
	const entries = Object.entries(resolved.namedBreaks);
	if (!entries.length)
		throw new Error(
			'themeConfiguration: namedBreaks must contain at least one breakpoint.'
		);
	const widths = new Set<number>();
	for (const [name, width] of entries) {
		if (
			!/^[a-zA-Z][a-zA-Z0-9-]*$/.test(name) ||
			!Number.isFinite(width) ||
			width <= 0 ||
			widths.has(width)
		) {
			throw new Error(
				`themeConfiguration: invalid or duplicate named breakpoint "${name}": ${width}. Use unique positive widths and CSS-safe names.`
			);
		}
		widths.add(width);
	}
	if (!Number.isFinite(resolved.baseFontSize) || resolved.baseFontSize <= 0) {
		throw new Error('themeConfiguration: baseFontSize must be positive.');
	}
	return resolved;
}

export function normalizeThemeConfiguration(
	input: ThemeConfiguration,
	moduleOptions: ThemeOptions = {}
): ThemeConfiguration {
	for (const key of [
		...Object.keys(defaultThemeOptions),
		'smViewport',
		'mdViewport',
		'lgViewport',
		'handlers',
		'horizontalSpacing',
		'verticalSpacing',
	]) {
		if (key in input) {
			throw new Error(
				`themeConfiguration: legacy key "${key}". Move settings into options and replace removed keys; see README migration guide.`
			);
		}
	}
	if (input.options && 'handlers' in input.options) {
		throw new Error(
			'themeConfiguration: options.handlers was replaced by module rules. See README migration guide.'
		);
	}
	const options = Object.fromEntries(
		Object.entries({ ...moduleOptions, ...input.options }).filter(
			([, value]) => value !== undefined
		)
	);
	resolveThemeOptions(options);
	return { ...input, options };
}
