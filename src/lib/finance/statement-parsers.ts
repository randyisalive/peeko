import { toMinor } from './currency';
import { statementDateSchema } from './statement-review';

export interface ParsedStatementRow {
  date: string; // YYYY-MM-DD
  description: string;
  amount: number; // positive integer minor units
  type: 'income' | 'expense';
}

function normalizeOfxDate(raw: string, strict: boolean): string {
  const digits = raw.replace(/[^0-9]/g, '');
  if (digits.length >= 8) {
    return `${digits.slice(0, 4)}-${digits.slice(4, 6)}-${digits.slice(6, 8)}`;
  }
  return strict ? '' : new Date().toISOString().slice(0, 10);
}

function extractOfxTag(block: string, tag: string): string {
  const xmlRe = new RegExp(`<${tag}>([^<\\r\\n]+)(?:</${tag}>)?`, 'i');
  const m = block.match(xmlRe);
  return m?.[1]?.trim() ?? '';
}

/**
 * Parses SGML or XML OFX/QFX bank statement <STMTTRN> blocks.
 */
export function parseOfx(text: string, options?: { strictDates?: boolean; useAmountSign?: boolean }): ParsedStatementRow[] {
  const blocks = text.split(/<STMTTRN>/i).slice(1);
  const results: ParsedStatementRow[] = [];

  for (const rawBlock of blocks) {
    const block = rawBlock.split(/<\/STMTTRN>/i)[0] ?? rawBlock;
    const rawAmt = extractOfxTag(block, 'TRNAMT');
    const rawDate = extractOfxTag(block, 'DTPOSTED');
    const name = extractOfxTag(block, 'NAME');
    const memo = extractOfxTag(block, 'MEMO');
    const trnType = extractOfxTag(block, 'TRNTYPE').toUpperCase();

    const signedMinor = toMinor(rawAmt);
    if (signedMinor === 0) continue;

    const isIncome =
      signedMinor > 0 && (options?.useAmountSign || !['DEBIT', 'PAYMENT', 'FEE'].includes(trnType));
    const description = [name, memo && memo !== name ? memo : ''].filter(Boolean).join(' — ');

    const date = normalizeOfxDate(rawDate, options?.strictDates ?? false);
    if (options?.strictDates && !statementDateSchema.safeParse(date).success) {
      throw new Error('The OFX file contains a missing or invalid posting date.');
    }
    results.push({
      date,
      description: description || 'OFX Transaction',
      amount: Math.abs(signedMinor),
      type: isIncome ? 'income' : 'expense',
    });
  }

  return results;
}

function normalizeQifDate(raw: string, strict: boolean): string {
  const trimmed = raw.trim().replace(/'/g, '/');
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;

  const parts = trimmed.split(/[\/\-]/);
  if (parts.length === 3) {
    let [p1, p2, p3] = parts.map((p) => p.trim());
    if (p1.length === 4) {
      return `${p1}-${p2.padStart(2, '0')}-${p3.padStart(2, '0')}`;
    }
    if (p3.length === 2) {
      p3 = Number(p3) >= 70 ? `19${p3}` : `20${p3}`;
    }
    // QIF standard is MM/DD/YYYY
    const m = parseInt(p1, 10);
    const d = parseInt(p2, 10);
    if (m > 12 && d <= 12) {
      return `${p3}-${String(d).padStart(2, '0')}-${String(m).padStart(2, '0')}`;
    }
    return `${p3}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  }

  if (strict) return '';
  const dt = new Date(trimmed);
  return Number.isNaN(dt.getTime())
    ? new Date().toISOString().slice(0, 10)
    : dt.toISOString().slice(0, 10);
}

/**
 * Parses Quicken Interchange Format (QIF) records separated by '^'.
 */
export function parseQif(text: string, options?: { strictDates?: boolean }): ParsedStatementRow[] {
  const lines = text.split(/\r?\n/);
  const results: ParsedStatementRow[] = [];

  let date = '';
  let amountStr = '';
  let payee = '';
  let memo = '';

  const flush = () => {
    const signedMinor = toMinor(amountStr);
    if (signedMinor !== 0) {
      const desc = [payee, memo && memo !== payee ? memo : ''].filter(Boolean).join(' — ');
      const normalizedDate = date
        ? normalizeQifDate(date, options?.strictDates ?? false)
        : options?.strictDates ? '' : new Date().toISOString().slice(0, 10);
      if (options?.strictDates && !statementDateSchema.safeParse(normalizedDate).success) {
        throw new Error('The QIF file contains a missing or invalid posting date.');
      }
      results.push({
        date: normalizedDate,
        description: desc || 'QIF Transaction',
        amount: Math.abs(signedMinor),
        type: signedMinor > 0 ? 'income' : 'expense',
      });
    }
    date = '';
    amountStr = '';
    payee = '';
    memo = '';
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('!')) continue;
    if (line === '^') {
      flush();
      continue;
    }
    const code = line[0];
    const val = line.slice(1).trim();
    if (code === 'D') date = val;
    else if (code === 'T' || code === 'U') amountStr = val;
    else if (code === 'P') payee = val;
    else if (code === 'M') memo = val;
  }

  if (amountStr) flush();
  return results;
}
