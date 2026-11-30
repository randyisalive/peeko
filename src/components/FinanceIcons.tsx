import {
  ArrowLeftRight,
  Briefcase,
  Car,
  Coffee,
  CreditCard,
  Dumbbell,
  Film,
  GraduationCap,
  House,
  Landmark,
  ListTree,
  PiggyBank,
  ReceiptText,
  Shield,
  ShoppingBag,
  ShoppingCart,
  Tag,
  Utensils,
  Wallet,
  Zap,
  type LucideIcon,
} from 'lucide-react';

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
  ['piggy-bank', PiggyBank],
  ['dumbbell', Dumbbell],
]);

const nameIcons: Array<[RegExp, LucideIcon]> = [
  [/\b(gym|fitness|workout|pilates|yoga|olahraga)\b/i, Dumbbell],
  [/\b(coffee|kopi|cafe|café|starbucks)(?!\p{L})/iu, Coffee],
  [/\b(grocer(?:y|ies)|supermarket|pasar|sembako)\b/i, ShoppingCart],
  [/\b(dining|restaurant|makan|restoran)\b/i, Utensils],
  [/\b(rent|housing|sewa|kos)\b/i, House],
  [/\b(transport(?:ation)?|parking|fuel|bensin|parkir)\b/i, Car],
  [/\b(utilit(?:y|ies)|internet|electricity|listrik)\b/i, Zap],
  [/\b(insurance|healthcare|asuransi)\b/i, Shield],
  [/\b(entertainment|subscription(?:s)?|netflix|spotify|bioskop)\b/i, Film],
  [/\b(shopping|belanja)\b/i, ShoppingBag],
  [/\b(loan|debt|pinjaman|utang)\b/i, Landmark],
  [/\b(savings|investment(?:s)?|tabungan|investasi)\b/i, PiggyBank],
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

const iconClassName = 'size-4 shrink-0 text-slate-500 dark:text-slate-400';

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
