export type SplitRow = {
	itemId: string;
	buyerId: string;
	price: number; // cents, in the receipt's currency
	userId: string;
	splitPercentage: number;
	receiptId?: string;
	/** Cents actually charged in the group's currency, when the receipt is in another currency. */
	chargedAmount?: number | null;
};

export type PaymentRow = { fromUserId: string; toUserId: string; amount: number }; // cents

export type Balance = { userId: string; balanceCents: number };

/**
 * Splits `totalCents` into whole-cent shares proportional to `weights`, using the
 * largest-remainder method so the shares always add up exactly to `totalCents`.
 * Ties go to the lower index, so the result is deterministic.
 */
export function allocateCents(totalCents: number, weights: number[]): number[] {
	const weightSum = weights.reduce((a, b) => a + b, 0);
	if (weightSum <= 0) return weights.map(() => 0);

	const exact = weights.map((w) => (totalCents * w) / weightSum);
	const shares = exact.map(Math.floor);
	let remaining = totalCents - shares.reduce((a, b) => a + b, 0);

	const byRemainder = exact
		.map((value, index) => ({ index, remainder: value - shares[index] }))
		.sort((a, b) => b.remainder - a.remainder || a.index - b.index);
	for (const { index } of byRemainder) {
		if (remaining <= 0) break;
		shares[index] += 1;
		remaining -= 1;
	}
	return shares;
}

/**
 * Item prices in cents of the group's currency, for items of receipts paid in another currency.
 * The charged amount is spread over the items in proportion to their price on the receipt,
 * so the converted prices add up exactly to what was charged.
 */
function groupCurrencyPrices(splits: SplitRow[]): Map<string, number> {
	const receipts = new Map<string, { charged: number; items: Map<string, number> }>();
	for (const s of splits) {
		if (s.chargedAmount == null || s.receiptId == null) continue;
		const r = receipts.get(s.receiptId) ?? { charged: s.chargedAmount, items: new Map() };
		r.items.set(s.itemId, s.price);
		receipts.set(s.receiptId, r);
	}

	const prices = new Map<string, number>();
	for (const { charged, items } of receipts.values()) {
		const ids = [...items.keys()].sort();
		const converted = allocateCents(
			charged,
			ids.map((id) => items.get(id)!)
		);
		ids.forEach((id, i) => prices.set(id, converted[i]));
	}
	return prices;
}

/**
 * Net balance per user in whole cents: positive means the user is owed money,
 * negative means they owe. Balances of all users always sum to zero.
 */
export function computeBalances(splits: SplitRow[], payments: PaymentRow[]): Balance[] {
	const map = new Map<string, number>();
	const add = (userId: string, delta: number) => map.set(userId, (map.get(userId) ?? 0) + delta);

	const items = new Map<string, SplitRow[]>();
	for (const s of splits) items.set(s.itemId, [...(items.get(s.itemId) ?? []), s]);

	const itemPrices = groupCurrencyPrices(splits);

	for (const itemSplits of items.values()) {
		// Stable order so rounding always favours the same person for the same item
		const ordered = [...itemSplits].sort((a, b) => a.userId.localeCompare(b.userId));
		const { buyerId } = ordered[0];
		const price = itemPrices.get(ordered[0].itemId) ?? ordered[0].price;
		const shares = allocateCents(
			price,
			ordered.map((s) => s.splitPercentage)
		);
		ordered.forEach((split, i) => {
			if (split.userId === buyerId) return; // buyer keeps own share
			add(split.userId, -shares[i]); // debtor owes -> negative
			add(buyerId, shares[i]); // buyer is owed -> positive
		});
	}

	for (const p of payments) {
		add(p.fromUserId, p.amount); // paid out -> improves their balance
		add(p.toUserId, -p.amount); // received -> reduces what's owed to them
	}

	return [...map.entries()]
		.map(([userId, balanceCents]) => ({ userId, balanceCents }))
		.filter((b) => b.balanceCents !== 0);
}
