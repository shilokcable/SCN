import {
  BusinessLine,
  CollectionRecord,
  ExpenseRecord,
  MonthlySnapshot,
} from '../types/isp';
import {
  BENGALI_MONTHS,
  formatSerialToMonth,
  fromBanglaDigits,
  getCalendarCurrentMonthBn,
  parseMonthToSerial,
} from './months';

const EN_SHORT_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

export interface LineLedgerDataset {
  currentMonth: string;
  collections: CollectionRecord[];
  expenses: ExpenseRecord[];
  monthlySnapshots: MonthlySnapshot[];
}

export interface MonthFinancialMetrics {
  collected: number;
  expense: number;
  net: number;
  collectionCount: number;
  expenseCount: number;
}

export interface RangeTotals extends MonthFinancialMetrics {
  from: string;
  to: string;
  monthsCount: number;
}

export interface SummaryMonthRow {
  month: string;
  shortLabel: string;
  serial: number;
  inDishRange: boolean;
  inWifiRange: boolean;
  dish: MonthFinancialMetrics;
  wifi: MonthFinancialMetrics;
  combined: MonthFinancialMetrics;
}

export interface IncomeExpenseSummaryReport {
  dishRange: RangeTotals;
  wifiRange: RangeTotals;
  combinedTotal: MonthFinancialMetrics;
  rows: SummaryMonthRow[];
}

export function formatMonthShortEn(monthStr: string): string {
  const serial = parseMonthToSerial(monthStr);
  if (serial === null) return monthStr;
  const year = Math.floor(serial / 12);
  const monthIdx = ((serial % 12) + 12) % 12;
  const shortYear = String(year).slice(-2);
  return `${EN_SHORT_MONTHS[monthIdx]} '${shortYear}`;
}

export function formatMonthOptionLabel(monthStr: string): string {
  const serial = parseMonthToSerial(monthStr);
  if (serial === null) return monthStr;
  return `${monthStr} (${formatMonthShortEn(monthStr)})`;
}

export function getJanuaryOfMonthYear(monthStr: string): string {
  const serial = parseMonthToSerial(monthStr);
  const year = serial !== null ? Math.floor(serial / 12) : new Date().getFullYear();
  return formatSerialToMonth(year * 12); // January (index 0)
}

export function getDecemberOfMonthYear(monthStr: string): string {
  const serial = parseMonthToSerial(monthStr);
  const year = serial !== null ? Math.floor(serial / 12) : new Date().getFullYear();
  return formatSerialToMonth(year * 12 + 11); // December (index 11)
}

export function getSelectableSummaryMonths(
  wifi: LineLedgerDataset,
  dish: LineLedgerDataset
): string[] {
  const years = new Set<number>();
  const calendarNow = getCalendarCurrentMonthBn();
  const calSerial = parseMonthToSerial(calendarNow);
  if (calSerial !== null) {
    years.add(Math.floor(calSerial / 12));
  } else {
    years.add(new Date().getFullYear());
  }

  const collectYearFromMonth = (m?: string) => {
    if (!m) return;
    const s = parseMonthToSerial(m);
    if (s !== null) {
      years.add(Math.floor(s / 12));
    } else {
      const mYear = fromBanglaDigits(m).match(/(\d{4})/);
      if (mYear) years.add(Number(mYear[1]));
    }
  };

  [wifi, dish].forEach((ds) => {
    collectYearFromMonth(ds.currentMonth);
    ds.monthlySnapshots.forEach((s) => collectYearFromMonth(s.month));
    ds.collections.forEach((c) => collectYearFromMonth(c.month));
    ds.expenses.forEach((e) => collectYearFromMonth(e.month));
  });

  const serialSet = new Set<number>();
  years.forEach((y) => {
    for (let m = 0; m < 12; m++) {
      serialSet.add(y * 12 + m);
    }
  });

  return Array.from(serialSet)
    .sort((a, b) => a - b)
    .map((s) => formatSerialToMonth(s));
}

export function computeLineMonthFinancials(
  dataset: LineLedgerDataset,
  month: string
): MonthFinancialMetrics {
  const isCurrent = month === dataset.currentMonth;
  const snap = !isCurrent
    ? dataset.monthlySnapshots.find((s) => s.month === month) || null
    : null;

  const colFromAll = dataset.collections.filter((c) => c.month === month);
  const resolvedCollections = isCurrent
    ? colFromAll
    : snap && snap.collections.length >= colFromAll.length
    ? snap.collections
    : colFromAll;

  const expFromAll = dataset.expenses.filter((e) => e.month === month);
  const resolvedExpenses = isCurrent
    ? expFromAll
    : snap && expFromAll.length === 0
    ? snap.expenses
    : expFromAll;

  const collected = resolvedCollections.reduce((sum, c) => sum + (c.amount || 0), 0);
  const expense = resolvedExpenses.reduce((sum, e) => sum + (e.amount || 0), 0);

  return {
    collected,
    expense,
    net: collected - expense,
    collectionCount: resolvedCollections.length,
    expenseCount: resolvedExpenses.length,
  };
}

