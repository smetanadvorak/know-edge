<!--
  Review screen: path so far (breadcrumb + level), current question, show answer, rating buttons.
  optional tree panel of the current unit.
  "Edit card" opens an inline form (label, Q, A) for the current item; the edited text is shown for the rest of the session.
  shift/cmd/ctrl+enter saves, escape cancels.
  the card itself (question / table, hint, answer) is CardView; ratings show once it is answered.
  table prefill %: slider value if moved this session, else the table's T: n%, else the default.

  prompt:
    The repetition interface should indicate the level and tree structure, without showing all question at a time,
    and not showing the tree ahead, only how we got here (make showing the whole tree an option,
    the ahead part grayed out until answered).
    1. let's ask for now starting from the top. 2. depth first 4. we continue
    I'd like the question and answer be centered. also question text appears twice on card.
    Can there be also a bit more separation between them? Maybe present question in a div and answer in another div below?
    (edit the current card during review: "Edit card" button, inline form, keeps the session) I'd like to be able to edit cards during reviewing. For example, by button "Edit card".
    I'd like to add new type of knowledge: a table, where the hidden answers are in cells. Rating is table-wide.
    Optionally, allow presenting the table with x% of cells filled, at random, when practicing.
    I'd like to also optionally attach hints to cards. One hint per card. During practice, a button "show hint" if hint is present.
    I'd like a way to preview how the card would look in practice, from the editor
-->
<script lang="ts">
  import { SvelteSet } from 'svelte/reactivity';
  import { ancestors, draftOf, emptyDraft, itemLabel, parseTable, type Draft, type SessionStep } from '@know-edge/core';
  import CardFields from './CardFields.svelte';
  import CardView from './CardView.svelte';
  import TreeNode from './TreeNode.svelte';

  let { render, steps, onRate, onEdit, table_prefill = 0 }: {
    // renders markdown text into an element (obsidian renderer or markdown-it in the web client)
    render: (el: HTMLElement, text: string, source: string) => void;
    steps: SessionStep[];
    onRate: (step: SessionStep, rating: number) => Promise<void>;
    // saves the current item's label / question / answer; true if applied
    onEdit: (step: SessionStep, draft: Draft) => Promise<boolean>;
    // default prefill % of table items
    table_prefill?: number;
  } = $props();

  let index = $state(0);
  // the current card is answered (answer / all cells shown)
  let revealed = $state(false);
  let show_tree = $state(false);
  const answered = new SvelteSet<string>();
  // texts saved during this session, by item id (the parsed steps are not reloaded)
  let edits = $state<Record<string, Draft>>({});
  // bumped on each saved edit, re-mounts the card (keeping it answered or not)
  let edit_count = $state(0);
  let editing = $state(false);
  let draft = $state<Draft>(emptyDraft());

  const step = $derived(steps[index]);
  const path = $derived(step ? ancestors(step.item) : []);
  const shown = $derived(step ? edits[step.item.id!] ?? draftOf(step.item) : null);
  const is_table = $derived(shown?.kind === 'table' && parseTable(shown.question) !== null);
  // slider value, overrides per-table values for the rest of the session
  let session_prefill = $state<number | null>(null);
  const percent = $derived(session_prefill ?? (typeof shown?.prefill === 'number' ? shown.prefill : table_prefill));

  const ratings = [
    { value: 1, label: 'Again' },
    { value: 2, label: 'Hard' },
    { value: 3, label: 'Good' },
    { value: 4, label: 'Easy' },
  ];

  async function rate(rating: number)
  {
    await onRate(step, rating);
    answered.add(step.item.id!);
    revealed = false;
    editing = false;
    index += 1;
  }

  function startEdit()
  {
    draft = { ...shown! };
    editing = true;
  }

  async function saveEdit()
  {
    if (!draft.question.trim()) return;
    const values = { ...draft };
    if (!(await onEdit(step, values))) return;
    edits[step.item.id!] = values;
    edit_count += 1;
    editing = false;
  }

  function onFormKey(e: KeyboardEvent)
  {
    if (e.key === 'Enter' && (e.shiftKey || e.metaKey || e.ctrlKey))
    {
      e.preventDefault();
      saveEdit();
    }
    else if (e.key === 'Escape')
    {
      e.preventDefault();
      editing = false;
    }
  }
</script>

<div class="ke-review">
  {#if !step}
    <div class="ke-done">Nothing to review.</div>
  {:else}
    <div class="ke-header">
      <span class="ke-deck">{step.deck_path}</span>
      <span class="ke-progress">{index + 1} / {steps.length}</span>
      <button class="ke-edit-card" onclick={startEdit} disabled={editing}>Edit card</button>
      {#if is_table && !editing}
        <label class="ke-prefill" title="Share of answer cells shown filled">
          Prefill
          <input type="range" min="0" max="100" step="5" value={percent} oninput={(e) => (session_prefill = Number(e.currentTarget.value))} />
          {percent}%
        </label>
      {/if}
      <label class="ke-tree-toggle">
        <input type="checkbox" bind:checked={show_tree} /> Show tree
      </label>
    </div>

    <div class="ke-path">
      <span class="ke-level">L{step.item.level}</span>
      {#each path as node, i (node.line)}
        <span class="ke-crumb">{itemLabel(node)}</span>
        {#if i < path.length - 1 || shown!.label}<span class="ke-sep">›</span>{/if}
      {/each}
      <!-- without a heading label the fallback label is the question itself, shown below already -->
      {#if shown!.label}
        <span class="ke-crumb ke-current">{shown!.label}</span>
      {/if}
    </div>

    {#if show_tree}
      <ul class="ke-tree">
        <TreeNode node={step.unit} current_id={step.item.id} {answered} />
      </ul>
    {/if}

    {#if editing}
      <!-- svelte-ignore a11y_no_static_element_interactions -->
      <div class="ke-ed-form" onkeydown={onFormKey}>
        <CardFields bind:draft />
        <div class="ke-ed-form-buttons">
          <button class="mod-cta" disabled={!draft.question.trim()} onclick={saveEdit}>Save</button>
          <button onclick={() => (editing = false)}>Cancel</button>
        </div>
      </div>
    {:else}
      {#key `${step.item.id}:${edit_count}`}
        <CardView {render} draft={shown!} source={step.deck_path} prefill={percent} bind:done={revealed}>
          {#snippet actions()}
            <div class="ke-ratings">
              {#each ratings as r (r.value)}
                <button class="ke-rate ke-rate-{r.value}" onclick={() => rate(r.value)}>{r.label}</button>
              {/each}
            </div>
          {/snippet}
        </CardView>
      {/key}
    {/if}
  {/if}
</div>
