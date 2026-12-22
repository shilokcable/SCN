export const BENGALI_MONTHS = [
  'জানুয়ারি',
  'ফেব্রুয়ারি',
  'মার্চ',
  'এপ্রিল',
  'মে',
  'জুন',
  'জুলাই',
  'আগস্ট',
  'সেপ্টেম্বর',
  'অক্টোবর',
  'নভেম্বর',
  'ডিসেম্বর',
] as const;

const BN_DIGITS = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];

export function toBanglaDigits(num: number | string): string {
  return String(num).replace(/\d/g, (d) => BN_DIGITS[Number(d)] ?? d);
}

export function fromBanglaDigits(str: string): string {
  return String(str).replace(/[০-৯]/g, (d) => {
    const idx = BN_DIGITS.indexOf(d);
    return idx >= 0 ? String(idx) : d;
  });
}

/**
 * Converts a month label like "নভেম্বর ২০২৬" into an integer month index (year * 12 + monthIdx).
 */
export function parseMonthToSerial(monthStr?: string): number | null {
  if (!monthStr) return null;
  const trimmed = fromBanglaDigits(monthStr.trim());
  const monthIdx = BENGALI_MONTHS.findIndex((m) => trimmed.includes(m));
  if (monthIdx === -1) return null;
  const yearMatch = trimmed.match(/(\d{4})/);
  const year = yearMatch ? Number(yearMatch[1]) : 2026;
  return year * 12 + monthIdx;
}

export function formatSerialToMonth(serial: number): string {
  const year = Math.floor(serial / 12);
  const monthIdx = ((serial % 12) + 12) % 12;
  return `${BENGALI_MONTHS[monthIdx]} ${toBanglaDigits(year)}`;
}

export function getNextMonthName(currentMonth: string, offset = 1): string {
  const serial = parseMonthToSerial(currentMonth);
  if (serial === null) return 'ডিসেম্বর ২০২৬';
  return formatSerialToMonth(serial + offset);
}

/**
 * Returns -1 if a < b, 0 if a == b, 1 if a > b. Returns null if either cannot be parsed.
 */
export function compareMonths(a?: string, b?: string): number | null {
  const sa = parseMonthToSerial(a);
  const sb = parseMonthToSerial(b);
  if (sa === null || sb === null) return null;
  if (sa < sb) return -1;
  if (sa > sb) return 1;
  return 0;
}

export interface MonthSelectOption {
  value: string;
  label: string;
  offset: number;
}

export function getMonthOptionsAround(
  currentMonth: string,
  backMonths = 6,
  forwardMonths = 12
): MonthSelectOption[] {
  const base = parseMonthToSerial(currentMonth) ?? 2026 * 12 + 10;
  const options: MonthSelectOption[] = [];

  for (let offset = -backMonths; offset <= forwardMonths; offset++) {
    const value = formatSerialToMonth(base + offset);
    let hint = '';
    if (offset === 0) hint = ' (চলতি মাস)';
    else if (offset > 0) hint = ` (+${toBanglaDigits(offset)} মাস অগ্রিম)`;
    else hint = ` (${toBanglaDigits(Math.abs(offset))} মাস আগে)`;
    options.push({
      value,
      label: `${value}${hint}`,
      offset,
    });
  }

  return options;
}

/**
 * Returns the real-world current month label in Bengali based on Asia/Dhaka local calendar date.
 * On the 1st of any new month (00:00+ BD time), this advances automatically.
 */
export function getCalendarCurrentMonthBn(now: Date = new Date()): string {
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Dhaka',
      year: 'numeric',
      month: 'numeric',
    }).formatToParts(now);
    const year = Number(parts.find((p) => p.type === 'year')?.value);
    const monthNum = Number(parts.find((p) => p.type === 'month')?.value);
    if (year >= 2020 && monthNum >= 1 && monthNum <= 12) {
      return `${BENGALI_MONTHS[monthNum - 1]} ${toBanglaDigits(year)}`;
    }
  } catch {
    // Fallback to browser local date
  }
  const monthIdx = now.getMonth();
  const year = now.getFullYear();
  return `${BENGALI_MONTHS[monthIdx]} ${toBanglaDigits(year)}`;
}

/**
 * WiFi bills in the running calendar month (e.g. Nov'26 collected in Nov'26).
 * Dish bills postpaid after the month completes (e.g. Nov'26 bill is created Dec 1 and collected in Dec'26).
 */
export function getExpectedBillingMonthBn(
  business: 'wifi' | 'dish' = 'wifi',
  now: Date = new Date()
): string {
  const calendarMonth = getCalendarCurrentMonthBn(now);
  if (business === 'dish') {
    return getNextMonthName(calendarMonth, -1);
  }
  return calendarMonth;
}

/**
 * For a Dish billing month (e.g. "নভেম্বর ২০২৬"), returns the month in which it is collected ("ডিসেম্বর ২০২৬").
 */
export function getDishCollectionMonthBn(billingMonth: string): string {
  return getNextMonthName(billingMonth, 1);
}

/**
 * Returns YYYY-MM-DD in Asia/Dhaka timezone for any Date or ISO timestamp string.
 */
export function getDhakaDateStr(dateInput: Date | string = new Date()): string {
  try {
    const d = typeof dateInput === 'string' ? new Date(dateInput) : dateInput;
    if (isNaN(d.getTime())) {
      return typeof dateInput === 'string' ? dateInput.slice(0, 10) : '';
    }
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Dhaka',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(d);
  } catch {
    const d = typeof dateInput === 'string' ? new Date(dateInput) : dateInput;
    return isNaN(d.getTime()) ? '' : d.toISOString().slice(0, 10);
  }
}
