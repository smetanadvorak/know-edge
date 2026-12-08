<!--
  One card as shown in practice: question (or table) + hint + answer, with "Show hint" / "Show answer" / "Show all".
  used by the review screen (with rating buttons as `actions`) and by the deck editor preview (no actions).
  table items: hidden cells are blank, click one to reveal it, "Show all" reveals the rest.
  a random share (prefill %) of the hidden cells starts filled; a new prefill value re-draws it until a cell is revealed.

  prompt:
    I'd like the question and answer be centered. also question text appears twice on card.
    Can there be also a bit more separation between them? Maybe present question in a div and answer in another div below?
    I'd like to add new type of knowledge: a table, where the hidden answers are in cells. Rating is table-wide.
    Optionally, allow presenting the table with x% of cells filled, at random, when practicing.
    I'd like to also optionally attach hints to cards. One hint per card. During practice, a button "show hint" if hint is present.
    I'd like a way to preview how the card would look in practice, from the editor
-->
<script lang="ts">
  import { untrack, type Snippet } from 'svelte';
  import { SvelteSet } from 'svelte/reactivity';
  import { cellKey, hiddenCells, parseTable, pickPrefill, type Draft } from '@know-edge/core';

  let { render, draft, source, prefill, done = $bindable(false), actions }: {
    // renders markdown text into an element (obsidian renderer or markdown-it in the web client)
    render: (el: HTMLElement, text: string, source: string) => void;
    draft: Draft;
    // deck path, for link resolution in the renderer
    source: string;
    // share (%) of hidden table cells shown filled
    prefill: number;
    // answer shown / all table cells shown; true at mount shows the card answered
    done?: boolean;
    // shown once the card is answered (rating buttons)
    actions?: Snippet;
  } = $props();

  function markdown(node: HTMLElement, text: string)
  {
    render(node, text, source);
    return { update: (t: string) => render(node, t, source) };
  }

  const start_done = untrack(() => done);
  let revealed = $state(start_done);
  let hint_shown = $state(false);

  // table items
  const table = $derived(draft.kind === 'table' ? parseTable(draft.question) : null);
  const hidden = $derived(table ? hiddenCells(table) : []);
  // cells shown: prefilled + revealed
  const filled = new SvelteSet<string>();
  let prefilled = $state(new Set<string>());
  // a cell was revealed by the user (then a new prefill value no longer re-draws)
  let clicked = $state(false);
  const all_shown = $derived(hidden.every((k) => filled.has(k)));

  function initTable()
  {
    filled.clear();
    prefilled = new Set(pickPrefill(hidden, prefill));
    for (const k of prefilled) filled.add(k);
    clicked = false;
  }

  function fillAll()
  {
    for (const k of hidden) filled.add(k);
    clicked = true;
  }

  function reveal(key: string)
  {
    filled.add(key);
    clicked = true;
  }

  // draw the prefill at mount, and again when the prefill value or the table changes (until a cell is revealed)
  let first = true;
  $effect(() =>
  {
    prefill;
    hidden;
    untrack(() =>
    {
      if (first && start_done) fillAll();
      else if (first || !clicked) initTable();
      first = false;
    });
  });

  $effect(() =>
  {
    done = table ? all_shown : revealed;
  });
</script>

{#snippet hint()}
  {#if hint_shown && draft.hint}
    <div class="ke-card ke-hint" use:markdown={draft.hint}></div>
  {/if}
{/snippet}

{#snippet show_row(label: string, onclick: () => void)}
  <div class="ke-show-row">
    {#if draft.hint && !hint_shown}
      <button onclick={() => (hint_shown = true)}>Show hint</button>
    {/if}
    <button class="mod-cta" {onclick}>{label}</button>
  </div>
{/snippet}

{#if table}
  {#if table.before}
    <div class="ke-card ke-question" use:markdown={table.before}></div>
  {/if}
  <div class="ke-card ke-table-card">
    <table class="ke-table">
      <thead>
        <tr>
          {#each table.header as cell, c (c)}
            <th style:text-align={table.align[c] || null} use:markdown={cell}></th>
          {/each}
        </tr>
      </thead>
      <tbody>
        {#each table.rows as row, r (r)}
          <tr>
            {#each row as cell, c (c)}
              {@const key = cellKey(r, c)}
              {#if hidden.includes(key) && !filled.has(key)}
                <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
                <td class="ke-cell-hidden" title="Reveal" onclick={() => reveal(key)}>?</td>
              {:else}
                <td
                  class:ke-cell-answer={hidden.includes(key) && !prefilled.has(key)}
                  style:text-align={table.align[c] || null}
                  use:markdown={cell}
                ></td>
              {/if}
            {/each}
          </tr>
        {/each}
      </tbody>
    </table>
  </div>
  {@render hint()}
  {#if all_shown}
    {@render actions?.()}
  {:else}
    {@render show_row('Show all', fillAll)}
  {/if}
{:else}
  <div class="ke-card ke-question" use:markdown={draft.question}></div>
  {@render hint()}
  {#if revealed}
    <div class="ke-card ke-answer" use:markdown={draft.answer}></div>
    {@render actions?.()}
  {:else}
    {@render show_row('Show answer', () => (revealed = true))}
  {/if}
{/if}
