import { describe, expect, it } from 'vitest';
import { formatCents, normalizeCurrency } from './currency';

describe('normalizeCurrency', () => {
	it('recognises codes in any case and common symbols', () => {
		expect(normalizeCurrency('chf')).toBe('CHF');
		expect(normalizeCurrency(' Fr. ')).toBe('CHF');
		expect(normalizeCurrency('€')).toBe('EUR');
		expect(normalizeCurrency('EUR')).toBe('EUR');
	});

	it('returns null for unknown or missing values', () => {
		expect(normalizeCurrency('XYZ')).toBeNull();
		expect(normalizeCurrency('')).toBeNull();
		expect(normalizeCurrency(undefined)).toBeNull();
	});
});

describe('formatCents', () => {
	it('always shows two decimals', () => {
		expect(formatCents(1250, 'CHF')).toBe('12.50 CHF');
		expect(formatCents(5, 'EUR')).toBe('0.05 EUR');
	});
});
