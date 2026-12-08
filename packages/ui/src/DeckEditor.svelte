<!--
  Deck editor panel: tree of the open deck file with add child / add sibling / move / indent / outdent / edit / delete.
  clicking a node opens the inline editor. the node under the editor cursor is highlighted.
  after saving a new card the form stays open as a sibling of that card.
  the new card form is an overlay centered on the screen, with the landing place as breadcrumbs (parents, then the previous sibling).
  rows can be dragged (desktop): drop on the top / bottom part of a row = before / after it, middle = as its last child.
  new card form: arrows (or shift+left / shift+right) move where the card lands, closer to the root or deeper.
  shift/cmd/ctrl+enter saves, escape cancels.
  "Preview" in the form shows the card as in practice (CardView), live while typing; the toggle stays on across forms.

  prompt:
    Can we establish rathern an interface for createion?
    1. let's go with b directly
    2. yes. (pre-select from editor cursor)
    3. yes. (after save, keep the form open with the new card as parent)
    (web: own empty message when there is no deck) then let's add this featrure.
    (change the level of an item: indent / outdent buttons; new card form continues as a sibling) I'd like to be able to change the level of an item. By default, new card is sibling, not child.
    (new card placement in the form: buttons + keys) add controls that adjust where new card is to be landed: sibling of current or child, etc.
    shift enter to save as it is now, ctlr left - move closer to root, ctrl right - move towards the child.
    (cmd+arrows on mac, ctrl+arrows elsewhere) It seems that on mac it needs to be cmd+arrow, not ctrl+arrow
    (drag and drop of items in the deck editor, desktop only) Can the cards in editor mode be dragged to put them in a different place in list or change their parent attribution? ... ok, desktop only.
    (shift+arrows instead) actually, ctrl arrow was bad idea from my part, because I use them a lot for putting cursor at the end of words. Maybe shift plus arrow on both platforms would be better
    I'd like a way to preview how the card would look in practice, from the editor
    In editor, i'd like to have the new card widget in the center of the sreen (vertical center). In can be an overlay instead of in-written to the tree. It would be helpful for the overlay to show the breadcrumbs of the subtree it's being put it (just the chain of parents and previous sibling if any).
    I'd like to add new type of knowledge: a table, where the hidden answers are in cells. Rating is table-wide.
    Optionally, allow presenting the table with x% of cells filled, at random, when practicing.
