import { describe, it, expect } from 'vitest';
import { allocateCents } from '$lib/allocateCents';
import { computeBalances, type SplitRow } from './balanceService';

describe('allocateCents', () => {
	it('always sums to the total', () => {
		expect(allocateCents(1001, [50, 50])).toEqual([501, 500]);
		expect(allocateCents(1000, [33, 33, 34])).toEqual([330, 330, 340]);
		expect(allocateCents(100, [1, 1, 1])).toEqual([34, 33, 33]);
	});

	it('returns zeros when there is no weight', () => {
		expect(allocateCents(500, [0, 0])).toEqual([0, 0]);
	});
});

describe('computeBalances', () => {
	const split = (itemId: string, price: number, userId: string, pct: number): SplitRow => ({
		itemId,
		buyerId: 'alice',
		price,
		userId,
		splitPercentage: pct
	});

	it('produces whole cents that are fully settled by paying the shown amount', () => {
		// 10.01 split 50/50: bob's share must be a whole number of cents
		const splits = [split('i1', 1001, 'alice', 50), split('i1', 1001, 'bob', 50)];

		const before = computeBalances(splits, []);
		const bob = before.find((b) => b.userId === 'bob')!;
		expect(Number.isInteger(bob.balanceCents)).toBe(true);

		const after = computeBalances(splits, [
			{ fromUserId: 'bob', toUserId: 'alice', amount: -bob.balanceCents }
		]);
		expect(after).toEqual([]);
	});

	it('does not accumulate rounding drift across many items', () => {
		const splits = Array.from({ length: 30 }, (_, i) => [
			split(`i${i}`, 1001, 'alice', 34),
			split(`i${i}`, 1001, 'bob', 33),
			split(`i${i}`, 1001, 'carol', 33)
		]).flat();

		const balances = computeBalances(splits, []);
		expect(balances.every((b) => Number.isInteger(b.balanceCents))).toBe(true);
		expect(balances.reduce((a, b) => a + b.balanceCents, 0)).toBe(0);
	});
});

describe('computeBalances with a receipt in another currency', () => {
	const row = (
		itemId: string,
		price: number,
		userId: string,
		pct: number,
		chargedAmount: number | null
	): SplitRow => ({
		itemId,
		receiptId: chargedAmount == null ? 'chf-receipt' : 'eur-receipt',
		chargedAmount,
		buyerId: 'alice',
		price,
		userId,
		splitPercentage: pct
	});

	it('splits the charged amount instead of the foreign prices', () => {
		// 30.00 EUR + 10.00 EUR, card charged 36.00 CHF -> 27.00 and 9.00 CHF
		const splits = [
			row('a', 3000, 'alice', 50, 3600),
			row('a', 3000, 'bob', 50, 3600),
			row('b', 1000, 'bob', 100, 3600)
		];
		expect(computeBalances(splits, [])).toEqual([
			{ userId: 'bob', balanceCents: -(1350 + 900) },
			{ userId: 'alice', balanceCents: 1350 + 900 }
		]);
	});

	it('converted item prices add up exactly to the charged amount', () => {
		// Three items of 1.00 EUR charged 1.00 CHF: shares of 34/33/33 cents, none lost
		const splits = ['x', 'y', 'z'].map((id) => row(id, 100, 'bob', 100, 100));
		expect(computeBalances(splits, [])).toEqual([
			{ userId: 'bob', balanceCents: -100 },
			{ userId: 'alice', balanceCents: 100 }
		]);
	});

	it('mixes receipts in the group currency and in another currency', () => {
		const splits = [
			row('chf', 2000, 'bob', 100, null), // 20.00 CHF, unchanged
			row('eur', 5210, 'bob', 100, 4730) // 52.10 EUR charged 47.30 CHF
		];
		expect(computeBalances(splits, [])).toEqual([
			{ userId: 'bob', balanceCents: -6730 },
			{ userId: 'alice', balanceCents: 6730 }
		]);
	});
});
