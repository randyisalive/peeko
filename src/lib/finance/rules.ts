export interface CategorizationRuleLike {
  id: number;
  pattern: string;
  matchType: string; // 'contains' | 'starts_with' | 'exact'
  txType: string; // 'any' | 'expense' | 'income'
  categoryId: number | null;
  accountId: number | null;
  tags: string | string[];
  priority: number;
  isActive: boolean;
}

export interface RuleMatchResult {
  ruleId: number;
  categoryId: number | null;
  accountId: number | null;
  tags: string[];
}

export interface IncomingDuplicateCandidate {
  date: string;
  amount: number;
  description: string;
  type?: string;
}

export interface ExistingDuplicateCandidate {
  date: string;
  amount: number;
  description: string;
  type?: string;
}

export function parseRuleTags(raw: string | string[]): string[] {
  if (Array.isArray(raw)) {
    return raw.map((t) => String(t).trim()).filter(Boolean);
  }
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed.map((t) => String(t).trim()).filter(Boolean);
    }
    return [];
  } catch {
    return [];
  }
}

/**
 * Matches a transaction description & type against active user-defined rules ordered by priority ASC.
 */
export function matchCategorizationRule(
  input: { description: string; type: string },
  rules: CategorizationRuleLike[]
): RuleMatchResult | null {
  const desc = input.description.trim().toLowerCase();
  if (!desc) return null;

  const sorted = [...rules]
    .filter((r) => r.isActive && r.pattern.trim().length > 0)
    .filter((r) => r.txType === 'any' || r.txType === input.type)
    .sort((a, b) => a.priority - b.priority || a.id - b.id);

  for (const rule of sorted) {
    const pat = rule.pattern.trim().toLowerCase();
    let matched = false;
    if (rule.matchType === 'exact') {
      matched = desc === pat;
    } else if (rule.matchType === 'starts_with') {
      matched = desc.startsWith(pat);
    } else {
      matched = desc.includes(pat);
    }

    if (matched) {
      return {
        ruleId: rule.id,
        categoryId: rule.categoryId,
        accountId: rule.accountId,
        tags: parseRuleTags(rule.tags),
      };
    }
  }

  return null;
}

function normalizeDescription(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function toEpochDay(isoDate: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate.trim());
  if (!m) return null;
  const y = parseInt(m[1], 10);
  const mo = parseInt(m[2], 10);
  const d = parseInt(m[3], 10);
  return Math.floor(Date.UTC(y, mo - 1, d) / 86_400_000);
}

/**
 * Detects likely duplicate incoming transactions by matching exact minor-unit amount,
 * matching transaction type (when present), normalized merchant text, and +/- 1 day tolerance.
 */
export function detectDuplicateTransactions(
  incoming: IncomingDuplicateCandidate[],
  existing: ExistingDuplicateCandidate[]
): Set<number> {
  const duplicates = new Set<number>();

  const existingIndexed = existing.map((ex) => ({
    amount: ex.amount,
    type: ex.type,
    day: toEpochDay(ex.date),
    date: ex.date,
    norm: normalizeDescription(ex.description),
  }));

  incoming.forEach((inc, index) => {
    const incDay = toEpochDay(inc.date);
    const incNorm = normalizeDescription(inc.description);

    const isDup = existingIndexed.some((ex) => {
      if (ex.amount !== inc.amount) return false;
      if (inc.type && ex.type && inc.type !== ex.type) return false;

      const sameDate =
        incDay !== null && ex.day !== null
          ? Math.abs(incDay - ex.day) <= 1
          : inc.date === ex.date;
      if (!sameDate) return false;

      if (!incNorm || !ex.norm) return inc.date === ex.date;
      if (ex.norm === incNorm) return true;
      if (incNorm.length >= 4 && ex.norm.length >= 4) {
        return ex.norm.includes(incNorm) || incNorm.includes(ex.norm);
      }
      return false;
    });

    if (isDup) {
      duplicates.add(index);
    }
  });

  return duplicates;
}
