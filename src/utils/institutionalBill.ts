import { Client } from '../types/isp';
import {
  getClientDiscountAmount,
  getEffectiveMonthlyBill,
  getClientTotalDue,
} from './storage';
import {
  formatSerialToMonth,
  parseMonthToSerial,
  toBanglaDigits,
} from './months';

export interface InstitutionalBillLineItem {
  id: string;
  monthLabel: string;
  description: string;
  amount: number; // positive = charge, negative = discount/credit
  kind: 'arrears' | 'current' | 'discount' | 'credit' | 'custom';
}

export interface InstitutionalBillBreakdown {
  items: InstitutionalBillLineItem[];
  dueMonthNames: string[];
  previousDue: number;
  packageFee: number;
  discountApplied: number;
  creditsApplied: number;
  netMonthlyBill: number;
  totalPayable: number;
}

/**
 * Splits a client's carried-forward previousDue into exact Bengali month names
 * working backwards from `currentMonth`, ordered oldest -> newest.
 */
export function getUnpaidPreviousMonthDetails(
  client: Client,
  currentMonth: string
): { monthName: string; amount: number; isPartial: boolean }[] {
  const previousDue = Math.max(0, Math.round(client.previousDue || 0));
  if (previousDue <= 0) return [];

  const netMonthly = getEffectiveMonthlyBill(client);
  const currentSerial = parseMonthToSerial(currentMonth);

  if (netMonthly <= 0 || currentSerial === null) {
    return [
      {
        monthName: 'পূর্ববর্তী মাস(সমূহ)',
        amount: previousDue,
        isPartial: false,
      },
    ];
  }

  const fullMonths = Math.floor(previousDue / netMonthly);
  const remainder = previousDue % netMonthly;
  const maxMonths = 24;
  const entries: { monthName: string; amount: number; isPartial: boolean }[] = [];

  for (let i = 1; i <= Math.min(fullMonths, maxMonths); i++) {
    entries.push({
      monthName: formatSerialToMonth(currentSerial - i),
      amount: netMonthly,
      isPartial: false,
    });
  }

  if (fullMonths >= maxMonths) {
    const remainingCarry = previousDue - maxMonths * netMonthly;
    if (remainingCarry > 0) {
      entries.push({
        monthName: `${formatSerialToMonth(currentSerial - maxMonths - 1)} ও পূর্বের বকেয়া`,
        amount: remainingCarry,
        isPartial: true,
      });
    }
  } else if (remainder > 0) {
    entries.push({
      monthName: formatSerialToMonth(currentSerial - fullMonths - 1),
      amount: remainder,
      isPartial: true,
    });
  }

  return entries.reverse();
}

