<script lang="ts">
	import { CURRENCIES } from '$lib/currency';
	import { createGroup } from '../group.remote';
</script>

<form {...createGroup} enctype="multipart/form-data">
	<!-- form content goes here -->

	<!-- <input {...createReceipt.fields.prompt.as('text')} /> -->
	<label>
		Name:
		<input {...createGroup.fields.name.as('text')} />
	</label>
	<label>
		Currency:
		<select {...createGroup.fields.currency.as('select')}>
			{#each CURRENCIES as code (code)}
				<option value={code} selected={code === 'CHF'}>{code}</option>
			{/each}
		</select>
	</label>
	<button type="submit">Add</button>
</form>
