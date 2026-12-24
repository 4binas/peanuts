import { command, form, query } from '$app/server';
import {
	requireGroupMember,
	requirePaymentAccess,
	requireUser,
	requireUsersInGroup
} from '$lib/server/guards';
import { paymentRepository } from '$lib/server/repository/paymentRepository';
import { formatCents } from '$lib/currency';
import { groupRepository } from '$lib/server/repository/groupRepository';
import { error } from '@sveltejs/kit';
import {
	memberName,
	NotificationType,
	notifyGroup
} from '$lib/server/services/notificationService';
import * as v from 'valibot';
import { getBalaceSheet } from '../../expenses/expenses.remote';

/** Sends the group's current payments and balances along with the response. */
async function refreshPayments(groupId: string) {
	await Promise.all([listPayments({ groupId }).refresh(), getBalaceSheet({ groupId }).refresh()]);
}

function describePayment(
	payment: { amount: number; currency: string; fromUserId: string; toUserId: string },
	members: Parameters<typeof memberName>[0],
	recipientId: string
) {
	const from = memberName(members, payment.fromUserId, recipientId);
	const to = memberName(members, payment.toUserId, recipientId);
	return `${formatCents(payment.amount, payment.currency)} from ${from} to ${to}`;
}

export const createPayment = form(
	v.object({
		paymentId: v.pipe(v.string()),
		fromUserId: v.pipe(v.string(), v.nonEmpty()),
		toUserId: v.pipe(v.string(), v.nonEmpty()),
		groupId: v.pipe(v.string(), v.nonEmpty()),
		amount: v.pipe(v.number()),
		description: v.pipe(v.string())
	}),
	async ({ fromUserId, toUserId, amount, description, groupId, paymentId }) => {
		const user = await requireGroupMember(groupId);
		await requireUsersInGroup(groupId, [fromUserId, toUserId]);

		// Payments settle balances, which are kept in the group's currency
		const group = await groupRepository.getGroup(groupId);
		if (!group) error(404, 'Group not found');

		const values = {
			groupId: groupId,
			amount: parseInt((amount * 100).toFixed(0)),
			currency: group.currency,
			description: description,
			fromUserId: fromUserId,
			toUserId: toUserId
		};

		if (paymentId) {
			await requirePaymentAccess(paymentId);
			await paymentRepository.updatePayment(paymentId, values);
			await notifyGroup({
				groupId,
				actorId: user.id,
				type: NotificationType.paymentUpdated,
				entityId: paymentId,
				message: ({ members, recipientId }) =>
					`updated the payment of ${describePayment(values, members, recipientId)}`
			});
			await Promise.all([refreshPayments(groupId), getPayment({ paymentId }).refresh()]);
			return;
		}

		const created = await paymentRepository.createPayment(values);
		await notifyGroup({
			groupId,
			actorId: user.id,
			type: NotificationType.paymentCreated,
			entityId: created.id,
			message: ({ members, recipientId }) =>
				`recorded a payment of ${describePayment(values, members, recipientId)}`
		});
		await refreshPayments(groupId);
	}
);

export const listPayments = query(
	v.object({
		groupId: v.pipe(v.string(), v.nonEmpty())
	}),
	async ({ groupId }) => {
		await requireGroupMember(groupId);

		const payments = await paymentRepository.getPayments(groupId);
		return payments;
	}
);

export const deletePayment = command(
	v.object({
		paymentId: v.pipe(v.string(), v.nonEmpty())
	}),
	async (data) => {
		const payment = await requirePaymentAccess(data.paymentId);
		const user = requireUser();

		await paymentRepository.deletePayment(data.paymentId);

		await notifyGroup({
			groupId: payment.groupId,
			actorId: user.id,
			type: NotificationType.paymentDeleted,
			message: ({ members, recipientId }) =>
				`deleted the payment of ${describePayment(payment, members, recipientId)}`
		});
		await refreshPayments(payment.groupId);
	}
);

export const getPayment = query(
	v.object({
		paymentId: v.pipe(v.string(), v.nonEmpty())
	}),
	async (data) => {
		return await requirePaymentAccess(data.paymentId);
	}
);
