import React, { useMemo, useState } from 'react';
import {
  BusinessLine,
  CollectionRecord,
  Collector,
  ExpenseRecord,
  MonthlySnapshot,
} from '../types/isp';
import {
  getCollections,
  getCurrentMonth,
  getExpenses,
  getMonthlySnapshots,
} from '../utils/storage';
import {
  buildIncomeExpenseSummaryReport,
  formatMonthOptionLabel,
  getDecemberOfMonthYear,
  getJanuaryOfMonthYear,
  getSelectableSummaryMonths,
  getShortRangeText,
  LineLedgerDataset,
} from '../utils/ledgerSummary';
import { getCalendarCurrentMonthBn, toBanglaDigits } from '../utils/months';
import { SCNLogo } from './SCNLogo';
import {
  ArrowLeft,
  CalendarRange,
  CopyCheck,
  Printer,
  RotateCcw,
  Tv,
  Wallet,
  Wifi,
} from 'lucide-react';

export interface SummaryMonthRanges {
  dishFrom: string;
  dishTo: string;
  wifiFrom: string;
  wifiTo: string;
}

interface ProfitSummaryReportProps {
  mode: 'dashboard' | 'print';
  activeBusinessLine: BusinessLine;
  activeCurrentMonth: string;
  activeCollections: CollectionRecord[];
  activeExpenses: ExpenseRecord[];
  activeMonthlySnapshots: MonthlySnapshot[];
  collectors?: Collector[];
  ranges: SummaryMonthRanges;
  onChangeRanges: (next: SummaryMonthRanges) => void;
  onOpenPrintView?: () => void;
  onBack?: () => void;
}

function formatTk(amount: number): string {
  const abs = Math.abs(Math.round(amount));
  const formatted = `৳${abs.toLocaleString('en-IN')}`;
  return amount < 0 ? `-${formatted}` : formatted;
}

