/**
 * Text operations on a deck file used by the deck editor panel:
 * add child, add sibling, update, delete, move up/down, indent/outdent, move to (drag and drop).
 * each op gets the parsed deck and the file lines, mutates the lines in place, returns false if it could not apply.
 * items are found by id, or by heading line when the ref has no id.
 *
 * prompt:
 *   Can we establish rathern an interface for createion?
 *   1. let's go with b directly (deck editor panel: tree, add child / sibling, edit, delete, move up/down,
 *      inline q/a editor, two-way sync with the file)
 *   (change the level of an item: indent / outdent buttons; new card form continues as a sibling) I'd like to be able to change the level of an item. By default, new card is sibling, not child.
 *   (drag and drop of items in the deck editor, desktop only) Can the cards in editor mode be dragged to put them in a different place in list or change their parent attribution? ... ok, desktop only.
 *   I'd like to add new type of knowledge: a table, where the hidden answers are in cells. Rating is table-wide.
 *   Optionally, allow presenting the table with x% of cells filled, at random, when practicing.
 *   I'd like to also optionally attach hints to cards. One hint per card. During practice, a button "show hint" if hint is present.
 */
import { walk } from './parser';
import type { Deck, Item, ItemKind } from './types';

export interface Draft
{
  label: string;
  kind: ItemKind;
  // table items: the table markdown
  question: string;
  answer: string;
  // '' = none
  hint: string;
  // table items only: 0-100, null = default
  prefill: number | null;
}

export function emptyDraft(kind: ItemKind = 'qa'): Draft
{
  return { label: '', kind, question: '', answer: '', hint: '', prefill: null };
}

export function draftOf(item: Item): Draft
{
  return { label: item.title, kind: item.kind, question: item.question, answer: item.answer, hint: item.hint, prefill: item.prefill };
}

export interface Ref
{
  id: string | null;
  line: number;
}

export interface EditorActions
{
  addChild: (parent: Ref | null, draft: Draft) => Promise<string | null>;
  addSibling: (ref: Ref, draft: Draft) => Promise<string | null>;
  update: (ref: Ref, draft: Draft) => Promise<boolean>;
  remove: (ref: Ref, label: string) => void;
  move: (ref: Ref, dir: -1 | 1) => Promise<boolean>;
  shift: (ref: Ref, dir: -1 | 1) => Promise<boolean>;
  moveTo: (ref: Ref, target: Ref, where: DropWhere) => Promise<boolean>;
}

// where a dragged item lands relative to the target: same level before / after it, or as its last child
export type DropWhere = 'before' | 'after' | 'child';

export function refOf(item: Item): Ref
{
  return { id: item.id, line: item.line };
}

export function refMatches(ref: Ref, item: Item): boolean
{
  return ref.id !== null ? item.id === ref.id : item.line === ref.line;
}

export function findItem(deck: Deck, ref: Ref): Item | null
{
  let found: Item | null = null;
  walk(deck.roots, (item) =>
  {
    if (!found && refMatches(ref, item)) found = item;
  });
  return found;
}

function markerLines(marker: string, text: string): string[]
{
  const parts = text.trim().split('\n');
  parts[0] = (marker + parts[0]).trimEnd();
  return parts;
}

export function itemLines(level: number, id: string, draft: Draft): string[]
{
  const label = draft.label.trim();
  const heading = '#'.repeat(level) + (label ? ' ' + label : '') + ' ^' + id;
  // hint goes after the question / table, before the answer
  const hint = draft.hint.trim() ? markerLines('H: ', draft.hint) : [];
  if (draft.kind === 'table')
  {
    const p = draft.prefill;
    const marker = typeof p === 'number' && Number.isFinite(p) ? `T: ${Math.max(0, Math.min(100, Math.round(p)))}%` : 'T:';
    return [heading, marker, ...draft.question.trim().split('\n'), ...hint];
  }
  return [heading, ...markerLines('Q: ', draft.question), ...hint, ...markerLines('A: ', draft.answer)];
}

// replace lines [start, end) with block, keeping one blank line around it
function replaceRange(lines: string[], start: number, end: number, block: string[]): void
{
  const out = block.slice();
  if (start > 0 && lines[start - 1].trim() !== '') out.unshift('');
  if (end >= lines.length || lines[end].trim() !== '') out.push('');
  lines.splice(start, end - start, ...out);
}

export function addChild(deck: Deck, lines: string[], parent_ref: Ref | null, draft: Draft, id: string): boolean
{
  if (parent_ref === null)
  {
    replaceRange(lines, lines.length, lines.length, itemLines(1, id, draft));
    return true;
  }
  const parent = findItem(deck, parent_ref);
  if (!parent || parent.level >= 6) return false;
  replaceRange(lines, parent.end, parent.end, itemLines(parent.level + 1, id, draft));
  return true;
}

