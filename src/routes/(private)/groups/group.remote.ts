import { form, query } from '$app/server';
import { requireGroupMember, requireUser } from '$lib/server/guards';
import { groupRepository } from '$lib/server/repository/groupRepository';
import {
	memberName,
	NotificationType,
	notifyGroup
} from '$lib/server/services/notificationService';
import { error, redirect } from '@sveltejs/kit';
import * as v from 'valibot';
import { CURRENCIES } from '$lib/currency';
import z from 'zod';

export const getGroups = query(async () => {
	const user = requireUser();

	return await groupRepository.getGroupsForUser(user.id);
});

export const getGroupById = query(v.string(), async (id: string) => {
	const idResult = z.uuid().safeParse(id);

	if (!idResult.success) {
		throw error(400, 'Invalid group ID');
	}
	await requireGroupMember(id);

	const groupResult = await groupRepository.getGroup(id);

	if (!groupResult) error(404, 'Group not found');

	return groupResult;
});

export const createGroup = form(
	v.object({
		name: v.pipe(v.string(), v.nonEmpty()),
		currency: v.pipe(v.string(), v.trim(), v.toUpperCase(), v.picklist(CURRENCIES))
	}),
	async ({ name, currency }) => {
		const user = requireUser();

		const new_group = await groupRepository.createGroup(name, currency, user.id);

		// Redirect to the newly created page
		redirect(303, `/groups/${new_group.id}`);
	}
);

export const addMember = form(
	v.object({
		groupId: v.string(),
		userId: v.string()
	}),
	async ({ groupId, userId }) => {
		const user = await requireGroupMember(groupId);

		await groupRepository.addMember(groupId, userId);

		await notifyGroup({
			groupId,
			actorId: user.id,
			type: NotificationType.memberAdded,
			message: ({ members, recipientId }) =>
				`added ${memberName(members, userId, recipientId)} to the group`
		});
	}
);
