import React, { useState, useMemo } from 'react';
import { BusinessLine, Client, Collector, ExpenseRecord } from '../types/isp';
import {
  getClientDiscountAmount,
  getEffectiveMonthlyBillForMonth,
  getClientTotalDue,
  isClientTwoOrMoreMonthsDue,
  isClientCoveredByPaidUntil,
  isClientCoveredByAdvance,
  getAreas,
  saveAreas,
  getSubAreasMap,
  saveSubAreasForArea,
} from '../utils/storage';
import {
  BENGALI_MONTHS,
  formatSerialToMonth,
  getDishCollectionMonthBn,
  parseMonthToSerial,
  toBanglaDigits,
} from '../utils/months';
import { SCNLogo } from './SCNLogo';
import {
  Printer,
  ArrowLeft,
  FileText,
  Calendar,
  ArrowUpDown,
  MapPin,
  ArrowUp,
  ArrowDown,
  ListOrdered,
  CheckCircle2,
} from 'lucide-react';

interface MonthlyCollectionPrintProps {
  businessLine?: BusinessLine;
  clients: Client[];
  areas?: string[];
  collectors: Collector[];
  expenses?: ExpenseRecord[];
  currentMonth: string;
  isAdmin?: boolean;
  availableMonths?: string[];
  onSelectMonth?: (month: string) => void;
  onResequenceByArea?: () => void;
  onAreasOrderChange?: (orderedAreas: string[]) => void;
  onSubAreasOrderChange?: () => void;
  onBack: () => void;
}

const PORTRAIT_UNITS_PER_PAGE = 43;
const AREA_HEADER_UNITS = 1.25;

type OfflineReasonCategory =
  | 'tv_broken'
  | 'permanent_close'
  | 'due_disconnect'
  | 'other_offline';

const OFFLINE_REASON_OPTIONS: { key: OfflineReasonCategory; label: string }[] = [
  { key: 'tv_broken', label: 'টিভি নষ্ট' },
  { key: 'permanent_close', label: 'স্থায়ীভাবে বন্ধ' },
  { key: 'due_disconnect', label: 'বকেয়া টাকার জন্য বিচ্ছিন্ন' },
  { key: 'other_offline', label: 'অন্যান্য / সাময়িক বন্ধ' },
];

const classifyOfflineReason = (reason?: string): OfflineReasonCategory => {
  const r = (reason || '').trim().toLowerCase();
  if (/টিভি\s*নষ্ট|tv\s*(nosto|broken|damage|off)/i.test(r)) return 'tv_broken';
  if (/স্থায়|স্থায়|sthai|permanent|ক্লোজ|close/i.test(r)) return 'permanent_close';
  if (/বকেয়া|বকেয়া|bokeya|due|কাটা|বিচ্ছিন্ন|biccinno|disconnect/i.test(r)) return 'due_disconnect';
  return 'other_offline';
};

type AreaPortraitItem =
  | {
      type: 'area_header';
      headingText: string;
      areaName: string;
      subAreaName: string;
      isContinuation: boolean;
      sectionTotalClients: number;
      sectionActiveCount: number;
      sectionTotalExpected: number;
      sectionTotalCollected: number;
      sectionRemainingBalance: number;
    }
  | {
      type: 'client_row';
      client: Client;
      areaName: string;
      subAreaName: string;
      sectionSerial: number;
    };

interface AreaPortraitPage {
  items: AreaPortraitItem[];
  pageNumber: number;
}