export function addSibling(deck: Deck, lines: string[], ref: Ref, draft: Draft, id: string): boolean
{
  const item = findItem(deck, ref);
  if (!item) return false;
  replaceRange(lines, item.end, item.end, itemLines(item.level, id, draft));
  return true;
}

// rewrites the heading and the body up to the first child; other text in the body is dropped
export function updateItem(deck: Deck, lines: string[], ref: Ref, draft: Draft): boolean
{
  const item = findItem(deck, ref);
  if (!item || item.id === null) return false;
  const body_end = item.children.length ? item.children[0].line : item.end;
  replaceRange(lines, item.line, body_end, itemLines(item.level, item.id, draft));
  return true;
}

export function deleteItem(deck: Deck, lines: string[], ref: Ref): boolean
{
  const item = findItem(deck, ref);
  if (!item) return false;
  lines.splice(item.line, item.end - item.line);
  return true;
}

function blockWithBlank(lines: string[], item: Item): string[]
{
  const block = lines.slice(item.line, item.end);
  if (block[block.length - 1].trim() !== '') block.push('');
  return block;
}

export function moveItem(deck: Deck, lines: string[], ref: Ref, dir: -1 | 1): boolean
{
  const item = findItem(deck, ref);
  if (!item) return false;
  const siblings = item.parent ? item.parent.children : deck.roots;
  const other = siblings[siblings.indexOf(item) + dir];
  if (!other) return false;
  const [first, second] = dir < 0 ? [other, item] : [item, other];
  const swapped = [...blockWithBlank(lines, second), ...blockWithBlank(lines, first)];
  lines.splice(first.line, second.end - first.line, ...swapped);
  return true;
}

function deepestLevel(item: Item): number
{
  let level = item.level;
  walk(item.children, (d) =>
  {
    level = Math.max(level, d.level);
  });
  return level;
}

// add (+1) or remove (-1) one '#' on every heading of the subtree
function shiftHeadings(lines: string[], item: Item, dir: -1 | 1): void
{
  walk([item], (d) =>
  {
    lines[d.line] = dir > 0 ? '#' + lines[d.line] : lines[d.line].slice(1);
  });
}

// dir 1: the item becomes the last child of its previous sibling.
// dir -1: the item becomes the next sibling of its parent (moved after the parent's subtree).
// the whole subtree moves with it.
export function shiftItem(deck: Deck, lines: string[], ref: Ref, dir: -1 | 1): boolean
{
  const item = findItem(deck, ref);
  if (!item) return false;
  if (dir > 0)
  {
    const siblings = item.parent ? item.parent.children : deck.roots;
    if (siblings.indexOf(item) === 0 || deepestLevel(item) >= 6) return false;
    shiftHeadings(lines, item, 1);
    return true;
  }
  const parent = item.parent;
  if (!parent) return false;
  shiftHeadings(lines, item, -1);
  if (item.end === parent.end) return true;
  const block = blockWithBlank(lines, item);
  lines.splice(item.line, item.end - item.line);
  const at = parent.end - (item.end - item.line);
  if (at > 0 && lines[at - 1].trim() !== '') block.unshift('');
  lines.splice(at, 0, ...block);
  return true;
}

function isInside(node: Item, root: Item): boolean
{
  for (let n: Item | null = node; n; n = n.parent) if (n === root) return true;
  return false;
}

function dropLevel(target: Item, where: DropWhere): number
{
  return where === 'child' ? target.level + 1 : target.level;
}

// false when the target is the item or inside its subtree, or the subtree would go deeper than 6
export function canMoveTo(deck: Deck, ref: Ref, target_ref: Ref, where: DropWhere): boolean
{
  const item = findItem(deck, ref);
  const target = findItem(deck, target_ref);
  if (!item || !target || isInside(target, item)) return false;
  return deepestLevel(item) + dropLevel(target, where) - item.level <= 6;
}

// moves the item with its subtree next to the target (before / after) or under it (last child), fixing heading levels
export function moveTo(deck: Deck, lines: string[], ref: Ref, target_ref: Ref, where: DropWhere): boolean
{
  if (!canMoveTo(deck, ref, target_ref, where)) return false;
  const item = findItem(deck, ref)!;
  const target = findItem(deck, target_ref)!;
  const delta = dropLevel(target, where) - item.level;
  const block = lines.slice(item.line, item.end);
  walk([item], (d) =>
  {
    block[d.line - item.line] = '#'.repeat(d.level + delta) + block[d.line - item.line].slice(d.level);
  });
  if (block[block.length - 1].trim() !== '') block.push('');
  let at = where === 'before' ? target.line : target.end;
  lines.splice(item.line, item.end - item.line);
  // the target is outside the moved block, so the insert point is either before it or after it
  if (at >= item.end) at -= item.end - item.line;
  if (at > 0 && lines[at - 1].trim() !== '') block.unshift('');
  lines.splice(at, 0, ...block);
  return true;
}
