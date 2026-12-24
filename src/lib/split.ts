import { allocateCents } from './allocateCents';

export type SplitShare = { userId: string; included: boolean; percentage: number };

/** Whole percentages for `count` people that always add up to 100, e.g. 34, 33, 33. */
export function evenPercentages(count: number): number[] {
	return allocateCents(100, Array(count).fill(1));
}

/** Splits evenly between everyone who is included. */
export function splitEvenly(shares: SplitShare[]): SplitShare[] {
	const percentages = evenPercentages(shares.filter((s) => s.included).length);
	let next = 0;
	return shares.map((s) => ({ ...s, percentage: s.included ? percentages[next++] : 0 }));
}

/**
 * Sets one person's percentage and lets the other included people make up the rest, so the
 * total stays 100. People in `edited` (oldest first) keep their value for as long as possible.
 */
export function setPercentage(
	shares: SplitShare[],
	userId: string,
	value: number,
	edited: string[] = []
): SplitShare[] {
	const percentage = Math.min(100, Math.max(0, Math.round(value) || 0));
	const others = shares.filter((s) => s.included && s.userId !== userId);
	const kept = edited.filter((id) => others.some((s) => s.userId === id));
	const rest = () =>
		100 -
		percentage -
		others.reduce((sum, s) => sum + (kept.includes(s.userId) ? s.percentage : 0), 0);
	while (kept.length > 0 && (kept.length === others.length || rest() < 0)) kept.shift();

	const adjusted = others.filter((s) => !kept.includes(s.userId));
	const amounts = allocateCents(
		rest(),
		adjusted.map(() => 1)
	);
	return shares.map((s) => {
		if (s.userId === userId) return { ...s, included: true, percentage };
		const index = adjusted.findIndex((a) => a.userId === s.userId);
		return index < 0 ? s : { ...s, percentage: amounts[index] };
	});
}