export function computeInstitutionalBillBreakdown(
  client: Client,
  currentMonth: string
): InstitutionalBillBreakdown {
  const isDish = client.businessLine === 'dish';
  const previousDue = Math.max(0, Math.round(client.previousDue || 0));
  const packageFee = client.status === 'active' ? Math.max(0, Math.round(client.monthlyFee || 0)) : 0;
  const discountApplied =
    client.status === 'active' ? Math.max(0, Math.round(getClientDiscountAmount(client))) : 0;
  const netMonthlyBill = Math.max(0, packageFee - discountApplied);
  const creditsApplied = Math.max(
    0,
    Math.round((client.paidThisMonth || 0) + Math.max(0, client.advanceBalance || 0))
  );

  const items: InstitutionalBillLineItem[] = [];
  const unpaidPrev = getUnpaidPreviousMonthDetails(client, currentMonth);
  const dueMonthNames: string[] = [];

  unpaidPrev.forEach((entry, idx) => {
    dueMonthNames.push(entry.monthName);
    items.push({
      id: `arrears-${idx}-${entry.monthName}`,
      monthLabel: entry.monthName,
      description: entry.isPartial
        ? 'পূর্ববর্তী বকেয়া (আংশিক)'
        : isDish
        ? 'পূর্ববর্তী বকেয়া ডিশ কেবল সেবা'
        : 'পূর্ববর্তী বকেয়া ইন্টারনেট সেবা',
      amount: entry.amount,
      kind: 'arrears',
    });
  });

  // Current billing month line
  items.push({
    id: `current-${currentMonth}`,
    monthLabel: currentMonth,
    description:
      client.status === 'active'
        ? isDish
          ? `চলতি মাসের ডিশ কেবল সেবা (${client.packageSpeed || 'Dish TV'})`
          : `চলতি মাসের ব্রডব্যান্ড ইন্টারনেট (${client.packageSpeed || 'Broadband'})`
        : 'চলতি মাস (সংযোগ সাময়িক বন্ধ)',
    amount: packageFee,
    kind: 'current',
  });

  if (client.status === 'active' && packageFee > 0 && (client.paidThisMonth || 0) < netMonthlyBill) {
    dueMonthNames.push(`${currentMonth} (চলতি)`);
  }

  if (discountApplied > 0) {
    items.push({
      id: 'discount-monthly',
      monthLabel: currentMonth,
      description: 'প্রাতিষ্ঠানিক / মাসিক বিশেষ ছাড় (Discount)',
      amount: -discountApplied,
      kind: 'discount',
    });
  }

  if (creditsApplied > 0) {
    items.push({
      id: 'credit-paid',
      monthLabel: currentMonth,
      description: 'ইতিমধ্যে পরিশোধিত / অগ্রিম সমন্বয় (Paid / Adjusted)',
      amount: -creditsApplied,
      kind: 'credit',
    });
  }

  const totalPayable = Math.max(0, getClientTotalDue(client, currentMonth));

  return {
    items,
    dueMonthNames,
    previousDue,
    packageFee,
    discountApplied,
    creditsApplied,
    netMonthlyBill,
    totalPayable,
  };
}

const EN_ONES = [
  '',
  'One',
  'Two',
  'Three',
  'Four',
  'Five',
  'Six',
  'Seven',
  'Eight',
  'Nine',
  'Ten',
  'Eleven',
  'Twelve',
  'Thirteen',
  'Fourteen',
  'Fifteen',
  'Sixteen',
  'Seventeen',
  'Eighteen',
  'Nineteen',
];
const EN_TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

function twoDigitsEn(n: number): string {
  if (n < 20) return EN_ONES[n];
  const t = Math.floor(n / 10);
  const o = n % 10;
  return o ? `${EN_TENS[t]} ${EN_ONES[o]}` : EN_TENS[t];
}

function threeDigitsEn(n: number): string {
  const h = Math.floor(n / 100);
  const rem = n % 100;
  const parts: string[] = [];
  if (h > 0) parts.push(`${EN_ONES[h]} Hundred`);
  if (rem > 0) parts.push(twoDigitsEn(rem));
  return parts.join(' ');
}

export function amountToWordsEn(rawAmount: number): string {
  const n = Math.max(0, Math.round(rawAmount));
  if (n === 0) return 'Taka Zero Only';

  const crore = Math.floor(n / 10000000);
  const lakh = Math.floor((n % 10000000) / 100000);
  const thousand = Math.floor((n % 100000) / 1000);
  const rest = n % 1000;

  const parts: string[] = [];
  if (crore > 0) parts.push(`${threeDigitsEn(crore)} Crore`);
  if (lakh > 0) parts.push(`${twoDigitsEn(lakh)} Lakh`);
  if (thousand > 0) parts.push(`${twoDigitsEn(thousand)} Thousand`);
  if (rest > 0) parts.push(threeDigitsEn(rest));

  return `Taka ${parts.join(' ')} Only`;
}

export interface InstitutionalMessagePreset {
  id: 'standard' | 'overdue' | 'regular';
  label: string;
  build: (params: {
    clientName: string;
    currentMonth: string;
    dueMonthsSummary: string;
    hasPreviousDue: boolean;
    totalPayable: number;
    businessNumber: string;
    dueDateFormatted: string;
  }) => string;
}

