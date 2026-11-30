import { parseCsv, type ParsedCsv } from './csv';
import { toMinor } from './currency';
import { parseOfx, parseQif } from './statement-parsers';
import { statementEntrySchema, type StatementEntry } from './statement-review';

export function parseReviewCsv(text: string): ParsedCsv {
  const comma = parseCsv(text);
  if (comma.headers.length > 1) return comma;
  return parseCsv(text, ';');
}

function parseCsvDate(raw: string, dayFirst: boolean): string {
  const parts = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(raw);
  if (!parts) return raw;
  const [, left, right, year] = parts;
  const [day, month] = dayFirst ? [left, right] : [right, left];
  return `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
}

export function parseReviewCsvRows(
  rows: string[][],
  columns: { date: number; description: number; amount: number },
  dayFirst: boolean,
  decimalComma: boolean,
): StatementEntry[] {
  if (new Set(Object.values(columns)).size !== 3 || Object.values(columns).some((index) => index < 0)) {
    throw new Error('Choose a different column for each field.');
  }

  return rows.map((row, index) => {
    const amount = (row[columns.amount] ?? '').trim().replace(/^\((.*)\)$/, '-$1');
    const amountPattern = decimalComma
      ? /^[+-]?(?:\d+|\d{1,3}(?:\.\d{3})+)(?:,\d{1,2})?$/
      : /^[+-]?(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{1,2})?$/;
    const normalized = decimalComma ? amount.replace(/\./g, '').replace(',', '.') : amount;
    const parsed = statementEntrySchema.safeParse({
      date: parseCsvDate((row[columns.date] ?? '').trim(), dayFirst),
      description: row[columns.description]?.trim().slice(0, 200),
      signedAmount: amountPattern.test(amount) ? toMinor(normalized) : 0,
    });
    if (!parsed.success) throw new Error(`Check the date, description, or signed amount on CSV row ${index + 2}.`);
    return parsed.data;
  });
}

export function parseReviewBankFile(text: string, name: string): StatementEntry[] {
  const parsed = /\.qif$/i.test(name)
    ? parseQif(text, { strictDates: true })
    : parseOfx(text, { strictDates: true, useAmountSign: true });
  return parsed.map((row) => statementEntrySchema.parse({
    date: row.date,
    description: row.description.slice(0, 200),
    signedAmount: row.amount * (row.type === 'income' ? 1 : -1),
  }));
}
