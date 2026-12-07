import React, { useMemo, useState } from 'react';
import {
  BusinessLine,
  Client,
  Collector,
  CollectionRecord,
  ExpenseRecord,
  MonthlySnapshot,
} from '../types/isp';
import {
  getClients,
  getCollections,
  getCurrentMonth,
  getExpenses,
  getMonthlySnapshots,
  getEffectiveMonthlyBillForMonth,
  getClientTotalDue,
} from '../utils/storage';
import { compareMonths, getCalendarCurrentMonthBn, parseMonthToSerial } from '../utils/months';
import { SCNLogo } from './SCNLogo';
import {
  ArrowLeft,
  BarChart3,
  Calendar,
  CalendarRange,
  Printer,
  Tv,
  Wifi,
} from 'lucide-react';

interface CombinedSummaryViewProps {
  businessLine: BusinessLine;
  clients: Client[];
  collections: CollectionRecord[];
  expenses: ExpenseRecord[];
  monthlySnapshots: MonthlySnapshot[];
  collectors?: Collector[];
  currentMonth: string;
  onSwitchBusinessLine?: (line: BusinessLine) => void;
  onNavigateToProfitSummary?: () => void;
  onBack: () => void;
}

export const CombinedSummaryView: React.FC<CombinedSummaryViewProps> = ({
  businessLine,
  clients,
  collections,
  expenses,
  monthlySnapshots,
  collectors = [],
  currentMonth,
  onSwitchBusinessLine,
  onNavigateToProfitSummary,
  onBack,
}) => {
  const [selectedMonth, setSelectedMonth] = useState<string>(currentMonth);

  const availableMonths = useMemo(() => {
    const calendarMonth = getCalendarCurrentMonthBn();
    const set = new Set<string>([currentMonth, getCurrentMonth('wifi'), getCurrentMonth('dish')]);
    const collectMonths = (snaps: MonthlySnapshot[], cols: CollectionRecord[], exps: ExpenseRecord[]) => {
      snaps.forEach((s) => s.month && set.add(s.month));
      cols.forEach((c) => c.month && set.add(c.month));
      exps.forEach((e) => e.month && set.add(e.month));
    };

    collectMonths(monthlySnapshots, collections, expenses);
    const otherLine: BusinessLine = businessLine === 'wifi' ? 'dish' : 'wifi';
    collectMonths(
      getMonthlySnapshots(otherLine),
      getCollections(otherLine),
      getExpenses(otherLine)
    );

    return Array.from(set)
      .filter((m) => {
        const cmp = compareMonths(m, calendarMonth);
        return cmp === null || cmp <= 0;
      })
      .sort((a, b) => (parseMonthToSerial(b) ?? 0) - (parseMonthToSerial(a) ?? 0));
  }, [businessLine, currentMonth, monthlySnapshots, collections, expenses]);

  const combinedSummary = useMemo(() => {
    const computeLineSummary = (line: BusinessLine) => {
      const lineActiveMonth = line === businessLine ? currentMonth : getCurrentMonth(line);
      const lineClientsAll = line === businessLine ? clients : getClients(line);
      const lineCollectionsAll = line === businessLine ? collections : getCollections(line);
      const lineExpensesAll = line === businessLine ? expenses : getExpenses(line);
      const lineSnaps = line === businessLine ? monthlySnapshots : getMonthlySnapshots(line);

      const isCur = selectedMonth === lineActiveMonth;
      const snap = !isCur ? lineSnaps.find((s) => s.month === selectedMonth) || null : null;

      const resolvedClients = isCur
        ? lineClientsAll
        : snap
        ? snap.clients
        : lineClientsAll.map((c) => ({
            ...c,
            paidThisMonth: lineCollectionsAll
              .filter((r) => r.month === selectedMonth && r.clientId === c.id)
              .reduce((sum, r) => sum + r.amount, 0),
          }));

      const colFromAll = lineCollectionsAll.filter((c) => c.month === selectedMonth);
      const resolvedCollections = isCur
        ? colFromAll
        : snap && snap.collections.length >= colFromAll.length
        ? snap.collections
        : colFromAll;

      const expFromAll = lineExpensesAll.filter((e) => e.month === selectedMonth);
      const resolvedExpenses = isCur
        ? expFromAll
        : snap && expFromAll.length === 0
        ? snap.expenses
        : expFromAll;

      const active = resolvedClients.filter((c) => c.status === 'active');
      const inactive = resolvedClients.filter((c) => c.status === 'inactive');
      const expected =
        active.reduce((s, c) => s + getEffectiveMonthlyBillForMonth(c, selectedMonth), 0) +
        resolvedClients.reduce((s, c) => s + (c.previousDue || 0), 0);
      const collected = resolvedCollections.reduce((s, c) => s + c.amount, 0);
      const expense = resolvedExpenses.reduce((s, e) => s + e.amount, 0);
      const due = resolvedClients.reduce((s, c) => s + getClientTotalDue(c, selectedMonth), 0);

      return {
        totalClients: resolvedClients.length,
        activeClients: active.length,
        inactiveClients: inactive.length,
        expected,
        collected,
        expense,
        net: collected - expense,
        due,
      };
    };

    const wifi = computeLineSummary('wifi');
    const dish = computeLineSummary('dish');
    return {
      wifi,
      dish,
      total: {
        totalClients: wifi.totalClients + dish.totalClients,
        activeClients: wifi.activeClients + dish.activeClients,
        inactiveClients: wifi.inactiveClients + dish.inactiveClients,
        expected: wifi.expected + dish.expected,
        collected: wifi.collected + dish.collected,
        expense: wifi.expense + dish.expense,
        net: wifi.net + dish.net,
        due: wifi.due + dish.due,
      },
    };
  }, [businessLine, currentMonth, selectedMonth, clients, collections, expenses, monthlySnapshots]);

  const printDate = new Date().toLocaleDateString('en-GB');

  return (
    <div className="p-3 sm:p-6 pb-20 max-w-6xl mx-auto space-y-5">
      <style>{`
        @media print {
          @page {
            size: A4 landscape;
            margin: 10mm;
          }
          .combined-print-card {
            border: none !important;
            box-shadow: none !important;
            padding: 0 !important;
          }
        }
      `}</style>

      {/* Top Toolbar */}
      <div className="no-print bg-white border border-blue-200 rounded-2xl overflow-hidden shadow-md">
        <div className="bg-gradient-to-r from-[#092b6b] via-[#0b3b8c] to-[#4c1d95] text-white px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onBack}
              className="p-2 rounded-xl bg-white/15 hover:bg-white/25 text-white transition cursor-pointer"
              title="ড্যাশবোর্ডে ফিরে যান"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div>
              <h2 className="text-base sm:text-lg font-extrabold flex items-center gap-2">
                <BarChart3 className="w-5 h-5 text-amber-300" />
                <span>WiFi + Dish সম্মিলিত হিসাব সারসংক্ষেপ</span>
              </h2>
              <p className="text-xs text-sky-100">
                নির্বাচিত মাসের WiFi ও Dish-এর মোট গ্রাহক, দাবি, আয়, খরচ, নিট জমা ও বকেয়ার সমন্বিত হিসাব।
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1.5 bg-white/15 border border-white/25 rounded-xl px-3 py-2">
              <Calendar className="w-4 h-4 text-amber-300" />
              <select
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                className="bg-transparent text-white text-xs font-extrabold focus:outline-none cursor-pointer"
              >
                {availableMonths.map((m) => (
                  <option key={m} value={m} className="text-slate-900">
                    {m}
                  </option>
                ))}
              </select>
            </div>

            {onNavigateToProfitSummary && (
              <button
                type="button"
                onClick={onNavigateToProfitSummary}
                className="px-3.5 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#092b6b] font-black text-xs inline-flex items-center gap-1.5 transition cursor-pointer"
              >
                <CalendarRange className="w-4 h-4" />
                <span>কাস্টম রেঞ্জ লাভ সামারি</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => window.print()}
              className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-white font-black text-xs inline-flex items-center gap-1.5 transition cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>প্রিন্ট / PDF</span>
            </button>
          </div>
        </div>
      </div>

      {/* Main Combined Summary Card */}
      <div className="combined-print-card bg-white rounded-2xl border border-blue-200 shadow-xs overflow-hidden p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b-2 border-[#092b6b]">
          <div className="flex items-center gap-3">
            <SCNLogo variant="receipt" size="sm" showTagline={false} />
            <div>
              <div className="font-black text-[#092b6b] text-sm sm:text-base">
                WiFi + Dish সম্মিলিত হিসাব সারসংক্ষেপ ({selectedMonth})
              </div>
              <div className="text-xs text-slate-600">
                SCN – Shilok Cable Network • প্রিন্ট তারিখ: {printDate}
              </div>
            </div>
          </div>

          <div className="text-xs font-black tabular-nums bg-[#eff6ff] border border-blue-200 text-[#092b6b] px-3.5 py-2 rounded-xl self-start sm:self-auto">
            সর্বমোট নিট জমা: ৳{combinedSummary.total.net.toLocaleString('en-IN')}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs sm:text-sm border-collapse tabular-nums">
            <thead>
              <tr className="bg-slate-100 text-[#092b6b] font-extrabold border-b border-slate-300">
                <th className="py-2.5 px-3">হিসাবের খাত</th>
                <th className="py-2.5 px-3 text-center">মোট গ্রাহক (ON/OFF)</th>
                <th className="py-2.5 px-3 text-right">মোট দাবি</th>
                <th className="py-2.5 px-3 text-right">মোট আয়</th>
                <th className="py-2.5 px-3 text-right">মোট খরচ</th>
                <th className="py-2.5 px-3 text-right">নিট জমা</th>
                <th className="py-2.5 px-3 text-right">বকেয়া</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              <tr
                onClick={() => {
                  onSwitchBusinessLine?.('wifi');
                  onBack();
                }}
                className={`transition ${
                  businessLine === 'wifi' ? 'bg-sky-50/70' : 'hover:bg-slate-50'
                } ${onSwitchBusinessLine ? 'cursor-pointer' : ''}`}
                title="ক্লিক করলে WiFi ড্যাশবোর্ড খুলবে"
              >
                <td className="py-3 px-3 font-extrabold text-[#0b3b8c] flex items-center gap-1.5">
                  <Wifi className="w-4 h-4 text-sky-600 shrink-0" />
                  <span>WiFi (ইন্টারনেট)</span>
                  {businessLine === 'wifi' && (
                    <span className="no-print text-[10px] px-1.5 py-0.5 rounded bg-sky-200 text-[#062052] font-black">
                      সক্রিয়
                    </span>
                  )}
                </td>
                <td className="py-3 px-3 text-center font-bold">
                  {combinedSummary.wifi.totalClients}{' '}
                  <span className="text-xs text-slate-500 font-semibold">
                    ({combinedSummary.wifi.activeClients} ON / {combinedSummary.wifi.inactiveClients} OFF)
                  </span>
                </td>
                <td className="py-3 px-3 text-right font-bold">
                  ৳{combinedSummary.wifi.expected.toLocaleString('en-IN')}
                </td>
                <td className="py-3 px-3 text-right font-extrabold text-emerald-700">
                  ৳{combinedSummary.wifi.collected.toLocaleString('en-IN')}
                </td>
                <td className="py-3 px-3 text-right font-bold text-rose-700">
                  ৳{combinedSummary.wifi.expense.toLocaleString('en-IN')}
                </td>
                <td className="py-3 px-3 text-right font-black text-[#092b6b]">
                  ৳{combinedSummary.wifi.net.toLocaleString('en-IN')}
                </td>
                <td className="py-3 px-3 text-right font-bold text-amber-700">
                  ৳{combinedSummary.wifi.due.toLocaleString('en-IN')}
                </td>
              </tr>

              <tr
                onClick={() => {
                  onSwitchBusinessLine?.('dish');
                  onBack();
                }}
                className={`transition ${
                  businessLine === 'dish' ? 'bg-purple-50/70' : 'hover:bg-slate-50'
                } ${onSwitchBusinessLine ? 'cursor-pointer' : ''}`}
                title="ক্লিক করলে Dish ড্যাশবোর্ড খুলবে"
              >
                <td className="py-3 px-3 font-extrabold text-purple-900 flex items-center gap-1.5">
                  <Tv className="w-4 h-4 text-purple-600 shrink-0" />
                  <span>Dish (কেবল টিভি)</span>
                  {businessLine === 'dish' && (
                    <span className="no-print text-[10px] px-1.5 py-0.5 rounded bg-purple-200 text-purple-950 font-black">
                      সক্রিয়
                    </span>
                  )}
                </td>
                <td className="py-3 px-3 text-center font-bold">
                  {combinedSummary.dish.totalClients}{' '}
                  <span className="text-xs text-slate-500 font-semibold">
                    ({combinedSummary.dish.activeClients} ON / {combinedSummary.dish.inactiveClients} OFF)
                  </span>
                </td>
                <td className="py-3 px-3 text-right font-bold">
                  ৳{combinedSummary.dish.expected.toLocaleString('en-IN')}
                </td>
                <td className="py-3 px-3 text-right font-extrabold text-emerald-700">
                  ৳{combinedSummary.dish.collected.toLocaleString('en-IN')}
                </td>
                <td className="py-3 px-3 text-right font-bold text-rose-700">
                  ৳{combinedSummary.dish.expense.toLocaleString('en-IN')}
                </td>
                <td className="py-3 px-3 text-right font-black text-[#092b6b]">
                  ৳{combinedSummary.dish.net.toLocaleString('en-IN')}
                </td>
                <td className="py-3 px-3 text-right font-bold text-amber-700">
                  ৳{combinedSummary.dish.due.toLocaleString('en-IN')}
                </td>
              </tr>

              <tr className="bg-[#eff6ff] font-black text-slate-900 border-t-2 border-blue-300">
                <td className="py-3 px-3 text-[#092b6b]">মোট (WiFi + Dish একত্রে)</td>
                <td className="py-3 px-3 text-center">
                  {combinedSummary.total.totalClients}{' '}
                  <span className="text-xs font-bold text-slate-600">
                    ({combinedSummary.total.activeClients} ON / {combinedSummary.total.inactiveClients} OFF)
                  </span>
                </td>
                <td className="py-3 px-3 text-right">
                  ৳{combinedSummary.total.expected.toLocaleString('en-IN')}
                </td>
                <td className="py-3 px-3 text-right text-emerald-700">
                  ৳{combinedSummary.total.collected.toLocaleString('en-IN')}
                </td>
                <td className="py-3 px-3 text-right text-rose-700">
                  ৳{combinedSummary.total.expense.toLocaleString('en-IN')}
                </td>
                <td className="py-3 px-3 text-right text-[#092b6b] text-base">
                  ৳{combinedSummary.total.net.toLocaleString('en-IN')}
                </td>
                <td className="py-3 px-3 text-right text-amber-700">
                  ৳{combinedSummary.total.due.toLocaleString('en-IN')}
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        {onSwitchBusinessLine && (
          <div className="no-print text-[11px] text-slate-500 font-medium">
            * টিপস: উপরের WiFi বা Dish সারিতে ক্লিক করলে সরাসরি সেই লাইনের ড্যাশবোর্ডে যাওয়া যাবে।
          </div>
        )}

        {/* Print Footer Signatures */}
        <div className="hidden print:grid pt-6 mt-4 border-t border-slate-300 grid-cols-3 gap-6 text-xs text-center">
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