export const MonthlyCollectionPrint: React.FC<MonthlyCollectionPrintProps> = ({
  businessLine = 'wifi',
  clients,
  areas: savedAreasOrder = [],
  collectors,
  expenses = [],
  currentMonth,
  isAdmin = false,
  availableMonths = [],
  onSelectMonth,
  onResequenceByArea,
  onAreasOrderChange,
  onSubAreasOrderChange,
  onBack,
}) => {
  const [selectedArea, setSelectedArea] = useState<string>('all');
  const [selectedSubArea, setSelectedSubArea] = useState<string>('all');
  const [selectedCollector, setSelectedCollector] = useState<string>('all');
  const [selectedStatus, setSelectedStatus] = useState<string>('all');
  const [selectedOfflineReasons, setSelectedOfflineReasons] = useState<OfflineReasonCategory[]>([]);
  const [areaOrderVersion, setAreaOrderVersion] = useState<number>(0);
  const [subOrderVersion, setSubOrderVersion] = useState<number>(0);
  const [showSubAreaOrderPanel, setShowSubAreaOrderPanel] = useState<boolean>(false);

  const isWifi = businessLine === 'wifi';

  const effectiveSavedAreas = useMemo(() => {
    const fromStorage = getAreas(businessLine);
    const primary = areaOrderVersion > 0 ? fromStorage : savedAreasOrder;
    const secondary = areaOrderVersion > 0 ? savedAreasOrder : fromStorage;
    const seen = new Set<string>();
    const combined: string[] = [];
    [...primary, ...secondary].forEach((raw) => {
      const trimmed = (raw || '').trim();
      const key = trimmed.toLowerCase();
      if (trimmed && !seen.has(key)) {
        seen.add(key);
        combined.push(trimmed);
      }
    });
    return combined;
  }, [businessLine, savedAreasOrder, areaOrderVersion]);

  const areas = useMemo(() => {
    const discovered = Array.from(new Set(clients.map((c) => (c.area || '').trim()).filter(Boolean)));
    const seen = new Set<string>();
    const ordered: string[] = [];
    [...effectiveSavedAreas, ...discovered].forEach((raw) => {
      const trimmed = (raw || '').trim();
      if (!trimmed) return;
      const key = trimmed.toLowerCase();
      if (!seen.has(key) && discovered.some((d) => d.toLowerCase() === key)) {
        seen.add(key);
        ordered.push(trimmed);
      }
    });
    return ordered;
  }, [clients, effectiveSavedAreas]);

  const subAreaOptions = useMemo(() => {
    const map = getSubAreasMap(businessLine);
    const set = new Set<string>();
    if (selectedArea !== 'all') {
      const targetKey = selectedArea.trim().toLowerCase();
      Object.entries(map).forEach(([k, vals]) => {
        if (k.trim().toLowerCase() === targetKey) {
          vals.forEach((v) => v.trim() && set.add(v.trim()));
        }
      });
      clients.forEach((c) => {
        if ((c.area || '').trim().toLowerCase() === targetKey && c.subArea?.trim()) {
          set.add(c.subArea.trim());
        }
      });
    } else {
      Object.values(map).forEach((vals) => vals.forEach((v) => v.trim() && set.add(v.trim())));
      clients.forEach((c) => {
        if (c.subArea?.trim()) set.add(c.subArea.trim());
      });
    }
    return Array.from(set);
  }, [businessLine, clients, selectedArea, subOrderVersion]);

  const areaSubOrderLists = useMemo(() => {
    const map = getSubAreasMap(businessLine);
    const targetAreas =
      selectedArea !== 'all'
        ? areas.filter((a) => a.trim().toLowerCase() === selectedArea.trim().toLowerCase())
        : areas;

    return targetAreas
      .map((areaName) => {
        const areaKey = areaName.trim().toLowerCase();
        const orderedSubs: string[] = [];
        const seen = new Set<string>();
        const pushSub = (raw?: string) => {
          const val = (raw || '').trim();
          if (!val || seen.has(val.toLowerCase())) return;
          seen.add(val.toLowerCase());
          orderedSubs.push(val);
        };

        Object.entries(map).forEach(([k, vals]) => {
          if (k.trim().toLowerCase() === areaKey) {
            vals.forEach(pushSub);
          }
        });
        clients.forEach((c) => {
          if ((c.area || '').trim().toLowerCase() === areaKey) {
            pushSub(c.subArea);
          }
        });

        return { areaName, subAreas: orderedSubs };
      })
      .filter((entry) => entry.subAreas.length > 0);
  }, [businessLine, areas, clients, selectedArea, subOrderVersion]);

  const persistMainAreasOrder = (reorderedVisibleAreas: string[]) => {
    const visibleKeys = new Set(reorderedVisibleAreas.map((a) => a.trim().toLowerCase()));
    const trailingSaved = effectiveSavedAreas.filter(
      (a) => !visibleKeys.has(a.trim().toLowerCase())
    );
    const nextOrder = saveAreas([...reorderedVisibleAreas, ...trailingSaved], businessLine);
    setAreaOrderVersion((v) => v + 1);
    onAreasOrderChange?.(nextOrder);
  };

  const moveMainAreaStep = (index: number, direction: -1 | 1) => {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= areas.length) return;
    const nextList = areas.slice();
    const [moved] = nextList.splice(index, 1);
    nextList.splice(targetIdx, 0, moved);
    persistMainAreasOrder(nextList);
  };

  const placeMainAreaAfter = (targetArea: string, afterTarget: string) => {
    const remaining = areas.filter(
      (a) => a.trim().toLowerCase() !== targetArea.trim().toLowerCase()
    );
    let nextList: string[];
    if (afterTarget === '__START__') {
      nextList = [targetArea, ...remaining];
    } else {
      const idx = remaining.findIndex(
        (a) => a.trim().toLowerCase() === afterTarget.trim().toLowerCase()
      );
      if (idx >= 0) {
        remaining.splice(idx + 1, 0, targetArea);
        nextList = remaining;
      } else {
        nextList = [...remaining, targetArea];
      }
    }
    persistMainAreasOrder(nextList);
  };

  const moveSubAreaStep = (
    areaName: string,
    orderedSubs: string[],
    index: number,
    direction: -1 | 1
  ) => {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= orderedSubs.length) return;
    const nextList = orderedSubs.slice();
    const [moved] = nextList.splice(index, 1);
    nextList.splice(targetIdx, 0, moved);
    saveSubAreasForArea(areaName, nextList, businessLine);
    setSubOrderVersion((v) => v + 1);
    onSubAreasOrderChange?.();
  };

  const placeSubAreaAfter = (
    areaName: string,
    orderedSubs: string[],
    targetSub: string,
    afterTarget: string
  ) => {
    const remaining = orderedSubs.filter(
      (s) => s.toLowerCase() !== targetSub.toLowerCase()
    );
    let nextList: string[];
    if (afterTarget === '__START__') {
      nextList = [targetSub, ...remaining];
    } else {
      const idx = remaining.findIndex(
        (s) => s.toLowerCase() === afterTarget.toLowerCase()
      );
      if (idx >= 0) {
        remaining.splice(idx + 1, 0, targetSub);
        nextList = remaining;
      } else {
        nextList = [...remaining, targetSub];
      }
    }
    saveSubAreasForArea(areaName, nextList, businessLine);
    setSubOrderVersion((v) => v + 1);
    onSubAreasOrderChange?.();
  };

  const offlineReasonCounts = useMemo(() => {
    const counts: Record<OfflineReasonCategory, number> = {
      tv_broken: 0,
      permanent_close: 0,
      due_disconnect: 0,
      other_offline: 0,
    };
    if (isWifi) return { ...counts, total: 0 };
    clients.forEach((c) => {
      if (c.status === 'active') return;
      if (
        selectedArea !== 'all' &&
        (c.area || '').trim().toLowerCase() !== selectedArea.trim().toLowerCase()
      ) {
        return;
      }
      if (
        selectedSubArea !== 'all' &&
        (c.subArea || '').trim().toLowerCase() !== selectedSubArea.trim().toLowerCase()
      ) {
        return;
      }
      if (selectedCollector !== 'all' && c.assignedCollectorId !== selectedCollector) return;
      counts[classifyOfflineReason(c.inactiveReason)] += 1;
    });
    const total =
      counts.tv_broken +
      counts.permanent_close +
      counts.due_disconnect +
      counts.other_offline;
    return { ...counts, total };
  }, [clients, isWifi, selectedArea, selectedSubArea, selectedCollector]);

  const toggleOfflineReason = (cat: OfflineReasonCategory) => {
    setSelectedOfflineReasons((prev) =>
      prev.includes(cat) ? prev.filter((k) => k !== cat) : [...prev, cat]
    );
  };

  const toggleAllOfflineReasons = () => {
    const allKeys = OFFLINE_REASON_OPTIONS.map((o) => o.key);
    setSelectedOfflineReasons((prev) =>
      prev.length === allKeys.length ? [] : allKeys
    );
  };

  const filteredClients = useMemo(
    () =>
      clients.filter((c) => {
        if (
          selectedArea !== 'all' &&
          (c.area || '').trim().toLowerCase() !== selectedArea.trim().toLowerCase()
        ) {
          return false;
        }
        if (
          selectedSubArea !== 'all' &&
          (c.subArea || '').trim().toLowerCase() !== selectedSubArea.trim().toLowerCase()
        ) {
          return false;
        }
        if (!isWifi && c.status !== 'active') {
          if (selectedOfflineReasons.length === 0) return false;
          if (!selectedOfflineReasons.includes(classifyOfflineReason(c.inactiveReason))) {
            return false;
          }
        }
        if (selectedCollector !== 'all' && c.assignedCollectorId !== selectedCollector) return false;
        if (isWifi && selectedStatus !== 'all' && c.status !== selectedStatus) return false;
        return true;
      }),
    [
      clients,
      isWifi,
      selectedArea,
      selectedSubArea,
      selectedCollector,
      selectedStatus,
      selectedOfflineReasons,
    ]
  );

  const totalClients = filteredClients.length;
  const activeCount = filteredClients.filter((c) => c.status === 'active').length;
  const totalExpected = filteredClients.reduce(
    (acc, c) => acc + getEffectiveMonthlyBillForMonth(c, currentMonth) + (c.previousDue || 0),
    0
  );
  const totalCollected = filteredClients.reduce((acc, c) => acc + (c.paidThisMonth || 0), 0);
  const remainingBalance = Math.max(0, totalExpected - totalCollected);
  const totalExpense = expenses
    .filter((e) => e.month === currentMonth)
    .reduce((sum, e) => sum + e.amount, 0);
  const netBalance = totalCollected - totalExpense;

  // Unified A4 Portrait Main-Area -> Sub-Area (Para) Continuous Flow for BOTH WiFi and Dish
  const areaFlowPages = useMemo<AreaPortraitPage[]>(() => {
    if (filteredClients.length === 0) {
      return [{ items: [], pageNumber: 1 }];
    }

    const savedSubAreasMap = getSubAreasMap(businessLine);
    const areaBucketMap = new Map<string, { display: string; list: Client[] }>();
    const orderedAreaKeys: string[] = [];

    const ensureAreaBucket = (rawArea: string) => {
      const display = (rawArea || '').trim() || 'অন্যান্য এলাকা';
      const key = display.toLowerCase();
      if (!areaBucketMap.has(key)) {
        areaBucketMap.set(key, { display, list: [] });
        orderedAreaKeys.push(key);
      }
      return areaBucketMap.get(key)!;
    };

    // Respect admin main area order first
    effectiveSavedAreas.forEach((a) => {
      const trimmed = (a || '').trim();
      if (trimmed) {
        const hasMatch = filteredClients.some(
          (c) => ((c.area || '').trim() || 'অন্যান্য এলাকা').toLowerCase() === trimmed.toLowerCase()
        );
        if (hasMatch) ensureAreaBucket(trimmed);
      }
    });

    filteredClients.forEach((c) => {
      ensureAreaBucket(c.area || 'অন্যান্য এলাকা').list.push(c);
    });

    const pages: AreaPortraitPage[] = [];
    let currentItems: AreaPortraitItem[] = [];
    let currentUnits = 0;
    let globalPrintSerial = 1;
    const getMaxUnits = () => PORTRAIT_UNITS_PER_PAGE;

    const pushCurrentPage = () => {
      if (currentItems.length === 0) return;
      pages.push({
        items: currentItems,
        pageNumber: pages.length + 1,
      });
      currentItems = [];
      currentUnits = 0;
    };

    orderedAreaKeys.forEach((areaKey) => {
      const areaBucket = areaBucketMap.get(areaKey);
      if (!areaBucket || areaBucket.list.length === 0) return;

      // Saved sub-areas for this main area (case-insensitive match)
      const savedSubsForArea: string[] = [];
      Object.entries(savedSubAreasMap).forEach(([k, vals]) => {
        if (k.trim().toLowerCase() === areaKey) {
          vals.forEach((v) => {
            const tv = (v || '').trim();
            if (tv) savedSubsForArea.push(tv);
          });
        }
      });

      // Group clients within this main area by subArea/para
      const subBucketMap = new Map<string, { display: string; list: Client[] }>();
      const orderedSubKeys: string[] = [];

      const ensureSubBucket = (rawSub: string) => {
        const display = (rawSub || '').trim();
        const sKey = display ? display.toLowerCase() : '__none__';
        if (!subBucketMap.has(sKey)) {
          subBucketMap.set(sKey, { display, list: [] });
          orderedSubKeys.push(sKey);
        }
        return subBucketMap.get(sKey)!;
      };

      // Pre-register saved sub-areas in order if clients match
      savedSubsForArea.forEach((subName) => {
        const hasMatch = areaBucket.list.some(
          (c) => (c.subArea || '').trim().toLowerCase() === subName.toLowerCase()
        );
        if (hasMatch) ensureSubBucket(subName);
      });

      // Place named sub-areas first, keep un-assigned ('') at the end of the main area
      const sortedAreaClients = areaBucket.list
        .slice()
        .sort((a, b) => (a.serial ?? 999999) - (b.serial ?? 999999));

      sortedAreaClients.forEach((c) => {
        const sub = (c.subArea || '').trim();
        if (sub) {
          ensureSubBucket(sub).list.push(c);
        }
      });
      sortedAreaClients.forEach((c) => {
        const sub = (c.subArea || '').trim();
        if (!sub) {
          ensureSubBucket('').list.push(c);
        }
      });

      const hasNamedSubsInArea = orderedSubKeys.some((k) => k !== '__none__');

      orderedSubKeys.forEach((subKey) => {
        const subBucket = subBucketMap.get(subKey);
        if (!subBucket || subBucket.list.length === 0) return;

        const sorted = subBucket.list
          .slice()
          .sort((a, b) => (a.serial ?? 999999) - (b.serial ?? 999999));

        const subDisplay = subBucket.display;
        const headingText = subDisplay
          ? `${areaBucket.display} (${subDisplay})`
          : hasNamedSubsInArea
          ? `${areaBucket.display} (সাধারণ)`
          : areaBucket.display;

        const sectionTotalClients = sorted.length;
        const sectionActiveCount = sorted.filter((c) => c.status === 'active').length;
        const sectionTotalExpected = sorted.reduce(
          (acc, c) => acc + getEffectiveMonthlyBillForMonth(c, currentMonth) + (c.previousDue || 0),
          0
        );
        const sectionTotalCollected = sorted.reduce((acc, c) => acc + (c.paidThisMonth || 0), 0);
        const sectionRemainingBalance = Math.max(0, sectionTotalExpected - sectionTotalCollected);

        const headerPayload = (isContinuation: boolean): AreaPortraitItem => ({
          type: 'area_header',
          headingText,
          areaName: areaBucket.display,
          subAreaName: subDisplay,
          isContinuation,
          sectionTotalClients,
          sectionActiveCount,
          sectionTotalExpected,
          sectionTotalCollected,
          sectionRemainingBalance,
        });

        // Avoid orphaned heading at bottom of page
        const minRowsToStart = Math.min(2, sorted.length);
        if (
          currentItems.length > 0 &&
          currentUnits + AREA_HEADER_UNITS + minRowsToStart > getMaxUnits()
        ) {
          pushCurrentPage();
        }

        currentItems.push(headerPayload(false));
        currentUnits += AREA_HEADER_UNITS;

        sorted.forEach((client) => {
          if (currentUnits + 1 > getMaxUnits()) {
            pushCurrentPage();
            currentItems.push(headerPayload(true));
            currentUnits += AREA_HEADER_UNITS;
          }
          currentItems.push({
            type: 'client_row',
            client,
            areaName: areaBucket.display,
            subAreaName: subDisplay,
            sectionSerial: globalPrintSerial++,
          });
          currentUnits += 1;
        });
      });
    });

    pushCurrentPage();
    return pages.length > 0 ? pages : [{ items: [], pageNumber: 1 }];
  }, [businessLine, filteredClients, effectiveSavedAreas, currentMonth, subOrderVersion]);

  const totalPageCount = areaFlowPages.length;
  const dishCollectionMonth = getDishCollectionMonthBn(currentMonth);
  const printDate = new Date().toLocaleDateString('en-GB');

  const renderPaidCell = (c: Client) => {
    const paidThis = c.paidThisMonth || 0;
    const coveredByUntil = isClientCoveredByPaidUntil(c, currentMonth);
    const coveredByAdv = isClientCoveredByAdvance(c, currentMonth);

    if (paidThis <= 0 && !coveredByUntil && !coveredByAdv) {
      return null;
    }

    if (coveredByUntil && c.paidUntilMonth) {
      return (
        <div className="leading-none flex flex-col items-center justify-center gap-0.5">
          {paidThis > 0 && (
            <span className="text-[10px] font-black text-emerald-800 line-through decoration-2 decoration-emerald-700">
              ৳{paidThis}
            </span>
          )}
          <span className="text-[8.5px] font-black text-emerald-800 border-b border-emerald-700 px-0.5">
            {c.paidUntilMonth} পর্যন্ত
          </span>
        </div>
      );
    }

    if (paidThis > 0) {
      return (
        <span className="inline-block text-[10.5px] font-black text-emerald-800 line-through decoration-2 decoration-emerald-700">
          ৳{paidThis}
        </span>
      );
    }

    return (
      <span className="inline-block text-[9px] font-black text-emerald-800 line-through decoration-2 decoration-emerald-700">
        অগ্রিম Paid
      </span>
    );
  };

  const formatDishMonthLabel = (monthStr: string, referenceMonth: string): string => {
    const mSerial = parseMonthToSerial(monthStr);
    const refSerial = parseMonthToSerial(referenceMonth);
    if (mSerial === null) return monthStr.trim();
    const mYear = Math.floor(mSerial / 12);
    const mIdx = ((mSerial % 12) + 12) % 12;
    const mName = BENGALI_MONTHS[mIdx] || monthStr.trim();
    if (refSerial !== null) {
      const refYear = Math.floor(refSerial / 12);
      if (mYear === refYear) return mName;
    }
    return `${mName} ${toBanglaDigits(mYear)}`;
  };

  const getDishPrintRowData = (c: Client) => {
    const isOfflineClient = c.status !== 'active';
    const prevDueRaw = Math.max(0, Number(c.previousDue || 0));

    if (isOfflineClient) {
      return {
        isOfflineClient: true,
        dueAmount: prevDueRaw,
        discountAmt: 0,
        paidUntilLabel: '',
        unpaidGapLabel: '',
        isPaidThroughCurrentOrFuture: false,
        isPaidThroughPrevMonth: false,
        isOffMonth: true,
        isTwoPlus: false,
        monthlyColumnAmount: 0,
        totalForSheet: prevDueRaw,
        noteText: c.inactiveReason?.trim() || 'অফলাইন',
      };
    }

    const currSerial = parseMonthToSerial(currentMonth);
    const excelPaidMatch =
      !c.paidUntilMonth && !c.billingStartMonth && c.kyc?.notes
        ? c.kyc.notes.match(/Excel স্ট্যাটাস\/মাস:\s*([^\n•]+)/)
        : null;
    const resolvedPaidUntilMonth =
      c.paidUntilMonth || (excelPaidMatch ? excelPaidMatch[1].trim() : undefined);
    const paidUntilSerial = parseMonthToSerial(resolvedPaidUntilMonth);
    const offSet = new Set(c.billingOffMonths || []);
    const isOffMonth = offSet.has(currentMonth);
    const discountAmt = getClientDiscountAmount(c);
    const rawFeeNum = Math.max(0, Number(c.monthlyFee || 0));
    const monthlyRate =
      rawFeeNum > 0
        ? Math.max(0, rawFeeNum - discountAmt)
        : discountAmt > 0
        ? 0
        : 200;

    const paidUntilLabel = resolvedPaidUntilMonth
      ? formatDishMonthLabel(resolvedPaidUntilMonth, currentMonth)
      : '';

    const isPaidThroughCurrentOrFuture =
      paidUntilSerial !== null && currSerial !== null && paidUntilSerial >= currSerial;
    const isPaidThroughPrevMonth =
      paidUntilSerial !== null && currSerial !== null && paidUntilSerial === currSerial - 1;
    const hasPriorMonthGap =
      paidUntilSerial !== null && currSerial !== null && paidUntilSerial < currSerial - 1;

    // Collect unpaid gap months strictly between paidUntilMonth and currentMonth (only skip explicit OFF months)
    const unpaidGapMonths: string[] = [];
    if (hasPriorMonthGap && paidUntilSerial !== null && currSerial !== null) {
      const loopStart = Math.max(paidUntilSerial + 1, currSerial - 24);
      for (let s = loopStart; s <= currSerial - 1; s++) {
        const mLabel = formatSerialToMonth(s);
        if (offSet.has(mLabel)) continue;
        unpaidGapMonths.push(mLabel);
      }
    }

    // Paid through printed month (Nov) or future (Dec): drop ALL prior dues.
    // Paid through immediately preceding month (Oct): prior due is 0.
    // Paid through earlier month (e.g. Jun): unpaid gap months × monthlyRate (200 - discount).
    let dueAmount = 0;
    if (isPaidThroughCurrentOrFuture || isPaidThroughPrevMonth) {
      dueAmount = 0;
    } else if (hasPriorMonthGap) {
      dueAmount = unpaidGapMonths.length * monthlyRate;
    } else {
      dueAmount = prevDueRaw;
    }

    const unpaidGapLabel =
      unpaidGapMonths.length === 1
        ? `${formatDishMonthLabel(unpaidGapMonths[0], currentMonth)} বাকি`
        : unpaidGapMonths.length > 1
        ? `${formatDishMonthLabel(unpaidGapMonths[0], currentMonth)}–${formatDishMonthLabel(
            unpaidGapMonths[unpaidGapMonths.length - 1],
            currentMonth
          )} বাকি`
        : '';

    // Monthly column always shows the client's monthly fee (200 minus discount), never zeroed by billingExemptMonth
    const monthlyColumnAmount = isOffMonth ? 0 : monthlyRate;
    // Total payable on the sheet is ALWAYS Due + Running Monthly (0 if already paid through printed month or later)
    const totalForSheet = isPaidThroughCurrentOrFuture ? 0 : dueAmount + monthlyColumnAmount;
    const isTwoPlus =
      monthlyRate > 0
        ? dueAmount >= monthlyRate * 2 || unpaidGapMonths.length >= 2
        : unpaidGapMonths.length >= 2;

    const noteParts: string[] = [];
    if (isOffMonth) {
      noteParts.push('বিল বন্ধ');
    } else {
      if ((c.advanceBalance || 0) > 0 && !isPaidThroughCurrentOrFuture) {
        noteParts.push(`অগ্রিম ৳${c.advanceBalance}`);
      }
    }

    return {
      isOfflineClient: false,
      dueAmount,
      discountAmt,
      paidUntilLabel,
      unpaidGapLabel,
      isPaidThroughCurrentOrFuture,
      isPaidThroughPrevMonth,
      isOffMonth,
      isTwoPlus,
      monthlyColumnAmount,
      totalForSheet,
      noteText: noteParts.join(' • '),
    };
  };

  return (
    <div className="p-3 sm:p-6 pb-20 mx-auto space-y-5 max-w-[920px] print:p-0 print:m-0 print:max-w-none print:space-y-0">
      <style>{`
        .report-readable-font {
          font-family: 'Hind Siliguri', 'Plus Jakarta Sans', 'Noto Sans Bengali', system-ui, -apple-system, sans-serif;
        }
        @media print {
          @page {
            size: A4 portrait;
            margin: 2.5mm 3mm;
          }
          html, body {
            margin: 0 !important;
            padding: 0 !important;
            width: 100% !important;
            background: #ffffff !important;
          }
          .report-print-page {
            page-break-after: always;
            break-after: page;
            width: 100% !important;
            max-width: none !important;
            margin: 0 !important;
            padding: 0 !important;
            border: none !important;
            box-shadow: none !important;
            border-radius: 0 !important;
            background: #ffffff !important;
            color: #000000 !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          .report-print-page:last-child {
            page-break-after: auto;
            break-after: auto;
          }
          .report-print-page *,
          .report-print-page *::before,
          .report-print-page *::after {
            color: #000000 !important;
            border-color: #000000 !important;
            box-shadow: none !important;
            text-shadow: none !important;
          }
          .report-print-page img,
          .report-print-page svg {
            filter: grayscale(100%) contrast(150%) !important;
          }
          .report-print-page .print-hdr {
            padding-bottom: 2px !important;
          }
          .report-print-page .print-table-wrap {
            margin-top: 2px !important;
            overflow: visible !important;
          }
          .report-print-page table {
            width: 100% !important;
            border: 1.5px solid #000000 !important;
            border-collapse: collapse !important;
            background: #ffffff !important;
          }
          .report-print-page thead tr,
          .report-print-page thead th {
            background: #e5e5e5 !important;
            color: #000000 !important;
            border: 1px solid #000000 !important;
            font-weight: 800 !important;
            height: 6.2mm !important;
            padding: 2px 3px !important;
            font-size: 9.8px !important;
            vertical-align: middle !important;
          }
          .report-print-page tbody tr {
            background: #ffffff !important;
            height: 6.0mm !important;
            page-break-inside: avoid !important;
            break-inside: avoid !important;
          }
          .report-print-page tbody tr:nth-child(even) {
            background: #f5f5f5 !important;
          }
          .report-print-page tbody tr.bg-amber-50\/70,
          .report-print-page tbody tr.bg-rose-50\/70 {
            background: #efefef !important;
          }
          .report-print-page tbody tr.bg-\[\#dbeafe\] {
            background: #e2e2e2 !important;
            height: 7.4mm !important;
            border-top: 1.5px solid #000000 !important;
            border-bottom: 1.5px solid #000000 !important;
          }
          .report-print-page tbody tr.bg-\[\#dbeafe\] td {
            padding: 3px 6px !important;
            vertical-align: middle !important;
          }
          .report-print-page tbody td {
            border: 0.75px solid #222222 !important;
            background: transparent !important;
            padding: 2px 3.5px !important;
            font-size: 10.5px !important;
            line-height: 1.15 !important;
            vertical-align: middle !important;
          }
          .report-print-page tbody td.print-paid-cell {
            background: #e2e2e2 !important;
          }
          .report-print-page td span.rounded,
          .report-print-page span.px-1.rounded {
            background: #ffffff !important;
            border: 1px solid #000000 !important;
            color: #000000 !important;
            font-weight: 800 !important;
          }
          .report-print-page .text-slate-400 {
            color: #444444 !important;
          }
          .report-print-page .border-b-2,
          .report-print-page .border-y-2 {
            border-color: #000000 !important;
          }
          .report-print-page .print-footer {
            margin-top: 5px !important;
            padding-top: 4px !important;
            font-size: 9.5px !important;
          }
        }
      `}</style>

      {/* Top Controls Toolbar (Hidden in print) */}
      <div className="no-print bg-white border border-blue-200 rounded-2xl overflow-hidden shadow-lg">
        <div className="bg-gradient-to-r from-[#0b3b8c] to-[#1354b8] text-white px-5 py-3.5 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onBack}
              className="p-2 rounded-xl bg-white/15 hover:bg-white/25 text-white transition cursor-pointer"
              title="ফিরে যান"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div>
              <h2 className="text-base sm:text-lg font-extrabold flex flex-wrap items-center gap-2">
                <span>
                  {isWifi ? 'WiFi মাসিক বিল কালেকশন শিট' : 'ডিশ মাসিক বিল কালেকশন শিট'}
                </span>
                <span className="text-xs px-2.5 py-0.5 rounded-full bg-amber-400 text-[#092b6b] font-black">
                  {isWifi ? `মাস: ${currentMonth}` : `বিল: ${currentMonth} • আদায়: ${dishCollectionMonth}`}
                </span>
                <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-sky-300 text-[#062052] font-black inline-flex items-center gap-1">
                  <FileText className="w-3 h-3" />
                  <span>A4 Portrait • পাড়া ভিত্তিক ফ্লো ({totalPageCount} পেজ)</span>
                </span>
              </h2>
              <p className="text-xs text-sky-100">
                প্রতিটি মূল এলাকার অধীনে সাব-এলাকা/পাড়া অনুযায়ী Bold হেডিং (যেমন: মিয়াগাজীর টিলা (মধ্যম পাড়া)) আকারে প্রিন্ট হবে এবং প্রিন্টে মোট আদায়/বাকি সারসংক্ষেপ থাকবে না।
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isAdmin && (areas.length > 1 || areaSubOrderLists.length > 0) && (
              <button
                type="button"
                onClick={() => setShowSubAreaOrderPanel((prev) => !prev)}
                className={`min-h-[42px] flex items-center gap-1.5 px-3.5 py-2 rounded-xl border font-bold text-xs transition cursor-pointer ${
                  showSubAreaOrderPanel
                    ? 'bg-amber-400 text-[#092b6b] border-amber-300 shadow'
                    : 'bg-white/15 hover:bg-white/25 border-white/25 text-white'
                }`}
                title="কোন এলাকা ও পাড়া কোনটার পর প্রিন্ট হবে তা নির্বাচন করুন"
              >
                <ListOrdered className="w-4 h-4" />
                <span>এলাকা ও পাড়ার প্রিন্ট সিরিয়াল</span>
              </button>
            )}
            {isAdmin && onResequenceByArea && (
              <button
                type="button"
                onClick={onResequenceByArea}
                className="min-h-[42px] flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/15 hover:bg-white/25 border border-white/25 text-white font-bold text-xs transition cursor-pointer"
                title="সব গ্রাহকের সিরিয়াল এলাকা অনুযায়ী ১ থেকে সাজান"
              >
                <ArrowUpDown className="w-4 h-4 text-amber-300" />
                <span>এলাকা অনুযায়ী সিরিয়াল সাজান</span>
              </button>
            )}
            {isAdmin && availableMonths.length > 1 && onSelectMonth && (
              <div className="flex items-center gap-1.5 bg-white/15 border border-white/25 rounded-xl px-3 py-2">
                <Calendar className="w-4 h-4 text-amber-300" />
                <select
                  value={currentMonth}
                  onChange={(e) => onSelectMonth(e.target.value)}
                  className="bg-transparent text-white text-xs font-extrabold focus:outline-none cursor-pointer"
                >
                  {availableMonths.map((m) => (
                    <option key={m} value={m} className="text-slate-900">
                      {m}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <button
              type="button"
              onClick={() => window.print()}
              className="min-h-[42px] flex items-center gap-2 px-5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-white font-extrabold text-xs shadow transition cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>A4 Portrait PDF / প্রিন্ট</span>
            </button>
          </div>
        </div>

        {/* Filters */}
        <div className="p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 bg-[#f8fbff]">
          <div>
            <label className="block text-[11px] font-bold text-[#092b6b] mb-1">এলাকা ফিল্টার</label>
            <select
              value={selectedArea}
              onChange={(e) => {
                setSelectedArea(e.target.value);
                setSelectedSubArea('all');
              }}
              className="w-full bg-white border border-blue-200 rounded-lg px-3 py-1.5 text-xs text-slate-900 font-semibold"
            >
              <option value="all">সব এলাকা ({areas.length} টি)</option>
              {areas.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-[#092b6b] mb-1">সাব-এলাকা / পাড়া</label>
            <select
              value={selectedSubArea}
              onChange={(e) => setSelectedSubArea(e.target.value)}
              className="w-full bg-white border border-blue-200 rounded-lg px-3 py-1.5 text-xs text-slate-900 font-semibold"
            >
              <option value="all">সব পাড়া ({subAreaOptions.length} টি)</option>
              {subAreaOptions.map((sa) => (
                <option key={sa} value={sa}>
                  {sa}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-[#092b6b] mb-1">কালেক্টর ফিল্টার</label>
            <select
              value={selectedCollector}
              onChange={(e) => setSelectedCollector(e.target.value)}
              className="w-full bg-white border border-blue-200 rounded-lg px-3 py-1.5 text-xs text-slate-900 font-semibold"
            >
              <option value="all">সকল কালেক্টর (All)</option>
              {collectors.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-[#092b6b] mb-1">সংযোগ স্ট্যাটাস</label>
            {isWifi ? (
              <select
                value={selectedStatus}
                onChange={(e) => setSelectedStatus(e.target.value)}
                className="w-full bg-white border border-blue-200 rounded-lg px-3 py-1.5 text-xs text-slate-900 font-semibold"
              >
                <option value="all">সকল গ্রাহক</option>
                <option value="active">শুধুমাত্র সক্রিয় (ON)</option>
                <option value="inactive">বন্ধ লাইন (OFF)</option>
              </select>
            ) : (
              <div
                className={`w-full border rounded-lg px-3 py-1.5 text-xs font-bold ${
                  selectedOfflineReasons.length > 0
                    ? 'bg-amber-50 border-amber-300 text-amber-900'
                    : 'bg-emerald-50 border-emerald-200 text-emerald-800'
                }`}
              >
                {selectedOfflineReasons.length === 0
                  ? 'শুধু সক্রিয় লাইন (OFF বাদ)'
                  : selectedOfflineReasons.length === OFFLINE_REASON_OPTIONS.length
                  ? 'সক্রিয় + সব অফলাইন লাইন'
                  : `সক্রিয় + ${selectedOfflineReasons.length}টি অফলাইন কারণ`}
              </div>
            )}
          </div>
        </div>

        {/* Dish Offline Reason Multi-Select Filter */}
        {!isWifi && (
          <div className="px-4 pb-3.5 pt-2 bg-[#f8fbff] border-t border-blue-100 flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-extrabold text-[#092b6b] shrink-0">
              অফলাইন লাইন প্রিন্টে যুক্ত করুন:
            </span>

            <button
              type="button"
              onClick={toggleAllOfflineReasons}
              className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold transition cursor-pointer ${
                selectedOfflineReasons.length === OFFLINE_REASON_OPTIONS.length
                  ? 'bg-[#092b6b] text-white border-[#092b6b]'
                  : 'bg-white text-slate-800 border-slate-300 hover:bg-slate-100'
              }`}
            >
              সব অফলাইন একসাথে ({offlineReasonCounts.total})
            </button>

            {OFFLINE_REASON_OPTIONS.map((opt) => {
              const active = selectedOfflineReasons.includes(opt.key);
              const count = offlineReasonCounts[opt.key];
              return (
                <label
                  key={opt.key}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-bold cursor-pointer transition select-none ${
                    active
                      ? 'bg-rose-600 text-white border-rose-700'
                      : 'bg-white text-slate-700 border-blue-200 hover:bg-blue-50'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={active}
                    onChange={() => toggleOfflineReason(opt.key)}
                    className="accent-rose-700 w-3.5 h-3.5 cursor-pointer"
                  />
                  <span>
                    {opt.label} ({count})
                  </span>
                </label>
              );
            })}

            {selectedOfflineReasons.length > 0 && (
              <button
                type="button"
                onClick={() => setSelectedOfflineReasons([])}
                className="px-2.5 py-1 rounded-lg bg-emerald-100 hover:bg-emerald-200 border border-emerald-300 text-emerald-900 text-[11px] font-extrabold cursor-pointer transition"
              >
                অফলাইন বাদ দিন (শুধু সক্রিয়)
              </button>
            )}
          </div>
        )}

        {/* Admin Main Area & Sub-Area / Para Print Sequence Selector */}
        {isAdmin && showSubAreaOrderPanel && (
          <div className="border-t border-blue-200 bg-amber-50/70 p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-xs sm:text-sm font-black text-[#092b6b] flex items-center gap-1.5">
                  <ListOrdered className="w-4 h-4 text-amber-600" />
                  <span>কোন এলাকা ও পাড়া কোনটার পর প্রিন্ট হবে তা সাজান</span>
                </h3>
                <p className="text-[11px] text-slate-600">
                  এখান থেকে মূল এলাকা বা পাড়ার ক্রম পরিবর্তন করলেই নিচের প্রিন্ট শিটের সিরিয়াল সাথে সাথে আপডেট ও সেভ হয়ে যাবে।
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowSubAreaOrderPanel(false)}
                className="px-3 py-1.5 rounded-lg bg-[#0b3b8c] text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>সম্পন্ন</span>
              </button>
            </div>

            {/* Section 1: Main Area Print Order */}
            {areas.length > 0 && (
              <div className="bg-white border border-blue-200 rounded-xl p-3 space-y-2.5 shadow-2xs">
                <div className="flex items-center justify-between pb-1.5 border-b border-slate-100">
                  <span className="text-xs font-black text-[#092b6b] flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-amber-600" />
                    <span>মূল এলাকার প্রিন্ট সিরিয়াল (কোন এলাকার পর কোন এলাকা)</span>
                  </span>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-amber-50 text-amber-900 border border-amber-200">
                    {areas.length} টি এলাকা
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                  {areas.map((areaName, idx) => {
                    const areaCount = clients.filter(
                      (c) => (c.area || '').trim().toLowerCase() === areaName.trim().toLowerCase()
                    ).length;
                    const currentAfterValue = idx === 0 ? '__START__' : areas[idx - 1];
                    return (
                      <div
                        key={areaName}
                        className="flex flex-wrap items-center justify-between gap-2 bg-[#f8fbff] border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs"
                      >
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="w-5 h-5 rounded-md bg-[#092b6b] text-white text-[10px] font-black flex items-center justify-center shrink-0 tabular-nums">
                            {idx + 1}
                          </span>
                          <span className="font-bold text-slate-900 truncate">{areaName}</span>
                          <span className="text-[10px] font-semibold text-slate-500 tabular-nums">
                            ({areaCount})
                          </span>
                        </div>

                        {areas.length > 1 && (
                          <div className="flex items-center gap-1.5">
                            <select
                              value={currentAfterValue}
                              onChange={(e) => placeMainAreaAfter(areaName, e.target.value)}
                              aria-label={`${areaName} কোন এলাকার পর হবে`}
                              className="bg-white border border-blue-200 rounded-md px-2 py-1 text-[11px] font-semibold text-slate-800 max-w-[150px]"
                            >
                              <option value="__START__">সবার প্রথমে (১ম)</option>
                              {areas
                                .filter((other) => other.toLowerCase() !== areaName.toLowerCase())
                                .map((other) => (
                                  <option key={other} value={other}>
                                    &quot;{other}&quot;-এর পরে
                                  </option>
                                ))}
                            </select>
                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={() => moveMainAreaStep(idx, -1)}
                              title="উপরে নিন"
                              className="p-1 rounded-md bg-white border border-slate-200 text-slate-700 hover:bg-blue-50 disabled:opacity-35 cursor-pointer"
                            >
                              <ArrowUp className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={idx === areas.length - 1}
                              onClick={() => moveMainAreaStep(idx, 1)}
                              title="নিচে নিন"
                              className="p-1 rounded-md bg-white border border-slate-200 text-slate-700 hover:bg-blue-50 disabled:opacity-35 cursor-pointer"
                            >
                              <ArrowDown className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Section 2: Sub-Area / Para Print Order */}
            {areaSubOrderLists.length > 0 && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {areaSubOrderLists.map(({ areaName, subAreas }) => (
                  <div
                    key={areaName}
                    className="bg-white border border-blue-200 rounded-xl p-3 space-y-2 shadow-2xs"
                  >
                    <div className="flex items-center justify-between pb-1.5 border-b border-slate-100">
                      <span className="text-xs font-black text-[#092b6b] flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-blue-600" />
                        <span>{areaName}</span>
                      </span>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-blue-50 text-blue-800">
                        {subAreas.length} টি পাড়া
                      </span>
                    </div>

                    <div className="space-y-1.5">
                      {subAreas.map((sub, idx) => {
                        const subCount = clients.filter(
                          (c) =>
                            (c.area || '').trim().toLowerCase() === areaName.trim().toLowerCase() &&
                            (c.subArea || '').trim().toLowerCase() === sub.toLowerCase()
                        ).length;
                        const currentAfterValue = idx === 0 ? '__START__' : subAreas[idx - 1];
                        return (
                          <div
                            key={sub}
                            className="flex flex-wrap items-center justify-between gap-2 bg-[#f8fbff] border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs"
                          >
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span className="w-5 h-5 rounded-md bg-[#0b3b8c] text-white text-[10px] font-black flex items-center justify-center shrink-0 tabular-nums">
                                {idx + 1}
                              </span>
                              <span className="font-bold text-slate-900 truncate">{sub}</span>
                              <span className="text-[10px] font-semibold text-slate-500 tabular-nums">
                                ({subCount})
                              </span>
                            </div>

                            {subAreas.length > 1 && (
                              <div className="flex items-center gap-1.5">
                                <select
                                  value={currentAfterValue}
                                  onChange={(e) =>
                                    placeSubAreaAfter(areaName, subAreas, sub, e.target.value)
                                  }
                                  aria-label={`${sub} কোন পাড়ার পর হবে`}
                                  className="bg-white border border-blue-200 rounded-md px-2 py-1 text-[11px] font-semibold text-slate-800 max-w-[145px]"
                                >
                                  <option value="__START__">সবার প্রথমে (১ম)</option>
                                  {subAreas
                                    .filter((other) => other.toLowerCase() !== sub.toLowerCase())
                                    .map((other) => (
                                      <option key={other} value={other}>
                                        &quot;{other}&quot;-এর পরে
                                      </option>
                                    ))}
                                </select>
                                <button
                                  type="button"
                                  disabled={idx === 0}
                                  onClick={() => moveSubAreaStep(areaName, subAreas, idx, -1)}
                                  title="উপরে নিন"
                                  className="p-1 rounded-md bg-white border border-slate-200 text-slate-700 hover:bg-blue-50 disabled:opacity-35 cursor-pointer"
                                >
                                  <ArrowUp className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  disabled={idx === subAreas.length - 1}
                                  onClick={() => moveSubAreaStep(areaName, subAreas, idx, 1)}
                                  title="নিচে নিন"
                                  className="p-1 rounded-md bg-white border border-slate-200 text-slate-700 hover:bg-blue-50 disabled:opacity-35 cursor-pointer"
                                >
                                  <ArrowDown className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* ================= A4 PORTRAIT AREA -> SUB-AREA (PARA) CONTINUOUS FLOW ================= */}
      <div className="space-y-6 print:space-y-0 report-readable-font">
        {areaFlowPages.map((page, pageIndex) => (
          <div
            key={`portrait-page-${page.pageNumber}`}
            className="report-print-page bg-white text-slate-900 rounded-2xl shadow-lg p-3.5 sm:p-5 border border-blue-200"
          >
            {/* Compact A4 Portrait Header */}
            <div className="print-hdr flex items-center justify-between gap-2 pb-1.5 border-b-2 border-[#092b6b]">
              <div className="flex items-center gap-2.5 min-w-0">
                <SCNLogo variant="receipt" size="sm" showTagline={false} />
                <div className="text-[11px] text-slate-700 leading-tight">
                  <div className="font-black text-[#092b6b] text-sm">
                    {isWifi
                      ? 'SCN – শিলক ক্যাবল নেটওয়ার্ক (WiFi বিল কালেকশন শিট)'
                      : 'শিলক ক্যাবল টিভি নেটওয়ার্ক (ডিশ বিল কালেকশন শিট)'}
                  </div>
                  <div>
                    Jabed Telecom, Shilok Bazer, Ranguniya • Hotline: 01815528967
                  </div>
                </div>
              </div>

              <div className="text-right leading-tight shrink-0 tabular-nums">
                <div className="text-xs font-black text-[#092b6b]">
                  {isWifi ? `মাস: ${currentMonth}` : `বিলের মাস: ${currentMonth}`} • পেজ{' '}
                  {pageIndex + 1}/{areaFlowPages.length}
                </div>
                <div className="text-[11px] text-slate-700 font-bold">
                  {isWifi
                    ? `এলাকা: ${selectedArea === 'all' ? 'সকল' : selectedArea} • প্রিন্ট: ${printDate}`
                    : `আদায়: ${dishCollectionMonth} • প্রিন্ট: ${printDate}`}
                </div>
              </div>
            </div>

            {/* Overall Summary Bar — Visible on Screen View, Hidden on Print */}
            {pageIndex === 0 && (
              <div className="no-print print:hidden grid grid-cols-3 sm:grid-cols-6 gap-2 my-1.5 px-2.5 py-1 bg-[#eff6ff] border border-blue-200 rounded-lg text-[11px] tabular-nums">
                <div>
                  <span className="text-slate-600">মোট গ্রাহক: </span>
                  <strong className="text-[#092b6b]">
                    {totalClients} ({activeCount} ON)
                  </strong>
                </div>
                <div>
                  <span className="text-slate-600">মোট দাবি: </span>
                  <strong className="text-slate-900">৳{totalExpected.toLocaleString('en-IN')}</strong>
                </div>
                <div>
                  <span className="text-slate-600">আদায়: </span>
                  <strong className="text-emerald-700">৳{totalCollected.toLocaleString('en-IN')}</strong>
                </div>
                <div>
                  <span className="text-slate-600">খরচ: </span>
                  <strong className="text-rose-700">৳{totalExpense.toLocaleString('en-IN')}</strong>
                </div>
                <div>
                  <span className="text-slate-600">নিট জমা: </span>
                  <strong className="text-[#092b6b]">৳{netBalance.toLocaleString('en-IN')}</strong>
                </div>
                <div className="text-right">
                  <span className="text-slate-600">বাকি: </span>
                  <strong className="text-rose-700">৳{remainingBalance.toLocaleString('en-IN')}</strong>
                </div>
              </div>
            )}

            {/* A4 Portrait Flow Table */}
            <div className="print-table-wrap mt-1.5 overflow-x-auto">
              <table className="w-full table-fixed text-left border border-slate-400 border-collapse tabular-nums">
                <thead>
                  {isWifi ? (
                    <tr className="bg-[#092b6b] text-white font-extrabold text-[10.5px] leading-tight h-[26px]">
                      <th className="px-1 py-1 border-r border-blue-800 text-center w-[4.5%]">ক্র.</th>
                      <th className="px-1 py-1 border-r border-blue-800 w-[8%]">আইডি</th>
                      <th className="px-1.5 py-1 border-r border-blue-800 w-[17.5%]">গ্রাহকের নাম</th>
                      <th className="px-1.5 py-1 border-r border-blue-800 w-[13%]">পিতা/স্বামী</th>
                      <th className="px-1.5 py-1 border-r border-blue-800 w-[10%]">ঠিকানা / বক্স</th>
                      <th className="px-1.5 py-1 border-r border-blue-800 w-[12%]">মোবাইল নং</th>
                      <th className="px-1 py-1 border-r border-blue-800 w-[7%]">প্যাকেজ</th>
                      <th className="px-1 py-1 border-r border-blue-800 text-right w-[6.5%]">পূর্ব বাকি</th>
                      <th className="px-1 py-1 border-r border-blue-800 text-right w-[6.5%]">মাসিক</th>
                      <th className="px-1 py-1 border-r border-blue-800 text-right w-[6.5%]">সর্বমোট</th>
                      <th className="px-1 py-1 text-center w-[8.5%]">আদায়</th>
                    </tr>
                  ) : (
                    <tr className="bg-[#092b6b] text-white font-extrabold text-[10.5px] leading-tight h-[26px]">
                      <th className="px-1 py-1 border-r border-blue-800 text-center w-[4.5%]">ক্র.</th>
                      <th className="px-1 py-1 border-r border-blue-800 w-[8%]">আইডি/কার্ড</th>
                      <th className="px-1.5 py-1 border-r border-blue-800 w-[18%]">গ্রাহকের নাম</th>
                      <th className="px-1.5 py-1 border-r border-blue-800 w-[11%]">পিতা/স্বামী</th>
                      <th className="px-1.5 py-1 border-r border-blue-800 w-[11.5%]">মোবাইল নং</th>
                      <th className="px-1 py-1 border-r border-blue-800 text-center w-[12.5%]">পূর্ব বাকি</th>
                      <th className="px-1 py-1 border-r border-blue-800 text-right w-[6.5%]">মাসিক</th>
                      <th className="px-1 py-1 border-r border-blue-800 text-right w-[7%]">সর্বমোট</th>
                      <th className="px-1 py-1 border-r border-blue-800 text-center w-[10.5%]">আদায়</th>
                      <th className="px-1 py-1 text-center w-[10.5%]">বকেয়া/নোট</th>
                    </tr>
                  )}
                </thead>
                <tbody className="divide-y divide-slate-300 text-[11.5px] leading-tight text-slate-900">
                  {page.items.length > 0 ? (
                    page.items.map((item, itemIdx) => {
                      if (item.type === 'area_header') {
                        return (
                          <tr
                            key={`hdr-${item.headingText}-${itemIdx}-${item.isContinuation ? 'c' : 's'}`}
                            className="bg-[#dbeafe] border-y-2 border-[#092b6b]"
                          >
                            <td colSpan={isWifi ? 11 : 10} className="px-2.5 py-1.5">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex items-center gap-1.5">
                                  <MapPin className="w-4 h-4 text-[#092b6b] shrink-0" />
                                  <span className="text-sm sm:text-base font-black text-[#092b6b] tracking-tight">
                                    {item.headingText}
                                    {item.isContinuation ? ' (চলমান)' : ''}
                                  </span>
                                  <span className="text-[10.5px] font-extrabold text-slate-700 ml-1">
                                    • লাইন: {item.sectionTotalClients} টি
                                  </span>
                                </div>
                                {/* Financial summary stats — shown in view only, hidden when printing */}
                                <div className="no-print print:hidden text-[10.5px] font-extrabold text-slate-800 tabular-nums flex flex-wrap items-center gap-2.5">
                                  <span>({item.sectionActiveCount} ON)</span>
                                  <span>দাবি: ৳{item.sectionTotalExpected.toLocaleString('en-IN')}</span>
                                  <span className="text-emerald-800">
                                    আদায়: ৳{item.sectionTotalCollected.toLocaleString('en-IN')}
                                  </span>
                                  <span className="text-rose-800">
                                    বাকি: ৳{item.sectionRemainingBalance.toLocaleString('en-IN')}
                                  </span>
                                </div>
                              </div>
                            </td>
                          </tr>
                        );
                      }

                      const c = item.client;
                      const netMonthly = getEffectiveMonthlyBillForMonth(c, currentMonth);
                      const totalDue = getClientTotalDue(c, currentMonth);
                      const twoPlusDue = isClientTwoOrMoreMonthsDue(c, currentMonth);
                      const cardOrId = !isWifi && c.pppoeUsername ? c.pppoeUsername : c.id;
                      const billPlusPrev = (c.previousDue || 0) + netMonthly;

                      // Address / box display without repeating sub-area/para name (which is already in the heading)
                      const addrWithoutArea =
                        c.address && c.address.trim().toLowerCase() !== (c.area || '').trim().toLowerCase()
                          ? c.address.trim()
                          : '';
                      const distinctBox =
                        c.boxNo?.trim() &&
                        c.boxNo.trim().toLowerCase() !== (c.subArea || '').trim().toLowerCase()
                          ? c.boxNo.trim()
                          : '';
                      const wifiLocationCell = [addrWithoutArea, distinctBox].filter(Boolean).join(' · ') || '-';

                      if (isWifi) {
                        return (
                          <tr
                            key={c.id}
                            className={`h-[22px] ${
                              c.status !== 'active'
                                ? 'bg-rose-50/70'
                                : twoPlusDue
                                ? 'bg-amber-50/70'
                                : item.sectionSerial % 2 === 1
                                ? 'bg-white'
                                : 'bg-[#f4f8ff]'
                            }`}
                          >
                            <td className="px-1 py-1 border-r border-slate-300 text-center font-bold">
                              {item.sectionSerial}
                            </td>
                            <td className="px-1 py-1 border-r border-slate-300 font-bold text-[#092b6b] truncate">
                              {c.id}
                            </td>
                            <td className="px-1.5 py-1 border-r border-slate-300 font-bold text-slate-950 truncate">
                              <span>{c.clientName}</span>
                              {c.status !== 'active' && (
                                <span className="ml-1 px-1 rounded bg-rose-600 text-white text-[8.5px] font-black">
                                  OFF
                                </span>
                              )}
                              {twoPlusDue && (
                                <span className="ml-1 px-1 rounded bg-amber-500 text-slate-950 text-[8.5px] font-black">
                                  ২+
                                </span>
                              )}
                            </td>
                            <td className="px-1.5 py-1 border-r border-slate-300 font-medium truncate">
                              {c.fatherName && c.fatherName !== '-' ? c.fatherName : '-'}
                            </td>
                            <td className="px-1.5 py-1 border-r border-slate-300 font-medium truncate">
                              {wifiLocationCell}
                            </td>
                            <td className="px-1.5 py-1 border-r border-slate-300 font-bold tracking-tight truncate">
                              {c.mobile}
                            </td>
                            <td className="px-1 py-1 border-r border-slate-300 font-semibold truncate">
                              {c.packageSpeed}
                            </td>
                            <td className="px-1 py-1 border-r border-slate-300 text-right font-bold text-rose-700">
                              {c.previousDue > 0 ? `৳${c.previousDue}` : '-'}
                            </td>
                            <td className="px-1 py-1 border-r border-slate-300 text-right font-bold">
                              {c.status === 'active' ? (
                                `৳${netMonthly}`
                              ) : (
                                <span className="text-[10px] font-black text-rose-700">বন্ধ</span>
                              )}
                            </td>
                            <td className="px-1 py-1 border-r border-slate-300 text-right font-black bg-blue-50/70">
                              {c.paidUntilMonth && totalDue === 0 ? (
                                <span className="text-[9px] text-emerald-700">{c.paidUntilMonth}</span>
                              ) : (
                                `৳${billPlusPrev}`
                              )}
                            </td>
                            <td className="px-1 py-1 text-center font-black bg-emerald-50/40">
                              {renderPaidCell(c)}
                            </td>
                          </tr>
                        );
                      }

                      const dishRow = getDishPrintRowData(c);

                      return (
                        <tr
                          key={c.id}
                          className={`h-[22px] ${
                            dishRow.isOfflineClient
                              ? 'bg-rose-50/70'
                              : dishRow.isTwoPlus
                              ? 'bg-amber-50/70'
                              : item.sectionSerial % 2 === 1
                              ? 'bg-white'
                              : 'bg-[#f4f8ff]'
                          }`}
                        >
                          <td className="px-1 py-1 border-r border-slate-300 text-center font-bold">
                            {item.sectionSerial}
                          </td>
                          <td className="px-1 py-1 border-r border-slate-300 font-bold text-[#092b6b] truncate">
                            {cardOrId}
                          </td>
                          <td className="px-1.5 py-1 border-r border-slate-300 font-bold text-slate-950">
                            <div className="flex items-center gap-1 min-w-0">
                              <span className="truncate">{c.clientName}</span>
                              {dishRow.isOfflineClient && (
                                <span className="shrink-0 px-1 rounded bg-rose-600 text-white text-[8px] font-black leading-tight">
                                  OFF
                                </span>
                              )}
                              {dishRow.discountAmt > 0 && (
                                <span
                                  className="shrink-0 px-1 rounded bg-emerald-100 border border-emerald-400 text-emerald-900 text-[8px] font-black leading-tight"
                                  title={`ডিসকাউন্ট: ৳${dishRow.discountAmt}`}
                                >
                                  %-৳{dishRow.discountAmt}
                                </span>
                              )}
                              {dishRow.isTwoPlus && (
                                <span className="shrink-0 px-1 rounded bg-amber-500 text-slate-950 text-[8.5px] font-black leading-tight">
                                  ২+
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="px-1.5 py-1 border-r border-slate-300 font-medium truncate">
                            {c.fatherName && c.fatherName !== '-' ? c.fatherName : '-'}
                          </td>
                          <td className="px-1.5 py-1 border-r border-slate-300 font-bold tracking-tight truncate">
                            {c.mobile}
                          </td>
                          <td className="px-1 py-0.5 border-r border-slate-300 text-center font-bold leading-[1.12]">
                            {dishRow.isPaidThroughCurrentOrFuture ? (
                              <span className="text-slate-400">-</span>
                            ) : dishRow.dueAmount > 0 ? (
                              <div className="flex flex-col items-center justify-center">
                                <span className="text-rose-700 font-black">৳{dishRow.dueAmount}</span>
                                {dishRow.unpaidGapLabel && (
                                  <span className="text-[8.5px] font-bold text-rose-700 leading-none">
                                    {dishRow.unpaidGapLabel}
                                  </span>
                                )}
                              </div>
                            ) : dishRow.isPaidThroughPrevMonth ? (
                              <span className="text-[9px] font-extrabold text-emerald-700">
                                {dishRow.paidUntilLabel} পর্যন্ত Paid
                              </span>
                            ) : dishRow.unpaidGapLabel ? (
                              <span className="text-[8.5px] font-bold text-rose-700">
                                {dishRow.unpaidGapLabel}
                              </span>
                            ) : (
                              <span className="text-slate-400">-</span>
                            )}
                          </td>
                          <td className="px-1 py-1 border-r border-slate-300 text-right font-bold">
                            {dishRow.isOffMonth ? (
                              <span className="text-[9.5px] font-black text-slate-600">বন্ধ</span>
                            ) : (
                              `৳${dishRow.monthlyColumnAmount}`
                            )}
                          </td>
                          <td className="px-1 py-1 border-r border-slate-300 text-right font-black bg-blue-50/70">
                            {dishRow.isPaidThroughCurrentOrFuture ? (
                              <span className="text-emerald-700">৳0</span>
                            ) : dishRow.isOfflineClient ? (
                              dishRow.dueAmount > 0 ? (
                                `৳${dishRow.dueAmount}`
                              ) : (
                                <span className="text-slate-400">-</span>
                              )
                            ) : (
                              `৳${dishRow.totalForSheet}`
                            )}
                          </td>
                          <td
                            className={`px-1 py-0.5 border-r border-slate-300 text-center font-black leading-[1.08] whitespace-normal ${
                              dishRow.isPaidThroughCurrentOrFuture && dishRow.paidUntilLabel
                                ? 'bg-emerald-100/80 print-paid-cell'
                                : 'bg-emerald-50/20'
                            }`}
                          >
                            {dishRow.isPaidThroughCurrentOrFuture && dishRow.paidUntilLabel ? (
                              <span className="text-[8.5px] font-black text-emerald-900">
                                {dishRow.paidUntilLabel} পর্যন্ত Paid
                              </span>
                            ) : null}
                          </td>
                          <td className="px-1 py-0.5 text-center font-bold leading-[1.12] whitespace-normal">
                            {dishRow.noteText ? (
                              <span
                                className={`text-[8.5px] ${
                                  dishRow.isOfflineClient
                                    ? 'text-rose-700 font-bold'
                                    : 'text-slate-700'
                                }`}
                              >
                                {dishRow.noteText}
                              </span>
                            ) : null}
                          </td>
                        </tr>
                      );
                    })
                  ) : (
                    <tr>
                      <td colSpan={isWifi ? 11 : 10} className="py-10 text-center text-sm text-slate-500">
                        প্রিন্ট করার জন্য কোনো গ্রাহক পাওয়া যায়নি।
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {/* Footer Signatures */}
            <div className="print-footer mt-2.5 pt-1.5 border-t border-slate-300 grid grid-cols-3 gap-4 text-[11px] text-center">
              <div>
                <div className="border-t border-slate-400 pt-0.5 w-4/5 mx-auto font-bold text-slate-800">
                  {collectors[0]?.name || 'Sidul Barua'} ({collectors[0]?.id || 'C1'})
                </div>
              </div>
              <div>
                <div className="border-t border-slate-400 pt-0.5 w-4/5 mx-auto font-bold text-slate-800">
                  {collectors[1]?.name || 'Jabed Hossain'} ({collectors[1]?.id || 'C2'})
                </div>
              </div>
              <div>
                <div className="border-t border-slate-400 pt-0.5 w-4/5 mx-auto font-bold text-[#092b6b]">
                  Proprietor • MD. JABED Hossain (SCN)
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
