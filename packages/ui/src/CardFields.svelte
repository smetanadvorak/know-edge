<!--
  Card form fields shared by the deck editor and the review "Edit card" form:
  label, type (Q/A or table), question + answer, or table grid + prefill %; optional hint.
  table grid: prompt, header row and body cells as inputs, add / remove rows and columns; written back as markdown.
  Grid / Text switch: text = one textarea with the prompt + markdown table; the choice is kept while the app is open.

  prompt:
    I'd like to add new type of knowledge: a table, where the hidden answers are in cells. Rating is table-wide.
    Optionally, allow presenting the table with x% of cells filled, at random, when practicing.
    I'd like to also optionally attach hints to cards. One hint per card. During practice, a button "show hint" if hint is present.
    would a table filling interface be possible instead of pure text? a simple one.
    Also would be a nice feature to optionally pas switch between the table interface you've added on my request and pure text table interface you did originally
-->
<script lang="ts" module>
  // table editing mode, shared by all forms while the app is open
  let table_mode = $state<'grid' | 'text'>('grid');
</script>

<script lang="ts">
  import { emptyTable, parseTable, tableMarkdown, type Draft, type Table } from '@know-edge/core';

  let { draft = $bindable() }: { draft: Draft } = $props();

  // table grid, kept in sync with draft.question
  function gridOf(text: string): Table
  {
    return parseTable(text) ?? { ...emptyTable(), before: text.trim() };
  }

  let grid = $state<Table>(gridOf(draft.question));
  // last text written from the grid; other changes of draft.question (new draft, type switch) re-parse the grid
  let synced = draft.question;

  $effect.pre(() =>
  {
    if (draft.question !== synced)
    {
      grid = gridOf(draft.question);
      synced = draft.question;
    }
  });

  function sync()
  {
    synced = tableMarkdown(grid);
    draft.question = synced;
  }

  function setBefore(value: string)
  {
    grid.before = value;
    sync();
  }

  function setHeader(c: number, value: string)
  {
    grid.header[c] = value;
    sync();
  }

  function setCell(r: number, c: number, value: string)
  {
    grid.rows[r][c] = value;
    sync();
  }

  function addRow()
  {
    grid.rows.push(grid.header.map(() => ''));
    sync();
  }

  function removeRow(r: number)
  {
    grid.rows.splice(r, 1);
    sync();
  }

  function addColumn()
  {
    grid.header.push('');
    grid.align.push('');
    for (const row of grid.rows) row.push('');
    sync();
  }

  function removeColumn(c: number)
  {
    grid.header.splice(c, 1);
    grid.align.splice(c, 1);
    for (const row of grid.rows) row.splice(c, 1);
    sync();
  }

  function focus(node: HTMLElement)
  {
    node.focus();
  }

  function focusFirst(node: HTMLElement, on: boolean)
  {
    if (on) node.focus();
  }
</script>

<div class="ke-ed-type">
  <input type="text" placeholder="Label (optional)" bind:value={draft.label} />
  <select bind:value={draft.kind} aria-label="Card type">
    <option value="qa">Q/A</option>
    <option value="table">Table</option>
  </select>
  {#if draft.kind === 'table'}
    <select bind:value={table_mode} aria-label="Table editing mode">
      <option value="grid">Grid</option>
      <option value="text">Text</option>
    </select>
    <input class="ke-ed-prefill" type="number" min="0" max="100" step="5" placeholder="Prefill %" title="Share of answer cells shown filled; empty = default" bind:value={draft.prefill} />
  {/if}
</div>
{#if draft.kind === 'table' && table_mode === 'text'}
  <textarea class="ke-ed-table" placeholder={'Prompt (optional)\n| Key | Answer |\n|---|---|\n| a | b |'} rows="6" bind:value={draft.question} use:focus></textarea>
{:else if draft.kind === 'table'}
  <textarea placeholder="Prompt (optional)" rows="1" value={grid.before} oninput={(e) => setBefore(e.currentTarget.value)}></textarea>
  <div class="ke-ed-grid-wrap">
    <table class="ke-ed-grid">
      <thead>
        <tr>
          {#each grid.header as cell, c (c)}
            <th><input type="text" placeholder="Header" value={cell} oninput={(e) => setHeader(c, e.currentTarget.value)} use:focusFirst={c === 0} /></th>
          {/each}
          <th><button title="Add column" onclick={addColumn}>+</button></th>
        </tr>
      </thead>
      <tbody>
        {#each grid.rows as row, r (r)}
          <tr>
            {#each row as cell, c (c)}
              <td><input type="text" placeholder={c === 0 ? 'Key' : 'Answer'} value={cell} oninput={(e) => setCell(r, c, e.currentTarget.value)} /></td>
            {/each}
            <td><button title="Remove row" disabled={grid.rows.length <= 1} onclick={() => removeRow(r)}>×</button></td>
          </tr>
        {/each}
        <tr>
          {#each grid.header as _, c (c)}
            <td><button title="Remove column" disabled={grid.header.length <= 1} onclick={() => removeColumn(c)}>×</button></td>
          {/each}
          <td></td>
        </tr>
      </tbody>
    </table>
    <button onclick={addRow}>Add row</button>
  </div>
{:else}
  <textarea placeholder="Question" rows="3" bind:value={draft.question} use:focus></textarea>
{/if}
<textarea placeholder="Hint (optional)" rows="1" bind:value={draft.hint}></textarea>
{#if draft.kind !== 'table'}
  <textarea placeholder="Answer" rows="4" bind:value={draft.answer}></textarea>
{/if}
