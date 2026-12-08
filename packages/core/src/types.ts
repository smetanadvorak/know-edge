/**
 * Shared types: deck tree items, review log entries, session steps.
 *
 * prompt:
 *   group qa threads into single entity ... extend the multicard idea into a tree,
 *   that is being able to have multiple follow-ups on the same level, each potentially starting a subtree.
 *   markdown with chapter structure for the tree ... top level # to split between questions,
 *   so that one file is multiple questions.
 *   2. separate file  3. markers  4. block id per item
 *   I'd like to add new type of knowledge: a table, where the hidden answers are in cells. Rating is table-wide.
 *   Optionally, allow presenting the table with x% of cells filled, at random, when practicing.
 *   I'd like to also optionally attach hints to cards. One hint per card. During practice, a button "show hint" if hint is present.
 */

import { parseTable } from './table';

// 'qa': Q:/A: item; 'table': T: item, question holds the table markdown, answer is empty
export type ItemKind = 'qa' | 'table';

export interface Item
{
  id: string | null;
  level: number;
  title: string;
  kind: ItemKind;
  question: string;
  answer: string;
  // optional, '' = none
  hint: string;
  // table items: share of hidden cells shown filled (0-100), from `T: n%`; null = default
  prefill: number | null;
  // 0-based line index of the heading in the file
  line: number;
  // 0-based line index where the item's subtree ends (exclusive)
  end: number;
  parent: Item | null;
  children: Item[];
}

export interface Deck
{
  path: string;
  roots: Item[];
}

export interface LogEntry
{
  // item id
  id: string;
  // unix time, ms
  t: number;
  // fsrs rating: 1 again, 2 hard, 3 good, 4 easy
  r: number;
}

export interface SessionStep
{
  item: Item;
  unit: Item;
  deck_path: string;
}

export function isCard(item: Item): boolean
{
  return item.id !== null && item.question.length > 0;
}

export function ancestors(item: Item): Item[]
{
  const path: Item[] = [];
  let node = item.parent;
  while (node)
  {
    path.unshift(node);
    node = node.parent;
  }
  return path;
}

export function itemLabel(item: Item, max_len = 50): string
{
  if (item.title) return item.title;
  let first = item.question.split('\n')[0].trim();
  if (item.kind === 'table')
  {
    // prompt line, else the header cells
    const table = parseTable(item.question);
    if (table) first = table.before.split('\n')[0].trim() || table.header.join(' | ');
  }
  return first.length > max_len ? first.slice(0, max_len) + '…' : first;
}
