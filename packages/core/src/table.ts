/**
 * Markdown table of a table item (T:): parsing into cells, hidden cells, random prefill.
 * header row and first column are shown; other non-empty body cells are hidden (the answers).
 *
 * prompt:
 *   I'd like to add new type of knowledge: a table, where the hidden answers are in cells. Rating is table-wide.
 *   Optionally, allow presenting the table with x% of cells filled, at random, when practicing.
 *   would a table filling interface be possible instead of pure text? a simple one.
 */

export interface Table
{
  // markdown before the table, shown as a prompt
  before: string;
  header: string[];
  // per column, from the separator row: 'left' | 'center' | 'right' | ''
  align: string[];
  // body rows, padded / cut to the header width
  rows: string[][];
}

const sep_cell_re = /^:?-+:?$/;

function splitRow(line: string): string[]
{
  let s = line.trim();
  if (s.startsWith('|')) s = s.slice(1);
  if (s.endsWith('|') && !s.endsWith('\\|')) s = s.slice(0, -1);
  return s.split(/(?<!\\)\|/).map((c) => c.trim());
}

function isSeparator(line: string): boolean
{
  if (!line.includes('-')) return false;
  const cells = splitRow(line);
  return cells.length > 0 && cells.every((c) => sep_cell_re.test(c));
}

function alignOf(cell: string): string
{
  const left = cell.startsWith(':');
  const right = cell.endsWith(':');
  if (left && right) return 'center';
  if (right) return 'right';
  if (left) return 'left';
  return '';
}

// first pipe table in the text; null if there is none
export function parseTable(text: string): Table | null
{
  const lines = text.split('\n');
  for (let i = 0; i + 1 < lines.length; i++)
  {
    if (!lines[i].includes('|') || !isSeparator(lines[i + 1])) continue;
    const header = splitRow(lines[i]);
    const align = splitRow(lines[i + 1]).map(alignOf);
    const width = header.length;
    const rows: string[][] = [];
    for (let j = i + 2; j < lines.length && lines[j].trim() !== '' && lines[j].includes('|'); j++)
    {
      const cells = splitRow(lines[j]).slice(0, width);
      while (cells.length < width) cells.push('');
      rows.push(cells);
    }
    while (align.length < width) align.push('');
    return { before: lines.slice(0, i).join('\n').trim(), header, align: align.slice(0, width), rows };
  }
  return null;
}

export function cellKey(row: number, col: number): string
{
  return `${row}:${col}`;
}

// keys of the cells asked in review: body cells outside the first column, non-empty
export function hiddenCells(table: Table): string[]
{
  const keys: string[] = [];
  table.rows.forEach((row, r) => row.forEach((cell, c) =>
  {
    if (c > 0 && cell !== '') keys.push(cellKey(r, c));
  }));
  return keys;
}

// random round(percent% of keys)
export function pickPrefill(keys: string[], percent: number): string[]
{
  const pool = keys.slice();
  const count = Math.round(pool.length * Math.max(0, Math.min(100, percent)) / 100);
  for (let i = pool.length - 1; i > 0; i--)
  {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, count);
}

// table with one row, width columns, all empty
export function emptyTable(width = 2): Table
{
  const blank = () => Array.from({ length: width }, () => '');
  return { before: '', header: blank(), align: blank(), rows: [blank()] };
}

// text of a table item; without the table when all its cells are empty
export function tableMarkdown(table: Table): string
{
  const before = table.before.trim();
  const cells = [...table.header, ...table.rows.flat()];
  if (cells.every((c) => c.trim() === '')) return before;
  const esc = (c: string) => c.trim().replace(/(?<!\\)\|/g, '\\|');
  const row = (cells: string[]) => '| ' + cells.map(esc).join(' | ') + ' |';
  const sep = (a: string) => (a === 'center' ? ':---:' : a === 'right' ? '---:' : a === 'left' ? ':---' : '---');
  const lines = [row(table.header), '|' + table.align.map(sep).join('|') + '|', ...table.rows.map(row)];
  return (before ? before + '\n' : '') + lines.join('\n');
}
