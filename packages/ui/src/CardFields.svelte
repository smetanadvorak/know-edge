<!--
  Card form fields shared by the deck editor and the review "Edit card" form:
  label, type (Q/A or table), question + answer, or table markdown + prefill %; optional hint.

  prompt:
    I'd like to add new type of knowledge: a table, where the hidden answers are in cells. Rating is table-wide.
    Optionally, allow presenting the table with x% of cells filled, at random, when practicing.
    I'd like to also optionally attach hints to cards. One hint per card. During practice, a button "show hint" if hint is present.
-->
<script lang="ts">
  import type { Draft } from '@know-edge/core';

  let { draft = $bindable() }: { draft: Draft } = $props();

  function focus(node: HTMLElement)
  {
    node.focus();
  }
</script>

<div class="ke-ed-type">
  <input type="text" placeholder="Label (optional)" bind:value={draft.label} />
  <select bind:value={draft.kind} aria-label="Card type">
    <option value="qa">Q/A</option>
    <option value="table">Table</option>
  </select>
  {#if draft.kind === 'table'}
    <input class="ke-ed-prefill" type="number" min="0" max="100" step="5" placeholder="Prefill %" title="Share of answer cells shown filled; empty = default" bind:value={draft.prefill} />
  {/if}
</div>
{#if draft.kind === 'table'}
  <textarea class="ke-ed-table" placeholder={'Prompt (optional)\n| Key | Answer |\n|---|---|\n| a | b |'} rows="6" bind:value={draft.question} use:focus></textarea>
{:else}
  <textarea placeholder="Question" rows="3" bind:value={draft.question} use:focus></textarea>
{/if}
<textarea placeholder="Hint (optional)" rows="1" bind:value={draft.hint}></textarea>
{#if draft.kind !== 'table'}
  <textarea placeholder="Answer" rows="4" bind:value={draft.answer}></textarea>
{/if}