export const INSTITUTIONAL_MESSAGE_PRESETS: InstitutionalMessagePreset[] = [
  {
    id: 'standard',
    label: 'স্ট্যান্ডার্ড অফিশিয়াল অনুরোধ',
    build: ({
      currentMonth,
      dueMonthsSummary,
      hasPreviousDue,
      totalPayable,
      businessNumber,
      dueDateFormatted,
    }) =>
      hasPreviousDue
        ? `মহোদয়, সাদর সালাম ও শুভেচ্ছা গ্রহণ করুন। আপনার প্রতিষ্ঠানে চলমান SCN ইন্টারনেট/কেবল সেবার ${currentMonth} মাসের বিলসহ পূর্ববর্তী বকেয়া (${dueMonthsSummary}) বাবদ মোট ৳${toBanglaDigits(
            totalPayable
          )}/- প্রদেয় হয়েছে। নিরবচ্ছিন্ন ও দ্রুতগতির সেবা অব্যাহত রাখতে অনুগ্রহপূর্বক আগামী ${dueDateFormatted} তারিখের মধ্যে নগদ অথবা বিকাশ/নগদ (${businessNumber}) নম্বরে বিলটি পরিশোধ করে অফিসিয়াল রশিদ বুঝে নেওয়ার জন্য বিনীত অনুরোধ জানাচ্ছি।`
        : `মহোদয়, সাদর সালাম ও শুভেচ্ছা গ্রহণ করুন। আপনার প্রতিষ্ঠানে চলমান SCN সেবার ${currentMonth} মাসের নিয়মিত মাসিক বিল বাবদ মোট ৳${toBanglaDigits(
            totalPayable
          )}/- প্রস্তুত করা হয়েছে। অনুগ্রহপূর্বক আগামী ${dueDateFormatted} তারিখের মধ্যে নগদ অথবা বিকাশ/নগদ (${businessNumber}) নম্বরে বিল পরিশোধ করে অফিসিয়াল রশিদ সংগ্রহ করার জন্য বিনীত অনুরোধ জানাচ্ছি। আমাদের সাথে থাকার জন্য আন্তরিক ধন্যবাদ।`,
  },
  {
    id: 'overdue',
    label: 'বকেয়া পরিশোধের জরুরি তাগাদা',
    build: ({
      dueMonthsSummary,
      totalPayable,
      businessNumber,
      dueDateFormatted,
    }) =>
      `মহোদয়, সম্মানপূর্বক জানানো যাচ্ছে যে, আপনার প্রতিষ্ঠানের নামে একাধিক মাসের বকেয়া (${dueMonthsSummary || 'চলতি ও পূর্ববর্তী মাস'}) বাবদ মোট ৳${toBanglaDigits(
        totalPayable
      )}/- অপরিশোধিত রয়েছে। অটোমেটেড সিস্টেমে সংযোগ সাময়িকভাবে বিচ্ছিন্ন হওয়া এড়াতে অনুগ্রহপূর্বক আগামী ${dueDateFormatted} তারিখের মধ্যে সম্পূর্ণ বকেয়া বিল নগদ বা বিকাশ/নগদ (${businessNumber}) নম্বরে পরিশোধ করার জন্য বিশেষভাবে অনুরোধ করা যাচ্ছে।`,
  },
  {
    id: 'regular',
    label: 'নিয়মিত কর্পোরেট কৃতজ্ঞতা বার্তা',
    build: ({ currentMonth, totalPayable, businessNumber }) =>
      `মহোদয়, শীলক কেবল নেটওয়ার্ক (SCN)-এর প্রতি আপনার প্রতিষ্ঠানের আস্থা ও নিয়মিত সহযোগিতার জন্য আন্তরিক কৃতজ্ঞতা প্রকাশ করছি। ${currentMonth} মাসের মাসিক সার্ভিস চার্জ ৳${toBanglaDigits(
        totalPayable
      )}/- আপনার প্রতিষ্ঠানের হিসাব অনুমোদনের জন্য প্রেরণ করা হলো। পেমেন্ট সংক্রান্ত যেকোনো প্রয়োজনে সরাসরি ${businessNumber} নম্বরে যোগাযোগ করুন।`,
  },
];
