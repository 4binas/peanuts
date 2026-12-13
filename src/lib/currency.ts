/** ISO 4217 codes offered in the app. */
export const CURRENCIES = [
	'CHF',
	'EUR',
	'USD',
	'GBP',
	'JPY',
	'CAD',
	'AUD',
	'SEK',
	'NOK',
	'DKK',
	'PLN',
	'CZK',
	'HUF',
	'THB'
] as const;

export type Currency = (typeof CURRENCIES)[number];

const ALIASES: Record<string, Currency> = {
	'FR.': 'CHF',
	FR: 'CHF',
	SFR: 'CHF',
	'SFR.': 'CHF',
	'€': 'EUR',
	EURO: 'EUR',
	EUROS: 'EUR',
	$: 'USD',
	US$: 'USD',
	'£': 'GBP',
	'¥': 'JPY',
	KR: 'SEK',
	ZŁ: 'PLN',
	ZL: 'PLN',
	KČ: 'CZK',
	KC: 'CZK',
	FT: 'HUF',
	'฿': 'THB'
};

export function isCurrency(value: string): value is Currency {
	return (CURRENCIES as readonly string[]).includes(value);
}

/**
 * Maps a currency as written on a receipt (code, symbol or common abbreviation, any case)
 * to an ISO code. Returns `null` when it cannot be recognised.
 */
export function normalizeCurrency(value: string | null | undefined): Currency | null {
	const cleaned = (value ?? '').trim().toUpperCase();
	if (isCurrency(cleaned)) return cleaned;
	return ALIASES[cleaned] ?? null;
}

/** Formats an amount in cents, e.g. `formatCents(1250, 'CHF')` -> `12.50 CHF`. */
export function formatCents(cents: number, currency: string) {
	return `${(cents / 100).toFixed(2)} ${currency}`;
}