export const ProfitSummaryReport: React.FC<ProfitSummaryReportProps> = ({
  mode,
  activeBusinessLine,
  activeCurrentMonth,
  activeCollections,
  activeExpenses,
  activeMonthlySnapshots,
  collectors = [],
  ranges,
  onChangeRanges,
  onOpenPrintView,
  onBack,
}) => {
  const [printOrientation, setPrintOrientation] = useState<'landscape' | 'portrait'>('landscape');

  const wifiDataset: LineLedgerDataset = useMemo(
    () =>
      activeBusinessLine === 'wifi'
        ? {
            currentMonth: activeCurrentMonth,
            collections: activeCollections,
            expenses: activeExpenses,
            monthlySnapshots: activeMonthlySnapshots,
          }
        : {
            currentMonth: getCurrentMonth('wifi'),
            collections: getCollections('wifi'),
            expenses: getExpenses('wifi'),
            monthlySnapshots: getMonthlySnapshots('wifi'),
          },
    [activeBusinessLine, activeCurrentMonth, activeCollections, activeExpenses, activeMonthlySnapshots]
  );

  const dishDataset: LineLedgerDataset = useMemo(
    () =>
      activeBusinessLine === 'dish'
        ? {
            currentMonth: activeCurrentMonth,
            collections: activeCollections,
            expenses: activeExpenses,
            monthlySnapshots: activeMonthlySnapshots,
          }
        : {
            currentMonth: getCurrentMonth('dish'),
            collections: getCollections('dish'),
            expenses: getExpenses('dish'),
            monthlySnapshots: getMonthlySnapshots('dish'),
          },
    [activeBusinessLine, activeCurrentMonth, activeCollections, activeExpenses, activeMonthlySnapshots]
  );

  const selectableMonths = useMemo(
    () => getSelectableSummaryMonths(wifiDataset, dishDataset),
    [wifiDataset, dishDataset]
  );

  const report = useMemo(
    () =>
      buildIncomeExpenseSummaryReport({
        wifi: wifiDataset,
        dish: dishDataset,
        dishFrom: ranges.dishFrom,
        dishTo: ranges.dishTo,
        wifiFrom: ranges.wifiFrom,
        wifiTo: ranges.wifiTo,
      }),
    [wifiDataset, dishDataset, ranges]
  );

  const calendarCurrentMonth = getCalendarCurrentMonthBn();
  const janCurrentYear = getJanuaryOfMonthYear(calendarCurrentMonth);
  const decCurrentYear = getDecemberOfMonthYear(calendarCurrentMonth);
  const printDate = new Date().toLocaleDateString('en-GB');

  const applyPresetAllSame = (from: string, to: string) => {
    onChangeRanges({
      dishFrom: from,
      dishTo: to,
      wifiFrom: from,
      wifiTo: to,
    });
  };

  const syncWifiFromDish = () => {
    onChangeRanges({
      ...ranges,
      wifiFrom: ranges.dishFrom,
      wifiTo: ranges.dishTo,
    });
  };

  const syncDishFromWifi = () => {
    onChangeRanges({
      ...ranges,
      dishFrom: ranges.wifiFrom,
      dishTo: ranges.wifiTo,
    });
  };

  const controlsSection = (
    <div className="space-y-3">
      {/* Quick Presets */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-extrabold text-slate-600 mr-1">দ্রুত রেঞ্জ:</span>
          <button
            type="button"
            onClick={() => applyPresetAllSame(calendarCurrentMonth, calendarCurrentMonth)}
            className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-blue-100 text-[#092b6b] font-bold text-[11px] transition cursor-pointer"
          >
            চলতি মাস ({calendarCurrentMonth})
          </button>
          <button
            type="button"
            onClick={() => applyPresetAllSame(janCurrentYear, calendarCurrentMonth)}
            className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-blue-100 text-[#092b6b] font-bold text-[11px] transition cursor-pointer"
          >
            জানু – চলতি মাস
          </button>
          <button
            type="button"
            onClick={() => applyPresetAllSame(janCurrentYear, decCurrentYear)}
            className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-blue-100 text-[#092b6b] font-bold text-[11px] transition cursor-pointer"
          >
            পুরো বছর (জানু–ডিসে)
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={syncWifiFromDish}
            className="px-2.5 py-1 rounded-lg bg-purple-50 hover:bg-purple-100 text-purple-900 border border-purple-200 font-bold text-[11px] inline-flex items-center gap-1 transition cursor-pointer"
            title="Dish-এর রেঞ্জটি WiFi-তে বসাতে ক্লিক করুন"
          >
            <CopyCheck className="w-3 h-3" />
            <span>Dish রেঞ্জ &rarr; WiFi</span>
          </button>
          <button
            type="button"
            onClick={syncDishFromWifi}
            className="px-2.5 py-1 rounded-lg bg-sky-50 hover:bg-sky-100 text-[#0b3b8c] border border-sky-200 font-bold text-[11px] inline-flex items-center gap-1 transition cursor-pointer"
            title="WiFi-এর রেঞ্জটি Dish-এ বসাতে ক্লিক করুন"
          >
            <CopyCheck className="w-3 h-3" />
            <span>WiFi রেঞ্জ &rarr; Dish</span>
          </button>
          <button
            type="button"
            onClick={() => applyPresetAllSame(janCurrentYear, calendarCurrentMonth)}
            className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-[11px] inline-flex items-center gap-1 transition cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            <span>রিসেট</span>
          </button>
        </div>
      </div>

      {/* Independent Month Range Pickers */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        {/* Dish Range Selector */}
        <div className="rounded-xl border border-purple-200 bg-purple-50/50 p-3">
          <div className="flex items-center justify-between gap-2 mb-2">
            <div className="flex items-center gap-1.5 text-xs font-black text-purple-900">
              <Tv className="w-4 h-4 text-purple-600" />
              <span>Dish (কেবল টিভি) মাস নির্বাচন</span>
            </div>
            <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-purple-100 text-purple-900">
              {toBanglaDigits(report.dishRange.monthsCount)} মাস
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[10px] font-bold text-purple-900 mb-1">
                শুরু মাস (From)
              </label>
              <select
                value={ranges.dishFrom}
                onChange={(e) => onChangeRanges({ ...ranges, dishFrom: e.target.value })}
                className="w-full bg-white border border-purple-200 rounded-lg px-2.5 py-1.5 text-xs font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-purple-400"
              >
                {selectableMonths.map((m) => (
                  <option key={`df-${m}`} value={m}>
                    {formatMonthOptionLabel(m)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[10px] font-bold text-purple-900 mb-1">
                শেষ মাস (To)
              </label>
              <select
                value={ranges.dishTo}
                onChange={(e) => onChangeRanges({ ...ranges, dishTo: e.target.value })}
                className="w-full bg-white border border-purple-200 rounded-lg px-2.5 py-1.5 text-xs font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-purple-400"
              >
                {selectableMonths.map((m) => (
                  <option key={`dt-${m}`} value={m}>
                    {formatMonthOptionLabel(m)}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* WiFi Range Selector */}
        <div className="rounded-xl border border-sky-200 bg-sky-50/50 p-3">
          <div className="flex items-center justify-between gap-2 mb-2">
            <div className="flex items-center gap-1.5 text-xs font-black text-[#092b6b]">
              <Wifi className="w-4 h-4 text-sky-600" />
              <span>WiFi (ইন্টারনেট) মাস নির্বাচন</span>
            </div>
            <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-sky-100 text-[#092b6b]">
              {toBanglaDigits(report.wifiRange.monthsCount)} মাস
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[10px] font-bold text-[#092b6b] mb-1">
                শুরু মাস (From)
              </label>
              <select
                value={ranges.wifiFrom}
                onChange={(e) => onChangeRanges({ ...ranges, wifiFrom: e.target.value })}
                className="w-full bg-white border border-sky-200 rounded-lg px-2.5 py-1.5 text-xs font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-400"
              >
                {selectableMonths.map((m) => (
                  <option key={`wf-${m}`} value={m}>
                    {formatMonthOptionLabel(m)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[10px] font-bold text-[#092b6b] mb-1">
                শেষ মাস (To)
              </label>
              <select
                value={ranges.wifiTo}
                onChange={(e) => onChangeRanges({ ...ranges, wifiTo: e.target.value })}
                className="w-full bg-white border border-sky-200 rounded-lg px-2.5 py-1.5 text-xs font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-400"
              >
                {selectableMonths.map((m) => (
                  <option key={`wt-${m}`} value={m}>
                    {formatMonthOptionLabel(m)}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>
      </div>
    </div>
  );

  const summaryKpiCards = (isPrintLayout: boolean) => (
    <div className={`grid grid-cols-1 md:grid-cols-3 gap-3 ${isPrintLayout ? 'print:grid-cols-3' : ''}`}>
      {/* Dish Card */}
      <div className="rounded-xl border border-purple-200 bg-gradient-to-br from-purple-50 to-white p-3.5 shadow-xs">
        <div className="flex items-center justify-between gap-2 mb-1.5">
          <div className="flex items-center gap-1.5 text-xs font-black text-purple-900">
            <Tv className="w-4 h-4 text-purple-600 shrink-0" />
            <span>Dish মোট (আয় − ব্যয়)</span>
          </div>
          <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-purple-100 text-purple-900">
            {toBanglaDigits(report.dishRange.monthsCount)} মাস
          </span>
        </div>
        <div className="text-[11px] font-semibold text-purple-800 mb-2">
          {getShortRangeText(report.dishRange.from, report.dishRange.to)}
        </div>
        <div className="grid grid-cols-3 gap-2 pt-2 border-t border-purple-200/80 text-xs tabular-nums">
          <div>
            <div className="text-[10px] text-slate-600 font-semibold">মোট আয়</div>
            <div className="font-extrabold text-emerald-700">
              {formatTk(report.dishRange.collected)}
            </div>
          </div>
          <div>
            <div className="text-[10px] text-slate-600 font-semibold">মোট ব্যয়</div>
            <div className="font-extrabold text-rose-700">
              {formatTk(report.dishRange.expense)}
            </div>
          </div>
          <div className="text-right">
            <div className="text-[10px] text-purple-900 font-bold">নিট থাকে</div>
            <div
              className={`text-sm font-black ${
                report.dishRange.net < 0 ? 'text-rose-700' : 'text-purple-950'
              }`}
            >
              {formatTk(report.dishRange.net)}
            </div>
          </div>
        </div>
      </div>

      {/* WiFi Card */}
      <div className="rounded-xl border border-sky-200 bg-gradient-to-br from-sky-50 to-white p-3.5 shadow-xs">
        <div className="flex items-center justify-between gap-2 mb-1.5">
          <div className="flex items-center gap-1.5 text-xs font-black text-[#092b6b]">
            <Wifi className="w-4 h-4 text-sky-600 shrink-0" />
            <span>WiFi মোট (আয় − ব্যয়)</span>
          </div>
          <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-sky-100 text-[#092b6b]">
            {toBanglaDigits(report.wifiRange.monthsCount)} মাস
          </span>
        </div>
        <div className="text-[11px] font-semibold text-[#0b3b8c] mb-2">
          {getShortRangeText(report.wifiRange.from, report.wifiRange.to)}
        </div>
        <div className="grid grid-cols-3 gap-2 pt-2 border-t border-sky-200/80 text-xs tabular-nums">
          <div>
            <div className="text-[10px] text-slate-600 font-semibold">মোট আয়</div>
            <div className="font-extrabold text-emerald-700">
              {formatTk(report.wifiRange.collected)}
            </div>
          </div>
          <div>
            <div className="text-[10px] text-slate-600 font-semibold">মোট ব্যয়</div>
            <div className="font-extrabold text-rose-700">
              {formatTk(report.wifiRange.expense)}
            </div>
          </div>
          <div className="text-right">
            <div className="text-[10px] text-[#092b6b] font-bold">নিট থাকে</div>
            <div
              className={`text-sm font-black ${
                report.wifiRange.net < 0 ? 'text-rose-700' : 'text-[#092b6b]'
              }`}
            >
              {formatTk(report.wifiRange.net)}
            </div>
          </div>
        </div>
      </div>

      {/* Grand Total Card */}
      <div className="rounded-xl border-2 border-[#092b6b] bg-gradient-to-br from-[#eff6ff] to-white p-3.5 shadow-xs">
        <div className="flex items-center justify-between gap-2 mb-1.5">
          <div className="flex items-center gap-1.5 text-xs font-black text-[#092b6b]">
            <Wallet className="w-4 h-4 text-[#0b3b8c] shrink-0" />
            <span>২টা মিলে সর্বমোট (WiFi + Dish)</span>
          </div>
          <span className="text-[10px] font-black px-2 py-0.5 rounded bg-[#092b6b] text-white">
            একত্রে মোট
          </span>
        </div>
        <div className="text-[11px] font-semibold text-slate-600 mb-2">
          নির্বাচিত Dish ও WiFi রেঞ্জের সমন্বিত হিসাব
        </div>
        <div className="grid grid-cols-3 gap-2 pt-2 border-t border-blue-200 text-xs tabular-nums">
          <div>
            <div className="text-[10px] text-slate-600 font-semibold">সর্বমোট আয়</div>
            <div className="font-extrabold text-emerald-700">
              {formatTk(report.combinedTotal.collected)}
            </div>
          </div>
          <div>
            <div className="text-[10px] text-slate-600 font-semibold">সর্বমোট ব্যয়</div>
            <div className="font-extrabold text-rose-700">
              {formatTk(report.combinedTotal.expense)}
            </div>
          </div>
          <div className="text-right">
            <div className="text-[10px] text-[#092b6b] font-black">সর্বমোট থাকে</div>
            <div
              className={`text-base font-black ${
                report.combinedTotal.net < 0 ? 'text-rose-700' : 'text-[#092b6b]'
              }`}
            >
              {formatTk(report.combinedTotal.net)}
            </div>
          </div>
        </div>
      </div>
    </div>
  );

  const summaryTable = (isPrintLayout: boolean) => (
    <div className="overflow-x-auto">
      <table
        className={`w-full text-left border-collapse tabular-nums ${
          isPrintLayout ? 'text-[12px] border border-slate-400' : 'text-xs'
        }`}
      >
        <thead>
          <tr className="bg-[#092b6b] text-white font-extrabold">
            <th
              rowSpan={2}
              className="py-2 px-2.5 border border-blue-800 align-middle min-w-[125px]"
            >
              মাস (Month)
            </th>
            <th
              colSpan={3}
              className="py-1.5 px-2 border border-blue-800 text-center bg-[#5b21b6]"
            >
              Dish (কেবল টিভি)
            </th>
            <th
              colSpan={3}
              className="py-1.5 px-2 border border-blue-800 text-center bg-[#0b3b8c]"
            >
              WiFi (ইন্টারনেট)
            </th>
            <th
              colSpan={3}
              className="py-1.5 px-2 border border-blue-800 text-center bg-[#064e3b]"
            >
              ২টা মিলে মোট (WiFi + Dish)
            </th>
          </tr>
          <tr className="bg-slate-100 text-[#092b6b] font-extrabold text-[11px]">
            <th className="py-1.5 px-2 border border-slate-300 text-right bg-purple-50">আয়</th>
            <th className="py-1.5 px-2 border border-slate-300 text-right bg-purple-50">ব্যয়</th>
            <th className="py-1.5 px-2 border border-slate-300 text-right bg-purple-100/80 text-purple-950">
              থাকে
            </th>
            <th className="py-1.5 px-2 border border-slate-300 text-right bg-sky-50">আয়</th>
            <th className="py-1.5 px-2 border border-slate-300 text-right bg-sky-50">ব্যয়</th>
            <th className="py-1.5 px-2 border border-slate-300 text-right bg-sky-100/80 text-[#092b6b]">
              থাকে
            </th>
            <th className="py-1.5 px-2 border border-slate-300 text-right bg-emerald-50">মোট আয়</th>
            <th className="py-1.5 px-2 border border-slate-300 text-right bg-emerald-50">মোট ব্যয়</th>
            <th className="py-1.5 px-2 border border-slate-300 text-right bg-emerald-100/80 text-emerald-950">
              মোট থাকে
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-200">
          {report.rows.length > 0 ? (
            report.rows.map((row, idx) => (
              <tr
                key={row.month}
                className={idx % 2 === 0 ? 'bg-white hover:bg-slate-50' : 'bg-slate-50/70 hover:bg-slate-100/60'}
              >
                <td className="py-2 px-2.5 border border-slate-300 font-bold text-slate-900">
                  <div>{row.month}</div>
                  <div className="text-[10px] text-slate-500 font-semibold">{row.shortLabel}</div>
                </td>

                {/* Dish Columns */}
                {row.inDishRange ? (
                  <>
                    <td className="py-2 px-2 border border-slate-300 text-right font-semibold text-emerald-700">
                      {formatTk(row.dish.collected)}
                    </td>
                    <td className="py-2 px-2 border border-slate-300 text-right font-semibold text-rose-700">
                      {formatTk(row.dish.expense)}
                    </td>
                    <td
                      className={`py-2 px-2 border border-slate-300 text-right font-black bg-purple-50/50 ${
                        row.dish.net < 0 ? 'text-rose-700' : 'text-purple-950'
                      }`}
                    >
                      {formatTk(row.dish.net)}
                    </td>
                  </>
                ) : (
                  <td
                    colSpan={3}
                    className="py-2 px-2 border border-slate-300 text-center text-[10px] text-slate-400 bg-slate-50/60"
                  >
                    রেঞ্জের বাইরে
                  </td>
                )}

                {/* WiFi Columns */}
                {row.inWifiRange ? (
                  <>
                    <td className="py-2 px-2 border border-slate-300 text-right font-semibold text-emerald-700">
                      {formatTk(row.wifi.collected)}
                    </td>
                    <td className="py-2 px-2 border border-slate-300 text-right font-semibold text-rose-700">
                      {formatTk(row.wifi.expense)}
                    </td>
                    <td
                      className={`py-2 px-2 border border-slate-300 text-right font-black bg-sky-50/50 ${
                        row.wifi.net < 0 ? 'text-rose-700' : 'text-[#092b6b]'
                      }`}
                    >
                      {formatTk(row.wifi.net)}
                    </td>
                  </>
                ) : (
                  <td
                    colSpan={3}
                    className="py-2 px-2 border border-slate-300 text-center text-[10px] text-slate-400 bg-slate-50/60"
                  >
                    রেঞ্জের বাইরে
                  </td>
                )}

                {/* Combined Columns */}
                <td className="py-2 px-2 border border-slate-300 text-right font-bold text-emerald-700 bg-emerald-50/30">
                  {formatTk(row.combined.collected)}
                </td>
                <td className="py-2 px-2 border border-slate-300 text-right font-bold text-rose-700 bg-emerald-50/30">
                  {formatTk(row.combined.expense)}
                </td>
                <td
                  className={`py-2 px-2 border border-slate-300 text-right font-black bg-emerald-50/70 ${
                    row.combined.net < 0 ? 'text-rose-700' : 'text-emerald-950'
                  }`}
                >
                  {formatTk(row.combined.net)}
                </td>
              </tr>
            ))
          ) : (
            <tr>
              <td colSpan={10} className="py-8 text-center text-slate-500 font-semibold">
                নির্বাচিত রেঞ্জে কোনো মাসের হিসাব পাওয়া যায়নি।
              </td>
            </tr>
          )}
        </tbody>
        <tfoot>
          <tr className="bg-[#eff6ff] border-t-2 border-[#092b6b] font-black text-slate-900">
            <td className="py-2.5 px-2.5 border border-slate-300 text-[#092b6b]">
              সর্বমোট (নির্বাচিত রেঞ্জ)
            </td>
            <td className="py-2.5 px-2 border border-slate-300 text-right text-emerald-700 bg-purple-50/60">
              {formatTk(report.dishRange.collected)}
            </td>
            <td className="py-2.5 px-2 border border-slate-300 text-right text-rose-700 bg-purple-50/60">
              {formatTk(report.dishRange.expense)}
            </td>
            <td className="py-2.5 px-2 border border-slate-300 text-right text-purple-950 bg-purple-100/80">
              {formatTk(report.dishRange.net)}
            </td>

            <td className="py-2.5 px-2 border border-slate-300 text-right text-emerald-700 bg-sky-50/60">
              {formatTk(report.wifiRange.collected)}
            </td>
            <td className="py-2.5 px-2 border border-slate-300 text-right text-rose-700 bg-sky-50/60">
              {formatTk(report.wifiRange.expense)}
            </td>
            <td className="py-2.5 px-2 border border-slate-300 text-right text-[#092b6b] bg-sky-100/80">
              {formatTk(report.wifiRange.net)}
            </td>

            <td className="py-2.5 px-2 border border-slate-300 text-right text-emerald-700 bg-emerald-50/70">
              {formatTk(report.combinedTotal.collected)}
            </td>
            <td className="py-2.5 px-2 border border-slate-300 text-right text-rose-700 bg-emerald-50/70">
              {formatTk(report.combinedTotal.expense)}
            </td>
            <td className="py-2.5 px-2 border border-slate-300 text-right text-sm text-[#092b6b] bg-emerald-100">
              {formatTk(report.combinedTotal.net)}
            </td>
          </tr>
        </tfoot>
      </table>
    </div>
  );

  if (mode === 'dashboard') {
    return (
      <div className="bg-white rounded-2xl border border-blue-200 shadow-xs overflow-hidden">
        <div className="bg-gradient-to-r from-[#092b6b] via-[#1354b8] to-[#5b21b6] text-white px-4 py-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-black text-xs sm:text-sm">
            <CalendarRange className="w-4 h-4 text-amber-300 shrink-0" />
            <span>মাসভিত্তিক ও কাস্টম রেঞ্জ আয়-ব্যয় সামারি (Dish + WiFi নিট লাভ)</span>
          </div>
          {onOpenPrintView && (
            <button
              type="button"
              onClick={onOpenPrintView}
              className="px-3.5 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-white font-black text-xs inline-flex items-center gap-1.5 shadow-sm transition cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>সামারি প্রিন্ট / PDF</span>
            </button>
          )}
        </div>

        <div className="p-3.5 sm:p-4 space-y-4">
          {controlsSection}
          {summaryKpiCards(false)}
          {summaryTable(false)}
        </div>
      </div>
    );
  }

  // FULL PRINTABLE REPORT MODE
  return (
    <div className="p-3 sm:p-6 pb-20 max-w-[1400px] mx-auto space-y-5">
      <style>{`
        .summary-readable-font {
          font-family: 'Hind Siliguri', 'Plus Jakarta Sans', 'Noto Sans Bengali', system-ui, -apple-system, sans-serif;
        }
        @media print {
          @page {
            size: A4 ${printOrientation};
            margin: 8mm;
          }
          .summary-print-sheet {
            width: 100% !important;
            max-width: none !important;
            margin: 0 !important;
            padding: 0 !important;
            border: none !important;
            box-shadow: none !important;
            border-radius: 0 !important;
          }
        }
      `}</style>

      {/* Toolbar (Hidden when printing) */}
      <div className="no-print bg-white border border-blue-200 rounded-2xl overflow-hidden shadow-lg">
        <div className="bg-gradient-to-r from-[#092b6b] via-[#1354b8] to-[#5b21b6] text-white px-5 py-3.5 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            {onBack && (
              <button
                type="button"
                onClick={onBack}
                className="p-2 rounded-xl bg-white/15 hover:bg-white/25 text-white transition cursor-pointer"
                title="ড্যাশবোর্ডে ফিরে যান"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
            )}
            <div>
              <h2 className="text-base sm:text-lg font-extrabold flex flex-wrap items-center gap-2">
                <span>Dish + WiFi আয়-ব্যয় ও নিট লাভ সামারি রিপোর্ট</span>
              </h2>
              <p className="text-xs text-sky-100">
                Dish ও WiFi-এর জন্য আলাদা আলাদা মাস বা নির্দিষ্ট রেঞ্জ সিলেক্ট করে একসাথে প্রিন্ট / PDF করুন।
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={printOrientation}
              onChange={(e) => setPrintOrientation(e.target.value as 'landscape' | 'portrait')}
              className="bg-white/15 border border-white/25 text-white text-xs font-extrabold rounded-xl px-3 py-2 focus:outline-none cursor-pointer"
            >
              <option value="landscape" className="text-slate-900">
                A4 Landscape (প্রস্থ)
              </option>
              <option value="portrait" className="text-slate-900">
                A4 Portrait (লম্বা)
              </option>
            </select>

            <button
              type="button"
              onClick={() => window.print()}
              className="min-h-[42px] flex items-center gap-2 px-5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-white font-extrabold text-xs shadow transition cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>প্রিন্ট / Save as PDF</span>
            </button>
          </div>
        </div>

        <div className="p-4 bg-[#f8fbff]">{controlsSection}</div>
      </div>

      {/* A4 Printable Sheet */}
      <div className="summary-print-sheet summary-readable-font bg-white text-slate-900 rounded-2xl shadow-lg p-5 sm:p-6 border border-blue-200 space-y-4">
        {/* Sheet Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b-2 border-[#092b6b]">
          <div className="flex items-center gap-3">
            <SCNLogo variant="receipt" size="sm" showTagline={false} />
            <div>
              <div className="font-black text-[#092b6b] text-base">
                SCN – Shilok Cable Network • মাসিক আয়-ব্যয় ও নিট লাভ সারসংক্ষেপ
              </div>
              <div className="text-xs text-slate-600">
                Jabed Telecom, Shilok Bazer, Ranguniya, Chattagram • Hotline: 01815528967
              </div>
            </div>
          </div>

          <div className="text-left sm:text-right text-xs leading-snug shrink-0">
            <div className="font-black text-purple-900">
              Dish রেঞ্জ: {getShortRangeText(report.dishRange.from, report.dishRange.to)}
            </div>
            <div className="font-black text-[#092b6b]">
              WiFi রেঞ্জ: {getShortRangeText(report.wifiRange.from, report.wifiRange.to)}
            </div>
            <div className="text-slate-600 font-semibold mt-0.5">প্রিন্ট তারিখ: {printDate}</div>
          </div>
        </div>

        {/* Summary KPI Strip */}
        {summaryKpiCards(true)}

        {/* Month-by-Month Detailed Table */}
        <div>
          <div className="text-xs font-black text-[#092b6b] mb-2">
            মাসভিত্তিক আয়, ব্যয় এবং নিট জমা (থাকে) বিবরণী:
          </div>
          {summaryTable(true)}
        </div>

        {/* Footer Signatures */}
        <div className="mt-6 pt-4 border-t border-slate-300 grid grid-cols-3 gap-6 text-xs text-center">
          <div>
            <div className="h-6" />
            <div className="border-t border-slate-400 pt-1 w-3/4 mx-auto font-bold text-slate-800">
              {collectors[0]?.name || 'Sidul Barua'} ({collectors[0]?.id || 'C1'})
            </div>
          </div>
          <div>
            <div className="h-6" />
            <div className="border-t border-slate-400 pt-1 w-3/4 mx-auto font-bold text-slate-800">
              {collectors[1]?.name || 'Jabed Hossain'} ({collectors[1]?.id || 'C2'})
            </div>
          </div>
          <div>
            <div className="h-6" />
            <div className="border-t border-slate-400 pt-1 w-3/4 mx-auto font-bold text-[#092b6b]">
              Proprietor • MD. JABED Hossain (SCN)
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