-->
<script lang="ts">
  import type { Readable } from 'svelte/store';
  import CardFields from './CardFields.svelte';
  import CardView from './CardView.svelte';
  import { ancestors, canMoveTo, draftOf, emptyDraft, findItem, itemLabel, refMatches, refOf, type Deck, type DropWhere, type Draft, type EditorActions, type Item, type Ref } from '@know-edge/core';

  type Editing =
    | { mode: 'edit'; ref: Ref }
    | { mode: 'child'; parent: Ref | null }
    | { mode: 'sibling'; ref: Ref };

  let { deck, selected, actions, setIcon, render, table_prefill = 0, emptyText = 'Open a markdown file.' }: {
    deck: Readable<Deck | null>;
    selected: Readable<number | null>;
    actions: EditorActions;
    // puts a named (lucide) icon into an element
    setIcon: (el: HTMLElement, name: string) => void;
    // renders markdown text into an element, for the card preview
    render: (el: HTMLElement, text: string, source: string) => void;
    // default prefill % of table items, for the card preview
    table_prefill?: number;
    // shown when no deck is bound
    emptyText?: string;
  } = $props();

  function icon(node: HTMLElement, name: string)
  {
    setIcon(node, name);
    return { update: (n: string) => setIcon(node, n) };
  }

  let editing = $state<Editing | null>(null);
  let draft = $state<Draft>(emptyDraft());
  let previewing = $state(false);

  // close the form when another file is bound
  let last_path = '';
  $effect(() =>
  {
    const path = $deck?.path ?? '';
    if (path !== last_path)
    {
      last_path = path;
      editing = null;
    }
  });

  function startEdit(item: Item)
  {
    editing = { mode: 'edit', ref: refOf(item) };
    draft = draftOf(item);
  }

  function startChild(parent: Item | null)
  {
    editing = { mode: 'child', parent: parent ? refOf(parent) : null };
    draft = emptyDraft();
  }

  function startSibling(item: Item)
  {
    editing = { mode: 'sibling', ref: refOf(item) };
    draft = emptyDraft();
  }

  function cancel()
  {
    editing = null;
  }

  // where the new card would land, one step closer to the root (-1) or deeper (1); null if not possible
  function placementStep(e: Editing, dir: -1 | 1): Editing | null
  {
    if (!$deck || e.mode === 'edit') return null;
    if (e.mode === 'sibling')
    {
      const item = findItem($deck, e.ref);
      if (!item) return null;
      if (dir > 0) return item.level < 6 ? { mode: 'child', parent: refOf(item) } : null;
      return item.parent ? { mode: 'sibling', ref: refOf(item.parent) } : null;
    }
    if (e.parent === null)
    {
      // new multicard at the end of the file: deeper = child of the last root
      const last = $deck.roots[$deck.roots.length - 1];
      return dir > 0 && last ? { mode: 'child', parent: refOf(last) } : null;
    }
    const parent = findItem($deck, e.parent);
    if (!parent) return null;
    if (dir < 0) return { mode: 'sibling', ref: refOf(parent) };
    const last = parent.children[parent.children.length - 1];
    return last && last.level < 6 ? { mode: 'child', parent: refOf(last) } : null;
  }

  function movePlacement(dir: -1 | 1)
  {
    const next = editing && placementStep(editing, dir);
    if (next) editing = next;
  }

  // where the new card lands: its parents (root first), the sibling it comes after (null = first), its level
  function placement(e: Editing): { parents: Item[]; prev: Item | null; level: number }
  {
    if (!$deck || e.mode === 'edit') return { parents: [], prev: null, level: 1 };
    if (e.mode === 'child' && e.parent === null)
    {
      return { parents: [], prev: $deck.roots[$deck.roots.length - 1] ?? null, level: 1 };
    }
    if (e.mode === 'child')
    {
      const parent = findItem($deck, e.parent!);
      if (!parent) return { parents: [], prev: null, level: 1 };
      return { parents: [...ancestors(parent), parent], prev: parent.children[parent.children.length - 1] ?? null, level: parent.level + 1 };
    }
    const item = findItem($deck, e.ref);
    if (!item) return { parents: [], prev: null, level: 1 };
    return { parents: ancestors(item), prev: item, level: item.level };
  }

  function label(item: Item): string
  {
    return itemLabel(item) || '(empty)';
  }

  async function save()
  {
    if (!editing || !draft.question.trim()) return;
    const values = { ...draft };
    if (editing.mode === 'edit')
    {
      if (await actions.update(editing.ref, values)) editing = null;
      return;
    }
    const new_id = editing.mode === 'child'
      ? await actions.addChild(editing.parent, values)
      : await actions.addSibling(editing.ref, values);
    if (!new_id) return;
    // continue with a sibling of the new card
    editing = { mode: 'sibling', ref: { id: new_id, line: -1 } };
    draft = emptyDraft(values.kind);
  }

  function onFormKey(e: KeyboardEvent)
  {
    if (e.key === 'Enter' && (e.shiftKey || e.metaKey || e.ctrlKey))
    {
      e.preventDefault();
      save();
    }
    else if (e.shiftKey && !e.metaKey && !e.ctrlKey && !e.altKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight') && editing?.mode !== 'edit')
    {
      e.preventDefault();
      movePlacement(e.key === 'ArrowLeft' ? -1 : 1);
    }
    else if (e.key === 'Escape')
    {
      e.preventDefault();
      cancel();
    }
  }

  function isEdited(item: Item): boolean
  {
    return editing?.mode === 'edit' && refMatches(editing.ref, item);
  }

  // drag and drop
  let drag_ref = $state<Ref | null>(null);
  let drop = $state<{ ref: Ref; where: DropWhere } | null>(null);

  function onDragStart(e: DragEvent, item: Item)
  {
    drag_ref = refOf(item);
    e.dataTransfer!.effectAllowed = 'move';
    // firefox starts a drag only with some data set
    e.dataTransfer!.setData('text/plain', item.id ?? '');
  }

  function onDragOver(e: DragEvent, item: Item)
  {
    if (!drag_ref || !$deck) return;
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const y = (e.clientY - rect.top) / rect.height;
    const where: DropWhere = y < 0.3 ? 'before' : y > 0.7 ? 'after' : 'child';
    const target = refOf(item);
    if (!canMoveTo($deck, drag_ref, target, where))
    {
      drop = null;
      return;
    }
    e.preventDefault();
    e.dataTransfer!.dropEffect = 'move';
    drop = { ref: target, where };
  }

  function onDragLeave(e: DragEvent, item: Item)
  {
    // entering a child element of the row also fires dragleave
    if ((e.currentTarget as HTMLElement).contains(e.relatedTarget as Node)) return;
    if (drop && refMatches(drop.ref, item)) drop = null;
  }

  function onDrop(e: DragEvent)
  {
    e.preventDefault();
    if (drag_ref && drop) actions.moveTo(drag_ref, drop.ref, drop.where);
    onDragEnd();
  }

  function onDragEnd()
  {
    drag_ref = null;
    drop = null;
  }

  function dropClass(item: Item): string
  {
    return drop && refMatches(drop.ref, item) ? `ke-drop-${drop.where}` : '';
  }

  function act(e: MouseEvent, fn: () => void)
  {
    e.stopPropagation();
    fn();
  }
</script>

{#snippet form()}
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div class="ke-ed-form" onkeydown={onFormKey}>
    {#if editing && editing.mode !== 'edit'}
      {@const place = placement(editing)}
      <div class="ke-ed-placement">
        <button class="clickable-icon" aria-label="Closer to root (Shift+Left)" disabled={!placementStep(editing, -1)} use:icon={'arrow-left'} onclick={() => movePlacement(-1)}></button>
        <button class="clickable-icon" aria-label="Deeper (Shift+Right)" disabled={!placementStep(editing, 1)} use:icon={'arrow-right'} onclick={() => movePlacement(1)}></button>
        <span class="ke-level">L{place.level}</span>
        <span class="ke-ed-placement-text">
          {#if place.parents.length === 0}
            <span class="ke-crumb">New multicard</span>
          {/if}
          {#each place.parents as node, i (node.line)}
            {#if i > 0}<span class="ke-sep">›</span>{/if}
            <span class="ke-crumb">{label(node)}</span>
          {/each}
          {#if place.prev}
            <span class="ke-ed-after">after: {label(place.prev)}</span>
          {:else if place.parents.length}
            <span class="ke-ed-after">first child</span>
          {/if}
        </span>
      </div>
    {/if}
    <CardFields bind:draft />
    <div class="ke-ed-form-buttons">
      <button class="mod-cta" disabled={!draft.question.trim()} onclick={save}>Save</button>
      <button onclick={cancel}>Cancel</button>
      <button class="ke-ed-preview-toggle" class:is-active={previewing} onclick={() => (previewing = !previewing)}>{previewing ? 'Hide preview' : 'Preview'}</button>
    </div>
    {#if previewing && $deck}
      <div class="ke-ed-preview">
        <CardView {render} {draft} source={$deck.path} prefill={typeof draft.prefill === 'number' ? draft.prefill : table_prefill} />
      </div>
    {/if}
  </div>
{/snippet}

{#snippet node_view(item: Item)}
  <li>
    {#if isEdited(item)}
      {@render form()}
    {:else}
      <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
      <div
        class="ke-ed-row {dropClass(item)}"
        class:ke-selected={$selected === item.line}
        class:ke-dragging={drag_ref !== null && refMatches(drag_ref, item)}
        draggable={editing === null}
        ondragstart={(e) => onDragStart(e, item)}
        ondragover={(e) => onDragOver(e, item)}
        ondragleave={(e) => onDragLeave(e, item)}
        ondrop={onDrop}
        ondragend={onDragEnd}
        onclick={() => startEdit(item)}
      >
        <span class="ke-level">L{item.level}</span>
        <span class="ke-ed-label" class:ke-ed-structural={!item.question}>{itemLabel(item) || '(empty)'}</span>
        <span class="ke-ed-actions">
          <button class="clickable-icon" aria-label="Add child" use:icon={'corner-down-right'} onclick={(e) => act(e, () => startChild(item))}></button>
          <button class="clickable-icon" aria-label="Add sibling" use:icon={'plus'} onclick={(e) => act(e, () => startSibling(item))}></button>
          <button class="clickable-icon" aria-label="Move up" use:icon={'arrow-up'} onclick={(e) => act(e, () => actions.move(refOf(item), -1))}></button>
          <button class="clickable-icon" aria-label="Move down" use:icon={'arrow-down'} onclick={(e) => act(e, () => actions.move(refOf(item), 1))}></button>
          <button class="clickable-icon" aria-label="Outdent" use:icon={'arrow-left'} onclick={(e) => act(e, () => actions.shift(refOf(item), -1))}></button>
          <button class="clickable-icon" aria-label="Indent" use:icon={'arrow-right'} onclick={(e) => act(e, () => actions.shift(refOf(item), 1))}></button>
          <button class="clickable-icon" aria-label="Delete" use:icon={'trash-2'} onclick={(e) => act(e, () => actions.remove(refOf(item), itemLabel(item)))}></button>
        </span>
      </div>
    {/if}
    {#if item.children.length}
      <ul>
        {#each item.children as child (child.id ?? 'l' + child.line)}
          {@render node_view(child)}
        {/each}
      </ul>
    {/if}
  </li>
{/snippet}

<div class="ke-editor">
  {#if !$deck}
    <div class="ke-done">{emptyText}</div>
  {:else}
    <div class="ke-ed-header">
      <span class="ke-deck">{$deck.path}</span>
      <button onclick={() => startChild(null)}>New multicard</button>
    </div>
    <ul class="ke-ed-tree">
      {#each $deck.roots as root (root.id ?? 'l' + root.line)}
        {@render node_view(root)}
      {/each}
    </ul>
    {#if editing && editing.mode !== 'edit'}
      <div class="ke-ed-overlay">
        {@render form()}
      </div>
    {/if}
  {/if}
</div>
