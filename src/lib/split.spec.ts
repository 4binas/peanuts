import { describe, it, expect } from 'vitest';
import { evenPercentages, setPercentage, splitEvenly, type SplitShare } from './split';

const people = (...percentages: number[]): SplitShare[] =>
	percentages.map((percentage, i) => ({ userId: 'abcd'[i], included: true, percentage }));
const values = (shares: SplitShare[]) => shares.map((s) => s.percentage);

describe('evenPercentages', () => {
	it('adds up to 100 for any group size', () => {
		expect(evenPercentages(3)).toEqual([34, 33, 33]);
		for (let n = 1; n <= 30; n++) {
			expect(evenPercentages(n).reduce((a, b) => a + b, 0)).toBe(100);
		}
	});
});

describe('splitEvenly', () => {
	it('skips people who are not included', () => {
		const [a, b, c] = people(50, 30, 20);
		expect(values(splitEvenly([a, { ...b, included: false }, c]))).toEqual([50, 0, 50]);
	});
});

describe('setPercentage', () => {
	it('gives the other person the rest', () => {
		expect(values(setPercentage(people(50, 50), 'a', 70))).toEqual([70, 30]);
		expect(values(setPercentage(people(70, 30), 'b', 40, ['a']))).toEqual([60, 40]);
	});

	it('keeps values that were already edited', () => {
		expect(values(setPercentage(people(50, 25, 25), 'b', 30, ['a']))).toEqual([50, 30, 20]);
	});

	it('gives up the oldest edit when nobody else is left or the total would exceed 100', () => {
		expect(values(setPercentage(people(50, 30, 20), 'c', 25, ['a', 'b']))).toEqual([45, 30, 25]);
		expect(values(setPercentage(people(50, 30, 20), 'b', 80, ['a']))).toEqual([10, 80, 10]);
	});

	it('includes the person and clamps the value', () => {
		const [a, b] = people(100, 0);
		expect(setPercentage([a, { ...b, included: false }], 'b', 5, ['a'])).toEqual(people(95, 5));
		expect(values(setPercentage(people(50, 50), 'a', 150))).toEqual([100, 0]);
		expect(values(setPercentage(people(50, 50), 'a', NaN))).toEqual([0, 100]);
	});
});
