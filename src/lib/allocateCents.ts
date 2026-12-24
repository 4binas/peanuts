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