function normalizeSerialRange(fromMonth: string, toMonth: string): {
  startSerial: number;
  endSerial: number;
  fromLabel: string;
  toLabel: string;
} {
  const fallback = parseMonthToSerial(getCalendarCurrentMonthBn()) ?? 2026 * 12 + 10;
  const s1 = parseMonthToSerial(fromMonth) ?? fallback;
  const s2 = parseMonthToSerial(toMonth) ?? s1;
  if (s1 <= s2) {
    return {
      startSerial: s1,
      endSerial: s2,
      fromLabel: formatSerialToMonth(s1),
      toLabel: formatSerialToMonth(s2),
    };
  }
  return {
    startSerial: s2,
    endSerial: s1,
    fromLabel: formatSerialToMonth(s2),
    toLabel: formatSerialToMonth(s1),
  };
}

export function buildIncomeExpenseSummaryReport(params: {
  wifi: LineLedgerDataset;
  dish: LineLedgerDataset;
  dishFrom: string;
  dishTo: string;
  wifiFrom: string;
  wifiTo: string;
}): IncomeExpenseSummaryReport {
  const dishBounds = normalizeSerialRange(params.dishFrom, params.dishTo);
  const wifiBounds = normalizeSerialRange(params.wifiFrom, params.wifiTo);

  const minSerial = Math.min(dishBounds.startSerial, wifiBounds.startSerial);
  const maxSerial = Math.max(dishBounds.endSerial, wifiBounds.endSerial);

  const dishTotals: RangeTotals = {
    from: dishBounds.fromLabel,
    to: dishBounds.toLabel,
    monthsCount: dishBounds.endSerial - dishBounds.startSerial + 1,
    collected: 0,
    expense: 0,
    net: 0,
    collectionCount: 0,
    expenseCount: 0,
  };

  const wifiTotals: RangeTotals = {
    from: wifiBounds.fromLabel,
    to: wifiBounds.toLabel,
    monthsCount: wifiBounds.endSerial - wifiBounds.startSerial + 1,
    collected: 0,
    expense: 0,
    net: 0,
    collectionCount: 0,
    expenseCount: 0,
  };

  const rows: SummaryMonthRow[] = [];

  for (let serial = minSerial; serial <= maxSerial; serial++) {
    const month = formatSerialToMonth(serial);
    const inDishRange = serial >= dishBounds.startSerial && serial <= dishBounds.endSerial;
    const inWifiRange = serial >= wifiBounds.startSerial && serial <= wifiBounds.endSerial;

    if (!inDishRange && !inWifiRange) {
      continue;
    }

    const dishMetrics: MonthFinancialMetrics = inDishRange
      ? computeLineMonthFinancials(params.dish, month)
      : { collected: 0, expense: 0, net: 0, collectionCount: 0, expenseCount: 0 };

    const wifiMetrics: MonthFinancialMetrics = inWifiRange
      ? computeLineMonthFinancials(params.wifi, month)
      : { collected: 0, expense: 0, net: 0, collectionCount: 0, expenseCount: 0 };

    if (inDishRange) {
      dishTotals.collected += dishMetrics.collected;
      dishTotals.expense += dishMetrics.expense;
      dishTotals.net += dishMetrics.net;
      dishTotals.collectionCount += dishMetrics.collectionCount;
      dishTotals.expenseCount += dishMetrics.expenseCount;
    }

    if (inWifiRange) {
      wifiTotals.collected += wifiMetrics.collected;
      wifiTotals.expense += wifiMetrics.expense;
      wifiTotals.net += wifiMetrics.net;
      wifiTotals.collectionCount += wifiMetrics.collectionCount;
      wifiTotals.expenseCount += wifiMetrics.expenseCount;
    }

    const combined: MonthFinancialMetrics = {
      collected: dishMetrics.collected + wifiMetrics.collected,
      expense: dishMetrics.expense + wifiMetrics.expense,
      net: dishMetrics.net + wifiMetrics.net,
      collectionCount: dishMetrics.collectionCount + wifiMetrics.collectionCount,
      expenseCount: dishMetrics.expenseCount + wifiMetrics.expenseCount,
    };

    rows.push({
      month,
      shortLabel: formatMonthShortEn(month),
      serial,
      inDishRange,
      inWifiRange,
      dish: dishMetrics,
      wifi: wifiMetrics,
      combined,
    });
  }

  return {
    dishRange: dishTotals,
    wifiRange: wifiTotals,
    combinedTotal: {
      collected: dishTotals.collected + wifiTotals.collected,
      expense: dishTotals.expense + wifiTotals.expense,
      net: dishTotals.net + wifiTotals.net,
      collectionCount: dishTotals.collectionCount + wifiTotals.collectionCount,
      expenseCount: dishTotals.expenseCount + wifiTotals.expenseCount,
    },
    rows,
  };
}

export function getLineLabelBn(line: BusinessLine): string {
  return line === 'dish' ? 'Dish (কেবল টিভি)' : 'WiFi (ইন্টারনেট)';
}

export function getShortRangeText(fromMonth: string, toMonth: string): string {
  if (fromMonth === toMonth) return `${fromMonth} (${formatMonthShortEn(fromMonth)})`;
  return `${fromMonth} (${formatMonthShortEn(fromMonth)}) — ${toMonth} (${formatMonthShortEn(toMonth)})`;
}

export { BENGALI_MONTHS };
