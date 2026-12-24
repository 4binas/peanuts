<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { getGroup } from '../../groupContext';
	import { createPayment, deletePayment, getPayment } from '../add/payment.remote';
	const getGroupFn = getGroup();
	const group = $derived(getGroupFn());

	let {
		paymentId = undefined,
		userId = undefined
	}: { paymentId: string | undefined; userId: string | undefined } = $props();
	const payment = $derived(paymentId ? getPayment({ paymentId }) : undefined);

	$effect(() => {
		if (!paymentId) {
			createPayment.fields.fromUserId.set(userId);
		}
	});

	const showPayments = () => group && goto(resolve(`/groups/${group.id}/payment`));

	// Leave only once the payment is saved, so the list already contains it
	const paymentForm = createPayment.enhance(async (instance) => {
		if (!(await instance.submit())) return;
		instance.element.reset();
		await showPayments();
	});

	const removePayment = async () => {
		if (!paymentId) return;
		await deletePayment({ paymentId });
		await showPayments();
	};
</script>

{#if group}
	<form {...paymentForm} class="grid gap-4">
		<input {...createPayment.fields.paymentId.as('text')} value={paymentId} hidden />
		<input {...createPayment.fields.groupId.as('text')} value={group.id} hidden />
		<fieldset class="fieldset">
			<label class="label" for="name">From:</label>
			<select
				class="select w-full border border-black"
				{...createPayment.fields.fromUserId.as('select')}
			>
				{#each group.members as member (member.id)}
					<option
						value={member.userId}
						selected={payment ? member.userId == payment.current?.fromUserId : undefined}
						>{member.user.name}
					</option>
				{/each}
			</select>
		</fieldset>
		<fieldset class="fieldset">
			<label class="label" for="name">To:</label>
			<select
				class="select-outline select w-full border border-black"
				{...createPayment.fields.toUserId.as('select')}
			>
				{#each group.members.filter((m) => m.userId !== createPayment.fields.fromUserId.value()) as member (member.id)}
					<option
						value={member.userId}
						selected={payment ? member.userId == payment.current?.toUserId : undefined}
					>
						{member.user.name}
					</option>
				{/each}
			</select>
		</fieldset>
		<fieldset class="fieldset">
			<label class="label" for="amount">Amount:</label>
			<div class="join grid w-full grid-cols-[1fr_auto]">
				<input
					class="input join-item w-full border border-black"
					placeholder="Amount"
					step="0.01"
					{...createPayment.fields.amount.as('number')}
					value={payment?.current?.amount ? payment.current.amount / 100 : undefined}
				/>
				<span class="join-item flex items-center border border-black px-4">{group.currency}</span>
			</div>
		</fieldset>
		<fieldset class="fieldset w-full">
			<label class="label w-full" for="description">Description:</label>
			<textarea
				class="textarea w-full border border-black"
				{...createPayment.fields.description.as('text')}
				placeholder="Description"
				value={payment?.current?.description}></textarea>
		</fieldset>
		<button class="btn btn-outline" type="submit">{paymentId ? 'Update' : 'Add'} Payment</button>
		{#if paymentId}
			<button class="btn btn-outline text-red-400" type="button" onclick={removePayment}
				>Delete Payment</button
			>
		{/if}
	</form>
{/if}
