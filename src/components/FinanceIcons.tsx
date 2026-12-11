import {
  ArrowLeftRight,
  ArrowDownLeft,
  Briefcase,
  Car,
  CarTaxiFront,
  Coffee,
  Coins,
  CreditCard,
  Dumbbell,
  Film,
  Fuel,
  GraduationCap,
  House,
  Landmark,
  ListTree,
  ReceiptText,
  RotateCcw,
  Shield,
  ShoppingBag,
  ShoppingCart,
  Tag,
  Utensils,
  Wallet,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import { isRefund, type DailySpendingTransaction } from '@/lib/finance/daily-spending';

const categoryIcons = new Map<string, LucideIcon>([
  ['wallet', Wallet],
  ['briefcase', Briefcase],
  ['home', House],
  ['house', House],
  ['zap', Zap],
  ['shopping-cart', ShoppingCart],
  ['car', Car],
  ['shield', Shield],
  ['utensils', Utensils],
  ['film', Film],
  ['shopping-bag', ShoppingBag],
  ['landmark', Landmark],
  ['piggy-bank', Coins],
  ['dumbbell', Dumbbell],
]);

const nameIcons: Array<[RegExp, LucideIcon]> = [
  [/\b(gym|fitness|workout|pilates|yoga|olahraga)\b/i, Dumbbell],
  [/\b(coffee|kopi|cafe|café|starbucks)(?!\p{L})/iu, Coffee],
  [/\b(grocer(?:y|ies)|supermarket|pasar|sembako|minimarket|alfamart|indomaret)\b/i, ShoppingCart],
  [/\b(dining|restaurant|meal|lunch|dinner|breakfast|makan|restoran|warung)\b/i, Utensils],
  [/\b(fuel|bensin|pertalite|pertamax|diesel|gas station|spbu)\b/i, Fuel],
  [/\b(ride|taxi|uber|lyft|grab(?:car|bike)?|gojek|goride|gocar|ojek)\b/i, CarTaxiFront],
  [/\b(rent|housing|sewa|kos)\b/i, House],
  [/\b(transport(?:ation)?|parking|fuel|bensin|parkir)\b/i, Car],
  [/\b(utilit(?:y|ies)|internet|electricity|listrik)\b/i, Zap],
  [/\b(insurance|healthcare|asuransi)\b/i, Shield],
  [/\b(entertainment|subscription(?:s)?|netflix|spotify|bioskop)\b/i, Film],
  [/\b(shopping|belanja)\b/i, ShoppingBag],
  [/\b(loan|debt|pinjaman|utang)\b/i, Landmark],
  [/\b(savings|investment(?:s)?|tabungan|investasi)\b/i, Coins],
  [/\b(freelance|side income)\b/i, Briefcase],
  [/\b(salary|income|payroll|gaji)\b/i, Wallet],
];

const lenderIcons = new Map<string, LucideIcon>([
  ['auto', Car],
  ['mortgage', House],
  ['student', GraduationCap],
  ['credit_card', CreditCard],
]);

function getNameIcon(name: string) {
  return nameIcons.find(([pattern]) => pattern.test(name))?.[1];
}

function getCategoryIcon(name: string, icon?: string) {
  return categoryIcons.get(icon ?? '') ?? getNameIcon(name);
}

const iconClassName = 'size-4 shrink-0 text-ny-muted';

const dailyCategoryStyles: Record<string, [string, string]> = {
  'Salary & Income': ['wallet', 'bg-emerald-100 text-emerald-950'],
  'Freelance & Side Income': ['briefcase', 'bg-teal-100 text-teal-950'],
  'Housing & Rent': ['home', 'bg-sky-100 text-sky-950'],
  'Utilities & Internet': ['zap', 'bg-yellow-100 text-yellow-950'],
  Groceries: ['shopping-cart', 'bg-lime-100 text-lime-950'],
  Transportation: ['car', 'bg-indigo-100 text-indigo-950'],
  'Insurance & Healthcare': ['shield', 'bg-cyan-100 text-cyan-950'],
  'Dining & Coffee': ['utensils', 'bg-amber-100 text-amber-950'],
  'Entertainment & Subscriptions': ['film', 'bg-violet-100 text-violet-950'],
  'Shopping & Lifestyle': ['shopping-bag', 'bg-pink-100 text-pink-950'],
  'Loan Payment': ['landmark', 'bg-rose-100 text-rose-950'],
  'Savings & Investments': ['piggy-bank', 'bg-blue-100 text-blue-950'],
  Other: ['tag', 'bg-slate-100 text-slate-950'],
};

export function getDailyActivityAppearance(
  name: string,
  icon?: string,
  transaction?: DailySpendingTransaction
) {
  const [defaultIcon, color] = Object.hasOwn(dailyCategoryStyles, name)
    ? dailyCategoryStyles[name]
    : dailyCategoryStyles.Other;
  const categoryIcon = categoryIcons.get(icon ?? defaultIcon) ?? getCategoryIcon(name, defaultIcon) ?? Tag;
  if (transaction?.type === 'transfer') return { Icon: ArrowLeftRight, color };
  if (transaction?.type === 'income') return { Icon: isRefund(transaction) ? RotateCcw : ArrowDownLeft, color };
  return { Icon: (transaction && getNameIcon(transaction.description)) ?? categoryIcon, color };
}

export function DailyActivityIcon({
  categoryName,
  categoryIcon,
  transaction,
}: {
  categoryName: string;
  categoryIcon?: string;
  transaction?: DailySpendingTransaction;
}) {
  const { Icon, color } = getDailyActivityAppearance(categoryName, categoryIcon, transaction);
  return (
    <span className={`inline-flex size-5 shrink-0 items-center justify-center rounded-md ${color}`}>
      <Icon aria-hidden="true" className="size-3.5" />
    </span>
  );
}

export function CategoryIcon({ name, icon, split }: { name: string; icon?: string; split?: boolean }) {
  const Icon = split ? ListTree : getCategoryIcon(name, icon) ?? Tag;
  return <Icon aria-hidden="true" className={iconClassName} />;
}

export function TransactionIcon({
  description,
  categoryName = '',
  categoryIcon,
  type,
}: {
  description: string;
  categoryName?: string;
  categoryIcon?: string;
  type?: string;
}) {
  const fallback = type === 'income' ? Wallet : ReceiptText;
  const Icon = type === 'transfer'
    ? ArrowLeftRight
    : getNameIcon(description) ?? getCategoryIcon(categoryName, categoryIcon) ?? fallback;
  return <Icon aria-hidden="true" className={iconClassName} />;
}

export function LenderIcon({ name, loanType = '' }: { name: string; loanType?: string }) {
  if (/\bgo[\s-]*pay\b/i.test(name)) {
    return <GoPayMark className={iconClassName} />;
  }

  const Icon = lenderIcons.get(loanType) ?? Landmark;
  return <Icon aria-hidden="true" className={iconClassName} />;
}

// GoPay symbol from https://commons.wikimedia.org/wiki/File:GoPay_logo.svg
function GoPayMark({ className }: { className: string }) {
  return (
    <svg aria-hidden="true" focusable="false" viewBox="0 0 640 580" className={className}>
      <path fill="#00AED6" fillRule="evenodd" d="M600.69,277.94c-2.79-61.35-55.77-108.75-117.12-105.97H179.61c-11.15,0-22.31-8.37-22.31-22.31s8.37-19.52,22.31-19.52h309.53c-2.79-39.04-30.67-80.87-72.5-86.45-89.23-16.73-181.26-16.73-270.49,0-50.19,8.37-86.45,58.56-94.81,105.97-13.94,94.81-13.94,189.62,0,284.44,11.15,55.77,55.77,97.6,111.54,105.97,114.33,13.94,223.09,13.94,334.63,0,50.19-5.58,80.87-52.98,92.02-100.39,11.15-55.77,13.94-108.75,11.15-161.74h0ZM503.09,342.08v19.52c0,11.15-8.37,22.31-22.31,22.31s-22.31-8.37-22.31-22.31v-19.52c-8.24-5.03-11.15-13.94-11.15-22.31,0-16.73,16.32-30.67,33.05-30.67,13.94,0,32.49,11.22,32.49,30.53.47,9.89-4.71,19.78-9.77,22.46h0Z" />
    </svg>
  );
}
