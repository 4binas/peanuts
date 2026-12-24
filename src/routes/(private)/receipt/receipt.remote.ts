import { command, form, query } from '$app/server';
import {
	requireGroupMember,
	requireReceiptAccess,
	requireUser,
	requireUsersInGroup
} from '$lib/server/guards';
import {
	type CreateReceipt,
	CreateReceiptSchema,
	receiptRepository,
	ReceiptSchema
} from '$lib/server/repository/receptRepository';
import { generateReciptFromImage } from '$lib/server/services/llmService';
import {
	NotificationType,
	notifyGroup,
	receiptCurrency,
	receiptTotal
} from '$lib/server/services/notificationService';
import { groupRepository } from '$lib/server/repository/groupRepository';
import { formatCents, isCurrency } from '$lib/currency';
import { error } from '@sveltejs/kit';
import * as v from 'valibot';
import { getBalaceSheet, getExpenses } from '../groups/[id]/expenses/expenses.remote';

export const parseReceiptImage = form(
	v.object({
		// prompt: v.pipe(v.string(), v.nonEmpty()),
		image: v.pipe(v.file(), v.mimeType(['image/jpeg', 'image/png', 'image/webp']), v.minSize(1))
	}),
	async (data) => {
		requireUser();

		const buffer = Buffer.from(await data.image.arrayBuffer());
		const base64 = buffer.toString('base64');
		const dataUrl = `data:${data.image.type};base64,${base64}`;
		const result = await generateReciptFromImage(dataUrl);

		try {
			return { receipt: result };
		} catch (error) {
			throw new Error('Failed to create receipt: ' + error, { cause: error });
		}
	}
);

/**
 * Sends the group's current expenses and balances along with the response. The client keeps
 * query results after leaving a page, so without this they would stay outdated.
 */
async function refreshExpenses(groupId: string) {
	await Promise.all([getExpenses({ groupId }).refresh(), getBalaceSheet({ groupId }).refresh()]);
}

/** Buyer and everyone an item is split with must belong to the receipt's group. */
function receiptUserIds(data: CreateReceipt) {
	return [data.boughtById, ...data.items.flatMap((i) => i.receiptSplit.map((s) => s.userId))];
}

function describeReceipt(
	receipt: {
		storeName: string;
		chargedAmount?: number | null;
		items: { price: number; currency: string }[];
	},
	groupCurrency: string
) {
	let amount = formatCents(receiptTotal(receipt), receiptCurrency(receipt, groupCurrency));
	if (receipt.chargedAmount != null) {
		amount += `, charged ${formatCents(receipt.chargedAmount, groupCurrency)}`;
	}
	return `"${receipt.storeName}" (${amount})`;
}

/**
 * Enforces one currency per receipt. A receipt in the group's currency has no charged amount;
 * a receipt in another currency must say what was charged in the group's currency.
 */
async function normalizeReceiptCurrency<T extends CreateReceipt>(data: T): Promise<T> {
	const group = await groupRepository.getGroup(data.groupId);
	if (!group) error(404, 'Group not found');

	const currencies = new Set(data.items.map((i) => i.currency.trim().toUpperCase()));
	if (currencies.size > 1) error(400, 'All items of a receipt must use the same currency');
	const groupCurrency = group.currency.toUpperCase();
	const currency = [...currencies][0] ?? groupCurrency;
	if (!isCurrency(currency)) error(400, `Unsupported currency: ${currency}`);

	const items = data.items.map((i) => ({ ...i, currency }));
	if (currency === groupCurrency) return { ...data, items, chargedAmount: null };

	if (!data.chargedAmount || data.chargedAmount <= 0) {
		error(400, `Enter the amount charged in ${group.currency}`);
	}
	return { ...data, items };
}

export const createReceipt = command(CreateReceiptSchema, async (data) => {
	const user = await requireGroupMember(data.groupId);
	await requireUsersInGroup(data.groupId, receiptUserIds(data));

	data = await normalizeReceiptCurrency(data);
	const receipt = await receiptRepository.createReceipt(data);

	await notifyGroup({
		groupId: data.groupId,
		actorId: user.id,
		type: NotificationType.expenseCreated,
		entityId: receipt.id,
		message: ({ currency }) => `added the expense ${describeReceipt(data, currency)}`
	});
	await refreshExpenses(data.groupId);

	return receipt;
});

export const deleteReceipt = command(
	v.object({
		receiptId: v.pipe(v.string(), v.nonEmpty())
	}),
	async (data) => {
		const receipt = await requireReceiptAccess(data.receiptId);
		const user = requireUser();

		await receiptRepository.deleteReceipt(data.receiptId);

		await notifyGroup({
			groupId: receipt.groupId,
			actorId: user.id,
			type: NotificationType.expenseDeleted,
			message: ({ currency }) => `deleted the expense ${describeReceipt(receipt, currency)}`
		});
		await refreshExpenses(receipt.groupId);
	}
);

export const getReceipt = query(
	v.object({
		receiptId: v.pipe(v.string(), v.nonEmpty())
	}),
	async (data) => {
		return await requireReceiptAccess(data.receiptId);
	}
);

export const patchReceipt = command(ReceiptSchema, async (data) => {
	const existing = await requireReceiptAccess(data.id);
	if (existing.groupId !== data.groupId) error(400, 'Expenses cannot be moved to another group');
	const user = await requireGroupMember(data.groupId);
	await requireUsersInGroup(data.groupId, receiptUserIds(data));

	data = await normalizeReceiptCurrency(data);
	const receipt = await receiptRepository.updateReceipt(data);

	await notifyGroup({
		groupId: data.groupId,
		actorId: user.id,
		type: NotificationType.expenseUpdated,
		entityId: receipt.id,
		message: ({ currency }) => `updated the expense ${describeReceipt(data, currency)}`
	});
	await Promise.all([refreshExpenses(data.groupId), getReceipt({ receiptId: data.id }).refresh()]);

	return receipt;
});
