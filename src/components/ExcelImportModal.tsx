import React, { useState, useMemo } from 'react';
import * as XLSX from 'xlsx';
import { BusinessLine, Client, ClientStatus } from '../types/isp';
import { WIFI_PACKAGES, DISH_PACKAGES } from '../utils/storage';
import { formatClientAddress } from '../utils/institutionalBill';
import {
  FileSpreadsheet,
  Upload,
  Download,
  ClipboardPaste,
  Link2,
  X,
  CheckCircle2,
  AlertCircle,
  MapPin,
  Zap,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';

interface ExcelImportModalProps {
  businessLine: BusinessLine;
  existingClients: Client[];
  areas: string[];
  onImportClients: (
    newClients: Client[],
    discoveredAreas: string[],
    updatedExistingClients?: Client[]
  ) => void;
  onClose: () => void;
}

type FieldKey =
  | 'serial'
  | 'pppoeUsername'
  | 'clientName'
  | 'address'
  | 'area'
  | 'monthlyFee'
  | 'mobile'
  | 'fatherName'
  | 'connectionDate'
  | 'status'
  | 'packageSpeed'
  | 'previousDue'
  | 'ipAddress'
  | 'boxNo'
  | 'oltPort'
  | 'onuMac'
  | 'nidNumber';

const getFieldLabels = (isDish: boolean): { key: FieldKey; label: string; required?: boolean }[] => [
  { key: 'pppoeUsername', label: isDish ? 'কার্ড নং / STB ID *' : 'IP / PPPoE / STB *', required: true },
  { key: 'clientName', label: 'গ্রাহকের নাম (Name) *', required: true },
  { key: 'area', label: 'গ্রাম / এলাকা / পাহাড় (Area)' },
  { key: 'address', label: 'পাড়া / ঠিকানা (Para / Address)' },
  { key: 'monthlyFee', label: 'টাকা / মাসিক বিল (Monthly Fee)' },
  { key: 'mobile', label: 'মোবাইল নং (Mobile)' },
  { key: 'fatherName', label: 'পিতা/স্বামীর নাম (Father/Husband)' },
  { key: 'previousDue', label: 'পূর্বের বকেয়া (Previous Due)' },
  { key: 'status', label: isDish ? 'স্ট্যাটাস / মাস / লাইন কাটা' : 'স্ট্যাটাস (On/Off/Active)' },
  { key: 'serial', label: 'ক্রম / সিরিয়াল (Serial)' },
  { key: 'connectionDate', label: 'সংযোগ তারিখ (Connection Date)' },
  { key: 'packageSpeed', label: 'প্যাকেজ (Package)' },
  { key: 'ipAddress', label: 'আলাদা IP Address (ঐচ্ছিক)' },
  { key: 'boxNo', label: 'বক্স / সাব-জোন (Box No)' },
  { key: 'oltPort', label: 'OLT / PON পোর্ট (ঐচ্ছিক)' },
  { key: 'onuMac', label: 'ONU MAC আইডি (ঐচ্ছিক)' },
  { key: 'nidNumber', label: 'NID নম্বর (ঐচ্ছিক)' },
];

type PastePreset = 'ip_name_addr' | 'name_ip_addr' | 'name_phone_area_addr_fee';

const BN_DIGIT_MAP: Record<string, string> = {
  '০': '0',
  '১': '1',
  '২': '2',
  '৩': '3',
  '৪': '4',
  '৫': '5',
  '৬': '6',
  '৭': '7',
  '৮': '8',
  '৯': '9',
};

const BN_SHORT_MONTHS: { tokens: string[]; full: string }[] = [
  { tokens: ['জানু', 'jan'], full: 'জানুয়ারি' },
  { tokens: ['ফেব্রু', 'feb'], full: 'ফেব্রুয়ারি' },
  { tokens: ['মার্চ', 'mar'], full: 'মার্চ' },
  { tokens: ['এপ্রি', 'apr'], full: 'এপ্রিল' },
  { tokens: ['মে', 'may'], full: 'মে' },
  { tokens: ['জুন', 'jun'], full: 'জুন' },
  { tokens: ['জুলা', 'jul'], full: 'জুলাই' },
  { tokens: ['আগস্ট', 'আগষ্ট', 'aug'], full: 'আগস্ট' },
  { tokens: ['সেপ্টে', 'sep'], full: 'সেপ্টেম্বর' },
  { tokens: ['অক্টো', 'oct'], full: 'অক্টোবর' },
  { tokens: ['নভে', 'nov'], full: 'নভেম্বর' },
  { tokens: ['ডিসে', 'dec'], full: 'ডিসেম্বর' },
];

const TO_BN_DIGIT = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];

function enToBnDigits(input: string | number): string {
  return String(input).replace(/[0-9]/g, (d) => TO_BN_DIGIT[Number(d)] ?? d);
}

function bnToEnDigits(input: string): string {
  return String(input || '').replace(/[০-৯]/g, (ch) => BN_DIGIT_MAP[ch] ?? ch);
}

function looksLikeMonthOrStatusText(raw: string): boolean {
  const lower = String(raw || '').trim().toLowerCase();
  if (!lower) return false;
  if (
    lower.includes('লাইন') ||
    lower.includes('কাটা') ||
    lower.includes('বন্ধ') ||
    lower.includes('off') ||
    lower.includes('cut')
  ) {
    return true;
  }
  return BN_SHORT_MONTHS.some((m) => m.tokens.some((t) => lower.includes(t)));
}

function parseBanglaShortMonth(raw: string): string | null {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return null;
  const lower = trimmed.toLowerCase();
  const matchedMonth = BN_SHORT_MONTHS.find((m) => m.tokens.some((t) => lower.includes(t)));
  if (!matchedMonth) return null;

  const en = bnToEnDigits(trimmed);
  const yearMatch4 = en.match(/\b(20\d{2})\b/);
  const yearMatch2 = en.match(/['’\-\s]?(\d{2})\b/);
  const yearNum = yearMatch4
    ? yearMatch4[1]
    : yearMatch2
    ? `20${yearMatch2[1]}`
    : '2026';
  return `${matchedMonth.full} ${enToBnDigits(yearNum)}`;
}

function parseNumericAmount(raw: string): number {
  const trimmed = String(raw || '').trim();
  if (!trimmed || looksLikeMonthOrStatusText(trimmed)) return NaN;
  const converted = bnToEnDigits(trimmed).replace(/,/g, '').replace(/[^0-9.]/g, '');
  if (!converted) return NaN;
  const num = Number(converted);
  return Number.isFinite(num) ? num : NaN;
}

function normalizePhoneText(raw: string): string {
  const cleaned = bnToEnDigits(raw).trim();
  if (!cleaned || cleaned === '-') return '';
  const digits = cleaned.replace(/[^0-9+]/g, '');
  // Restore leading 0 if Excel stripped it from a 10-digit BD mobile (e.g. 1815528967 -> 01815528967)
  if (/^1[3-9]\d{8}$/.test(digits)) {
    return `0${digits}`;
  }
  return digits || cleaned;
}

function normalizeConnectionDate(raw: string, fallbackToday: string): string {
  const trimmed = bnToEnDigits(raw).trim();
  if (!trimmed) return fallbackToday;

  // Handle pure Excel serial number (if raw numeric string slipped through)
  if (/^\d{5}(\.\d+)?$/.test(trimmed)) {
    const serial = Number(trimmed);
    if (serial > 25000 && serial < 70000) {
      const utcMs = Math.round((serial - 25569) * 86400 * 1000);
      return new Date(utcMs).toISOString().slice(0, 10);
    }
  }

  if (/^\d{4}-\d{1,2}-\d{1,2}$/.test(trimmed)) {
    const [y, m, d] = trimmed.split('-');
    return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
  }

  // DD/MM/YYYY or DD-MM-YYYY
  const dmyMatch = trimmed.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})$/);
  if (dmyMatch) {
    const p1 = Number(dmyMatch[1]);
    const p2 = Number(dmyMatch[2]);
    let yr = Number(dmyMatch[3]);
    if (yr < 100) yr += 2000;
    const day = p2 > 12 ? p2 : p1;
    const month = p2 > 12 ? p1 : p2;
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return `${yr}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    }
  }

  const parsed = new Date(trimmed);
  if (!isNaN(parsed.getTime())) {
    return parsed.toISOString().slice(0, 10);
  }
  return trimmed;
}

function normalizeHeader(h: string): string {
  return String(h || '')
    .trim()
    .toLowerCase()
    .replace(/[\s_./:'’\-]+/g, '');
}

function isMonthColumnHeader(rawHeader: string): boolean {
  const n = normalizeHeader(rawHeader);
  if (!n) return false;
  return BN_SHORT_MONTHS.some((m) => m.tokens.some((t) => n.includes(t)));
}

function autoDetectMapping(headers: string[]): Record<FieldKey, string> {
  const mapping: Record<FieldKey, string> = {
    serial: '',
    pppoeUsername: '',
    clientName: '',
    address: '',
    area: '',
    monthlyFee: '',
    mobile: '',
    fatherName: '',
    connectionDate: '',
    status: '',
    packageSpeed: '',
    previousDue: '',
    ipAddress: '',
    boxNo: '',
    oltPort: '',
    onuMac: '',
    nidNumber: '',
  };

  headers.forEach((raw) => {
    const n = normalizeHeader(raw);
    if (!n) return;

    if (
      !mapping.serial &&
      (n === 'ক্রম' || n === 'ক্রমিক' || n === 'ক্রমিকনং' || n === 'sl' || n === 'serial' || n === 'no')
    ) {
      mapping.serial = raw;
    } else if (
      !mapping.status &&
      (n === 'status' || n.includes('status') || n.includes('অবস্থা') || n === 'state')
    ) {
      mapping.status = raw;
    } else if (
      !mapping.connectionDate &&
      (n.includes('conetion') ||
        n.includes('conection') ||
        n.includes('connectiondate') ||
        n.includes('connectdate') ||
        n.includes('সংযোগতারিখ') ||
        n === 'date' ||
        n === 'তারিখ')
    ) {
      mapping.connectionDate = raw;
    } else if (
      !mapping.pppoeUsername &&
      (n.includes('কার্ড') ||
        n.includes('কাড') ||
        n.includes('cardno') ||
        n === 'card' ||
        n.includes('ippppoe') ||
        n.includes('pppoeip') ||
        n.includes('pppoe') ||
        n === 'ip' ||
        n.includes('clientip') ||
        n.includes('username') ||
        n.includes('userid') ||
        n === 'user' ||
        n.includes('stb'))
    ) {
      mapping.pppoeUsername = raw;
    } else if (
      !mapping.clientName &&
      (n.includes('clientname') ||
        n === 'name' ||
        n.includes('গ্রাহকেরনাম') ||
        n.includes('গ্রাহকনাম') ||
        n === 'নাম' ||
        n.includes('fullname'))
    ) {
      mapping.clientName = raw;
    } else if (
      !mapping.fatherName &&
      (n.includes('father') || n.includes('পিতা') || n.includes('স্বামী') || n.includes('husband'))
    ) {
      mapping.fatherName = raw;
    } else if (
      !mapping.area &&
      (n === 'area' ||
        n === 'গ্রাম' ||
        n.includes('গ্রাম') ||
        n.includes('village') ||
        n.includes('zone') ||
        n.includes('এলাকা') ||
        n.includes('পাহাড়') ||
        n.includes('পাহাড়') ||
        n.includes('areaname'))
    ) {
      mapping.area = raw;
    } else if (
      !mapping.address &&
      (n.includes('address') ||
        n === 'পাড়া' ||
        n === 'পাড়া' ||
        n.includes('পাড়া') ||
        n.includes('পাড়া') ||
        n.includes('para') ||
        n.includes('ঠিকানা') ||
        n.includes('location') ||
        n.includes('addr'))
    ) {
      mapping.address = raw;
    } else if (
      !mapping.mobile &&
      (n.includes('mobile') ||
        n.includes('phone') ||
        n.includes('contact') ||
        n.includes('cell') ||
        n.includes('মোবাইল') ||
        n.includes('ফোন'))
    ) {
      mapping.mobile = raw;
    } else if (
      !mapping.monthlyFee &&
      (n.includes('monthlyfee') ||
        n === 'fee' ||
        n.includes('bill') ||
        n.includes('মাসিক') ||
        n.includes('টাকা') ||
        n.includes('বিল') ||
        n.includes('amount') ||
        n.includes('ফি') ||
        n === 'tk' ||
        n === 'taka')
    ) {
      mapping.monthlyFee = raw;
    } else if (
      !mapping.packageSpeed &&
      (n.includes('package') || n.includes('speed') || n.includes('প্যাকেজ') || n.includes('mbps'))
    ) {
      mapping.packageSpeed = raw;
    } else if (
      !mapping.previousDue &&
      (n.includes('পূর্বেরবকেয়া') ||
        n.includes('পূর্বেরবকেয়া') ||
        n.includes('পূর্ববকেয়া') ||
        n.includes('পূর্ববকেয়া') ||
        n.includes('previousdue') ||
        n.includes('arrears'))
    ) {
      mapping.previousDue = raw;
    } else if (!mapping.boxNo && (n.includes('box') || n.includes('বক্স') || n.includes('tj'))) {
      mapping.boxNo = raw;
    } else if (!mapping.oltPort && (n.includes('olt') || n.includes('pon'))) {
      mapping.oltPort = raw;
    } else if (!mapping.onuMac && (n.includes('mac') || n.includes('onu'))) {
      mapping.onuMac = raw;
    } else if (!mapping.ipAddress && (n.includes('ipaddress') || n.includes('node'))) {
      mapping.ipAddress = raw;
    } else if (!mapping.nidNumber && (n.includes('nid') || n.includes('national'))) {
      mapping.nidNumber = raw;
    }
  });

  // Secondary match: plain "বকেয়া" / "due" for previousDue if explicit "পূর্বের বকেয়া" wasn't present
  if (!mapping.previousDue) {
    const dueCol = headers.find((raw) => {
      const n = normalizeHeader(raw);
      return n === 'বকেয়া' || n === 'বকেয়া' || n === 'due' || n.includes('due');
    });
    if (dueCol) mapping.previousDue = dueCol;
  }

  // Dish monthly status/month column (e.g. "আগস্ট'২৬") if explicit status column wasn't present
  if (!mapping.status) {
    const monthCol = headers.find((raw) => isMonthColumnHeader(raw));
    if (monthCol) mapping.status = monthCol;
  }

  // Fallback for simple 3-column sheet without recognized headers
  if (!mapping.pppoeUsername && !mapping.clientName && headers.length >= 2) {
    mapping.pppoeUsername = headers[0];
    mapping.clientName = headers[1];
    if (headers[2]) mapping.address = headers[2];
  }

  return mapping;
}

function matchPackageFromText(text: string, isDish: boolean): { name: string; fee: number } | null {
  const clean = bnToEnDigits(text).trim().toLowerCase();
  if (!clean) return null;
  if (!isDish) {
    if (clean.includes('100')) return { name: '100 Mbps', fee: 1000 };
    if (clean.includes('80')) return { name: '80 Mbps', fee: 800 };
    if (clean.includes('50')) return { name: '50 Mbps', fee: 700 };
    if (clean.includes('20')) return { name: '20 Mbps', fee: 500 };
  } else {
    if (clean.includes('200') || clean.includes('standard') || clean.includes('ডিশ') || clean.includes('dish')) {
      return { name: DISH_PACKAGES[0].name, fee: 200 };
    }
    return { name: DISH_PACKAGES[0].name, fee: 200 };
  }
  return null;
}

function matchPackageFromFee(fee: number, isDish: boolean): string | null {
  const presets = isDish ? DISH_PACKAGES : WIFI_PACKAGES;
  const exact = presets.find((p) => p.fee === fee);
  if (exact) return exact.name;
  return null;
}

function extractGoogleSheetCsvUrl(rawUrl: string): string | null {
  const url = rawUrl.trim();
  if (!url) return null;
  const match = url.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (!match) return null;
  const sheetId = match[1];
  const gidMatch = url.match(/[#&?]gid=([0-9]+)/);
  const gid = gidMatch ? gidMatch[1] : '0';
  return `https://docs.google.com/spreadsheets/d/${sheetId}/export?format=csv&gid=${gid}`;
}

function scoreHeaderRow(cells: string[]): number {
  const joined = cells.map(normalizeHeader).join(' ');
  const keywords = [
    'status',
    'conetion',
    'connection',
    'ip',
    'pppoe',
    'ক্রম',
    'কার্ড',
    'কাড',
    'নাম',
    'গ্রাহকেরনাম',
    'পিতারনাম',
    'পিতা',
    'স্বামী',
    'গ্রাম',
    'পাড়া',
    'পাড়া',
    'মোবাইল',
    'টাকা',
    'বকেয়া',
    'বকেয়া',
    'সর্বমোট',
    'আদায়',
    'আদায়',
    'name',
    'address',
    'mobile',
    'area',
    'fee',
  ];
  return keywords.reduce((score, kw) => (joined.includes(kw) ? score + 1 : score), 0);
}

function isSummaryOrTotalText(text: string): boolean {
  const clean = normalizeHeader(text);
  return (
    clean === 'মোট' ||
    clean === 'সর্বমোট' ||
    clean === 'total' ||
    clean === 'grandtotal' ||
    clean.startsWith('মোট=') ||
    clean.startsWith('total=')
  );
}

function detectSectionAreaRow(
  cells: string[],
  headers: string[],
  detectedMapping: Record<FieldKey, string>
): { isSection: boolean; isSkipSummary: boolean; areaName: string } {
  const nonEmpty = cells.map((c, idx) => ({ text: c.trim(), idx })).filter((x) => x.text !== '');
  if (nonEmpty.length === 0) return { isSection: false, isSkipSummary: true, areaName: '' };

  if (nonEmpty.some((x) => isSummaryOrTotalText(x.text))) {
    return { isSection: false, isSkipSummary: true, areaName: '' };
  }

  // If 1 or 2 cells are filled, check that Card No, Father Name, Mobile, Serial are all empty
  if (nonEmpty.length <= 2) {
    const getCell = (key: FieldKey) => {
      const h = detectedMapping[key];
      if (!h) return '';
      const i = headers.indexOf(h);
      return i >= 0 ? (cells[i] || '').trim() : '';
    };

    const cardVal = getCell('pppoeUsername');
    const fatherVal = getCell('fatherName');
    const mobileVal = getCell('mobile');
    const serialVal = getCell('serial');
    const candidateText = getCell('clientName') || nonEmpty[0].text;

    const candidateDigits = bnToEnDigits(candidateText).replace(/[^0-9]/g, '');
    const looksLikePhone = candidateDigits.length >= 10;

    if (!cardVal && !fatherVal && !mobileVal && !serialVal && !looksLikePhone && candidateText.length >= 2) {
      return { isSection: true, isSkipSummary: false, areaName: candidateText };
    }
  }

  return { isSection: false, isSkipSummary: false, areaName: '' };
}

function buildCardMatchKeys(raw: string): string[] {
  const clean = bnToEnDigits(raw).trim().toLowerCase();
  if (!clean) return [];
  const keys = [clean];
  if (/^\d+$/.test(clean)) {
    keys.push(String(Number(clean)));
  }
  return keys;
}

const SECTION_AREA_KEY = '__sectionArea';
const ALL_ROW_TEXT_KEY = '__allRowText';

export const ExcelImportModal: React.FC<ExcelImportModalProps> = ({
  businessLine,
  existingClients,
  areas,
  onImportClients,
  onClose,
}) => {
  const isDish = businessLine === 'dish';
  const packagePresets = isDish ? DISH_PACKAGES : WIFI_PACKAGES;
  const fieldLabels = useMemo(() => getFieldLabels(isDish), [isDish]);

  const [inputMode, setInputMode] = useState<'file' | 'paste' | 'gsheet'>('file');
  const [pastePreset, setPastePreset] = useState<PastePreset>('ip_name_addr');
  const [pasteText, setPasteText] = useState<string>('');
  const [sheetUrl, setSheetUrl] = useState<string>('');
  const [isFetchingSheet, setIsFetchingSheet] = useState(false);
  const [fileName, setFileName] = useState<string>('');

  const [workbookRef, setWorkbookRef] = useState<XLSX.WorkBook | null>(null);
  const [sheetNames, setSheetNames] = useState<string[]>([]);
  const [selectedSheetName, setSelectedSheetName] = useState<string>('');
  const [duplicateMode, setDuplicateMode] = useState<'update' | 'skip' | 'allow'>(
    existingClients.length > 0 ? 'update' : 'skip'
  );

  const [rawHeaders, setRawHeaders] = useState<string[]>([]);
  const [rawRows, setRawRows] = useState<Record<string, string>[]>([]);
  const [looksLikeDishSheet, setLooksLikeDishSheet] = useState<boolean>(false);
  const [mapping, setMapping] = useState<Record<FieldKey, string>>({
    serial: '',
    pppoeUsername: '',
    clientName: '',
    address: '',
    area: '',
    monthlyFee: '',
    mobile: '',
    fatherName: '',
    connectionDate: '',
    status: '',
    packageSpeed: '',
    previousDue: '',
    ipAddress: '',
    boxNo: '',
    oltPort: '',
    onuMac: '',
    nidNumber: '',
  });

  const [defaultArea, setDefaultArea] = useState<string>(areas[0] || 'শিলক বাজার');
  const [defaultPackage, setDefaultPackage] = useState<string>(packagePresets[0].name);
  const [defaultFee, setDefaultFee] = useState<number>(packagePresets[0].fee);
  const [errorMsg, setErrorMsg] = useState<string>('');

  const processMatrixRows = (nonEmptyRows: string[][], label: string) => {
    if (nonEmptyRows.length < 2) {
      setErrorMsg(`${label}-এ পর্যাপ্ত সারি পাওয়া যায়নি। প্রথম সারিতে হেডার ও নিচে ডেটা রাখুন।`);
      setRawHeaders([]);
      setRawRows([]);
      setLooksLikeDishSheet(false);
      return;
    }

    // Scan top 10 rows to pick the row that best matches column headers
    let headerIdx = 0;
    let bestScore = -1;
    const scanLimit = Math.min(10, nonEmptyRows.length - 1);
    for (let i = 0; i < scanLimit; i++) {
      const score = scoreHeaderRow(nonEmptyRows[i]);
      if (score > bestScore) {
        bestScore = score;
        headerIdx = i;
      }
    }

    const rawHeaderCells = nonEmptyRows[headerIdx];
    const usedHeaderNames = new Map<string, number>();
    const headers: string[] = rawHeaderCells.map((cell, idx) => {
      const base = cell || `Column ${idx + 1}`;
      const count = usedHeaderNames.get(base) || 0;
      usedHeaderNames.set(base, count + 1);
      return count > 0 ? `${base} (${count + 1})` : base;
    });

    const detected = autoDetectMapping(headers);
    const dataRows = nonEmptyRows.slice(headerIdx + 1);

    const topBannerText = nonEmptyRows
      .slice(0, headerIdx + 1)
      .flat()
      .join(' ')
      .toLowerCase();
    const bodySampleText = dataRows
      .slice(0, 30)
      .flat()
      .join(' ')
      .toLowerCase();
    const dishHint =
      topBannerText.includes('ক্যাবল') ||
      topBannerText.includes('ডিশ') ||
      topBannerText.includes('কার্ড') ||
      topBannerText.includes('কাড') ||
      bodySampleText.includes('লাইন কাটা');
    setLooksLikeDishSheet(dishHint);

    let currentSectionArea = '';
    const stringRows: Record<string, string>[] = [];

    for (const cells of dataRows) {
      if (!cells.some((c) => c !== '')) continue;

      const secCheck = detectSectionAreaRow(cells, headers, detected);
      if (secCheck.isSkipSummary) continue;
      if (secCheck.isSection) {
        currentSectionArea = secCheck.areaName;
        continue;
      }

      const obj: Record<string, string> = {};
      headers.forEach((h, idx) => {
        obj[h] = String(cells[idx] ?? '').trim();
      });
      if (currentSectionArea) {
        obj[SECTION_AREA_KEY] = currentSectionArea;
      }
      obj[ALL_ROW_TEXT_KEY] = cells.filter(Boolean).join(' | ');
      stringRows.push(obj);
    }

    if (stringRows.length === 0) {
      setErrorMsg(`${label}-এ হেডারের নিচে কোনো গ্রাহকের ডেটা পাওয়া যায়নি।`);
      setRawHeaders([]);
      setRawRows([]);
      return;
    }

    setErrorMsg('');
    setRawHeaders(headers);
    setRawRows(stringRows);
    setMapping(detected);
  };

  const parseWorksheet = (sheet: XLSX.WorkSheet, label: string) => {
    const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
      header: 1,
      defval: '',
      raw: false,
    });

    const nonEmptyRows = matrix
      .map((row) => (Array.isArray(row) ? row.map((cell) => String(cell ?? '').trim()) : []))
      .filter((row) => row.some((cell) => cell !== ''));

    processMatrixRows(nonEmptyRows, label);
  };

  const loadWorkbookBuffer = (buf: ArrayBuffer, label: string) => {
    const workbook = XLSX.read(buf, { type: 'array', cellDates: false });
    const names = workbook.SheetNames || [];
    if (names.length === 0) {
      setErrorMsg(`${label}-এ কোনো শিটের পাতা পাওয়া যায়নি।`);
      return;
    }
    setWorkbookRef(workbook);
    setSheetNames(names);
    setSelectedSheetName(names[0]);
    parseWorksheet(workbook.Sheets[names[0]], label);
  };

  const handleSelectSheetTab = (name: string) => {
    setSelectedSheetName(name);
    if (workbookRef && workbookRef.Sheets[name]) {
      parseWorksheet(workbookRef.Sheets[name], `শিট (${name})`);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setErrorMsg('');
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);

    try {
      const buf = await file.arrayBuffer();
      loadWorkbookBuffer(buf, 'Excel ফাইল');
    } catch (err) {
      setErrorMsg(
        `ফাইল পড়া যায়নি: ${err instanceof Error ? err.message : 'সঠিক .xlsx, .xls বা .csv ফাইল দিন'}`
      );
    }
  };

  const handleFetchGoogleSheet = async () => {
    setErrorMsg('');
    const csvUrl = extractGoogleSheetCsvUrl(sheetUrl);
    if (!csvUrl) {
      setErrorMsg('সঠিক Google Sheet URL দিন (যেমন: https://docs.google.com/spreadsheets/d/...)');
      return;
    }

    setIsFetchingSheet(true);
    try {
      const res = await fetch(csvUrl);
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const text = await res.text();
      if (text.trim().startsWith('<!DOCTYPE html') || text.includes('ServiceLogin')) {
        setErrorMsg(
          'এই Google Sheet-টি Private! Sheet-এর Share → "Anyone with the link (Viewer)" চালু করুন অথবা Excel ফাইল (.xlsx) / কপি-পেস্ট ট্যাব ব্যবহার করুন।'
        );
        return;
      }
      const buf = new TextEncoder().encode(text).buffer;
      loadWorkbookBuffer(buf, 'Google Sheet');
    } catch {
      setErrorMsg(
        'Google Sheet সরাসরি লোড করা যায়নি (Private বা CORS ব্লক)। আপনার Excel/Sheet থেকে কপি করে "কপি-পেস্ট" ট্যাবে পেস্ট করুন অথবা .xlsx ফাইল আপলোড করুন!'
      );
    } finally {
      setIsFetchingSheet(false);
    }
  };

  const handleParsePaste = () => {
    setErrorMsg('');
    setWorkbookRef(null);
    setSheetNames([]);
    const lines = pasteText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);

    if (lines.length === 0) {
      setErrorMsg('আগে Google Sheet বা Excel থেকে সারিগুলো কপি করে এখানে পেস্ট করুন।');
      return;
    }

    const sep = lines[0].includes('\t') ? '\t' : ',';
    const matrix = lines.map((line) => line.split(sep).map((cell) => cell.trim()));

    const topScore = matrix.slice(0, Math.min(5, matrix.length)).some((row) => scoreHeaderRow(row) >= 2);
    if (topScore) {
      processMatrixRows(matrix, 'পেস্ট করা ডেটা');
      return;
    }

    let headers: string[];
    if (pastePreset === 'ip_name_addr') {
      headers = matrix[0].map((_, idx) =>
        idx === 0
          ? isDish
            ? 'কার্ড নং'
            : 'IP/PPPoE'
          : idx === 1
          ? 'Name'
          : idx === 2
          ? 'Address'
          : idx === 3
          ? 'Package'
          : idx === 4
          ? 'Mobile'
          : `Column ${idx + 1}`
      );
    } else if (pastePreset === 'name_ip_addr') {
      headers = matrix[0].map((_, idx) =>
        idx === 0
          ? 'Name'
          : idx === 1
          ? isDish
            ? 'কার্ড নং'
            : 'IP/PPPoE'
          : idx === 2
          ? 'Address'
          : idx === 3
          ? 'Package'
          : idx === 4
          ? 'Mobile'
          : `Column ${idx + 1}`
      );
    } else {
      headers = matrix[0].map((_, idx) =>
        idx === 0
          ? 'Name'
          : idx === 1
          ? 'Mobile'
          : idx === 2
          ? 'Area'
          : idx === 3
          ? 'Address'
          : idx === 4
          ? 'Monthly Fee'
          : `Column ${idx + 1}`
      );
    }

    const detected = autoDetectMapping(headers);
    const stringRows = matrix.map((cells) => {
      const obj: Record<string, string> = {};
      headers.forEach((h, idx) => {
        obj[h] = String(cells[idx] ?? '').trim();
      });
      obj[ALL_ROW_TEXT_KEY] = cells.filter(Boolean).join(' | ');
      return obj;
    });

    setRawHeaders(headers);
    setRawRows(stringRows);
    setMapping(detected);
  };

  const handleDownloadSampleXlsx = () => {
    const sampleRows = isDish
      ? [
          {
            ক্রম: 1,
            'কার্ড নং': '001',
            নাম: 'মোঃ নাজিম',
            'পিতা/স্বামীর নাম': 'রাজা মিয়া',
            'মোবাইল নং': '01713376653',
            'পূর্বের বকেয়া': '',
            "আগস্ট'২৬": "জুন'২৬",
            টাকা: 200,
          },
          {
            ক্রম: 4,
            'কার্ড নং': '003',
            নাম: 'মোঃ নাসির',
            'পিতা/স্বামীর নাম': 'আলম শাহ',
            'মোবাইল নং': '01811589395',
            'পূর্বের বকেয়া': 'লাইন কাটা',
            "আগস্ট'২৬": '',
            টাকা: 200,
          },
        ]
      : [
          {
            status: 'On',
            'Conetion Date': '2026-11-01',
            IP: 'sb-sahid',
            'গ্রাহকের নাম': 'শহিদুল হাসান চৌ',
            'পিতার নাম': 'আহমদ হোসেন চৌ',
            গ্রাম: 'মিনাগাজির টিলা',
            পাড়া: 'হামিদ শরিফ মিয়ার বাড়ি',
            'মোবাইল নং': '01815000001',
            টাকা: 700,
          },
          {
            status: 'On',
            'Conetion Date': '2026-11-01',
            IP: 'sb-towhid',
            'গ্রাহকের নাম': 'নাজমুল হাসান নান্তু',
            'পিতার নাম': 'আহমদ হোসেন চৌ',
            গ্রাম: 'মিনাগাজির টিলা',
            পাড়া: 'হামিদ শরিফ মিয়ার বাড়ি',
            'মোবাইল নং': '01815000002',
            টাকা: 700,
          },
        ];

    const worksheet = XLSX.utils.json_to_sheet(sampleRows);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Clients');
    XLSX.writeFile(workbook, `SCN_${isDish ? 'Dish' : 'WiFi'}_Excel_Template.xlsx`);
  };

  const { parsedClients, updatedExistingClients, duplicateSkippedCount } = useMemo<{
    parsedClients: Client[];
    updatedExistingClients: Client[];
    duplicateSkippedCount: number;
  }>(() => {
    if (rawRows.length === 0) {
      return { parsedClients: [], updatedExistingClients: [], duplicateSkippedCount: 0 };
    }

    const maxSerial = existingClients.reduce((m, c) => Math.max(m, c.serial || 0), 0);
    const prefix = isDish ? 'DISH' : 'SCN';
    const today = new Date().toISOString().slice(0, 10);

    const existingByCardKey = new Map<string, Client>();
    existingClients.forEach((c) => {
      const keys = isDish
        ? buildCardMatchKeys(c.pppoeUsername || '')
        : [(c.pppoeUsername || '').trim().toLowerCase()].filter(Boolean);
      keys.forEach((k) => {
        if (!existingByCardKey.has(k)) existingByCardKey.set(k, c);
      });
    });

    const seenBatchKeys = new Set<string>();
    const newClientsList: Client[] = [];
    const updatesMap = new Map<string, Client>();
    let skippedDupes = 0;

    rawRows.forEach((row) => {
      const rawPppoe = mapping.pppoeUsername ? (row[mapping.pppoeUsername] || '').trim() : '';
      const name = mapping.clientName ? (row[mapping.clientName] || '').trim() : '';
      const addr = mapping.address ? (row[mapping.address] || '').trim() : '';
      if (!name && !rawPppoe) return;

      const normalizedPppoe = bnToEnDigits(rawPppoe).trim();
      const matchKeys = isDish
        ? buildCardMatchKeys(normalizedPppoe)
        : [normalizedPppoe.toLowerCase()].filter(Boolean);

      const primaryKey = matchKeys[0] || '';
      if (primaryKey && seenBatchKeys.has(primaryKey)) {
        skippedDupes++;
        return;
      }

      const matchedExisting = matchKeys.map((k) => existingByCardKey.get(k)).find(Boolean);
      if (matchedExisting && duplicateMode === 'skip') {
        skippedDupes++;
        return;
      }

      if (primaryKey) {
        seenBatchKeys.add(primaryKey);
      }

      const idx = newClientsList.length;
      const rawSerial = mapping.serial ? parseNumericAmount(row[mapping.serial] || '') : NaN;
      const serial = !isNaN(rawSerial) && rawSerial > 0 ? Math.round(rawSerial) : maxSerial + idx + 1;
      const numStr = String(existingClients.length + idx + 1).padStart(4, '0');
      const explicitArea = mapping.area ? (row[mapping.area] || '').trim() : '';
      const sectionArea = (row[SECTION_AREA_KEY] || '').trim();
      const clientArea = explicitArea || sectionArea || defaultArea;

      const rawPkg = mapping.packageSpeed ? (row[mapping.packageSpeed] || '').trim() : '';
      const matchedPkg = rawPkg ? matchPackageFromText(rawPkg, isDish) : null;

      const rawFee = mapping.monthlyFee ? parseNumericAmount(row[mapping.monthlyFee] || '') : NaN;
      const fee = !isNaN(rawFee) && rawFee > 0 ? rawFee : matchedPkg?.fee || defaultFee;

      const inferredPkgFromFee = !rawPkg ? matchPackageFromFee(fee, isDish) : null;
      const packageSpeed = matchedPkg?.name || rawPkg || inferredPkgFromFee || defaultPackage;

      const rawDue = mapping.previousDue ? parseNumericAmount(row[mapping.previousDue] || '') : 0;
      const prevDue = !isNaN(rawDue) ? rawDue : 0;

      const rawStatusCell = mapping.status ? (row[mapping.status] || '').trim() : '';
      const allRowText = (row[ALL_ROW_TEXT_KEY] || '').toLowerCase();
      const combinedStatusSearch = `${rawStatusCell} ${allRowText}`.toLowerCase();

      const status: ClientStatus =
        combinedStatusSearch.includes('suspend') || combinedStatusSearch.includes('স্থগিত')
          ? 'suspended'
          : combinedStatusSearch.includes('লাইন কাটা') ||
            combinedStatusSearch.includes('লাইনকাটা') ||
            combinedStatusSearch.includes('ডিসকানেক্ট') ||
            rawStatusCell.trim().toLowerCase() === 'off' ||
            rawStatusCell.toLowerCase().includes('inactive') ||
            rawStatusCell.includes('বন্ধ') ||
            rawStatusCell.includes('কাটা') ||
            rawStatusCell.trim().toLowerCase() === 'no'
          ? 'inactive'
          : 'active';

      const parsedShortMonth = rawStatusCell ? parseBanglaShortMonth(rawStatusCell) : null;
      const inactiveReason =
        status !== 'active'
          ? combinedStatusSearch.includes('লাইন কাটা') || combinedStatusSearch.includes('লাইনকাটা')
            ? 'বকেয়া কারণে লাইন কাটা'
            : rawStatusCell && !['off', 'no', 'inactive', 'suspend', 'suspended'].includes(rawStatusCell.trim().toLowerCase())
            ? rawStatusCell
            : 'সাময়িক বন্ধ'
          : undefined;
      const noteDetail = parsedShortMonth
        ? `Excel স্ট্যাটাস/মাস: ${parsedShortMonth}`
        : 'Excel / Google Sheet থেকে ইমপোর্ট করা হয়েছে';

      const pppoe = rawPppoe || `${isDish ? 'STB' : 'user'}-${serial}`;
      const explicitIp = mapping.ipAddress ? (row[mapping.ipAddress] || '').trim() : '';
      const resolvedIp =
        explicitIp || (/^\d{1,3}(\.\d{1,3}){3}/.test(pppoe) ? pppoe : isDish ? 'NODE-01' : pppoe);

      const resolvedConnDate = mapping.connectionDate
        ? normalizeConnectionDate(row[mapping.connectionDate] || '', today)
        : today;

      const resolvedMobile = mapping.mobile ? normalizePhoneText(row[mapping.mobile] || '') || '-' : '-';
      const resolvedFather = (mapping.fatherName ? (row[mapping.fatherName] || '').trim() : '') || '-';
      const resolvedBox = mapping.boxNo ? (row[mapping.boxNo] || '').trim() : '';
      const resolvedAreaForUpdate =
        explicitArea || sectionArea ? clientArea : matchedExisting?.area || clientArea;
      const resolvedAddress = formatClientAddress({
        area: clientArea,
        subArea: resolvedBox || matchedExisting?.subArea,
        boxNo: resolvedBox || matchedExisting?.boxNo,
        address: addr,
      });

      if (matchedExisting && duplicateMode === 'update') {
        const nextFee = !isNaN(rawFee) && rawFee > 0 ? rawFee : matchedExisting.monthlyFee;
        const effectiveFee =
          status === 'active'
            ? Math.max(0, nextFee - Math.min(matchedExisting.monthlyDiscount || 0, nextFee))
            : 0;
        updatesMap.set(matchedExisting.id, {
          ...matchedExisting,
          serial: !isNaN(rawSerial) && rawSerial > 0 ? serial : matchedExisting.serial,
          status,
          inactiveReason: status === 'active' ? undefined : inactiveReason || matchedExisting.inactiveReason,
          clientName: name || matchedExisting.clientName,
          fatherName: resolvedFather !== '-' ? resolvedFather : matchedExisting.fatherName,
          mobile: resolvedMobile !== '-' ? resolvedMobile : matchedExisting.mobile,
          area: resolvedAreaForUpdate,
          address: formatClientAddress({
            area: resolvedAreaForUpdate,
            subArea: resolvedBox || matchedExisting.subArea,
            boxNo: resolvedBox || matchedExisting.boxNo,
            address: addr || matchedExisting.address,
          }),
          monthlyFee: nextFee,
          currentMonthBill: effectiveFee,
          previousDue: mapping.previousDue && !isNaN(rawDue) && rawDue > 0 ? rawDue : matchedExisting.previousDue,
          kyc: {
            ...matchedExisting.kyc,
            notes: parsedShortMonth ? noteDetail : matchedExisting.kyc?.notes || noteDetail,
          },
          updatedAt: Date.now(),
        });
        return;
      }

      newClientsList.push({
        id: `${prefix}-${numStr}`,
        serial,
        businessLine,
        status,
        inactiveReason,
        connectionDate: resolvedConnDate,
        ipAddress: resolvedIp,
        pppoeUsername: pppoe,
        clientName: name || pppoe,
        fatherName: resolvedFather,
        address: resolvedAddress,
        area: clientArea,
        boxNo: mapping.boxNo ? (row[mapping.boxNo] || '').trim() : '',
        oltPort: mapping.oltPort ? (row[mapping.oltPort] || '').trim() : undefined,
        onuMac: mapping.onuMac ? (row[mapping.onuMac] || '').trim().toUpperCase() : undefined,
        mobile: resolvedMobile,
        packageSpeed,
        monthlyFee: fee,
        previousDue: prevDue,
        currentMonthBill: status === 'active' ? fee : 0,
        paidThisMonth: 0,
        assignedCollectorId: 'C1',
        router: {
          ip: isDish
            ? 'RF-750MHz'
            : /^\d{1,3}(\.\d{1,3}){3}/.test(resolvedIp)
            ? resolvedIp
            : '192.168.0.1',
          username: pppoe,
          password: isDish ? 'N/A' : pppoe,
          wifiSsid: isDish ? 'Digital Set-Top Box' : '',
          wifiPassword: '',
          model: isDish ? 'SCN Digital Receiver' : 'TP-Link Router',
          updatedBy: 'admin',
        },
        kyc: {
          nidNumber: mapping.nidNumber ? bnToEnDigits(row[mapping.nidNumber] || '').trim() : '',
          photoUrl: '',
          emergencyContact: '',
          notes: noteDetail,
        },
        updatedAt: Date.now(),
      });
    });

    return {
      parsedClients: newClientsList,
      updatedExistingClients: Array.from(updatesMap.values()),
      duplicateSkippedCount: skippedDupes,
    };
  }, [
    rawRows,
    mapping,
    existingClients,
    businessLine,
    isDish,
    defaultArea,
    defaultPackage,
    defaultFee,
    duplicateMode,
  ]);

  const previewRows = useMemo(
    () => [
      ...updatedExistingClients.map((c) => ({ client: c, isUpdate: true })),
      ...parsedClients.map((c) => ({ client: c, isUpdate: false })),
    ],
    [updatedExistingClients, parsedClients]
  );

  const discoveredAreas = useMemo(() => {
    const all = [...parsedClients, ...updatedExistingClients];
    return Array.from(new Set(all.map((c) => c.area).filter(Boolean)));
  }, [parsedClients, updatedExistingClients]);

  const totalActionCount = parsedClients.length + updatedExistingClients.length;

  const handleConfirmImport = () => {
    if (totalActionCount === 0) {
      setErrorMsg('ইমপোর্ট বা আপডেট করার মতো কোনো বৈধ গ্রাহক সারি পাওয়া যায়নি।');
      return;
    }
    onImportClients(parsedClients, discoveredAreas, updatedExistingClients);
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-950/75 backdrop-blur-xs">
      <div className="bg-white w-full sm:max-w-5xl rounded-t-3xl sm:rounded-3xl border border-blue-200 shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div
          className={`text-white px-5 py-4 flex items-center justify-between shrink-0 ${
            isDish
              ? 'bg-gradient-to-r from-[#4c1d95] to-[#6d28d9]'
              : 'bg-gradient-to-r from-[#0b3b8c] to-[#1354b8]'
          }`}
        >
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-emerald-400 text-[#092b6b]">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-black flex flex-wrap items-center gap-2">
                <span>Excel / Google Sheet থেকে গ্রাহক ইমপোর্ট</span>
                <span className="px-2 py-0.5 rounded-full bg-white/20 text-white text-[11px] font-black">
                  {isDish ? 'Dish (কেবল টিভি)' : 'WiFi (ইন্টারনেট)'}
                </span>
              </h2>
              <p className="text-[11px] text-sky-100">
                {isDish
                  ? 'ক্রম, কার্ড নং, নাম, পিতা/স্বামীর নাম, মোবাইল নং, এলাকার হেডার (১নং পাহাড়), পূর্বের বকেয়া ও লাইন কাটা অটো চিনে নেবে'
                  : 'status, Conetion Date, IP, গ্রাহকের নাম, পিতার নাম, গ্রাম, পাড়া, মোবাইল নং ও টাকা (বাংলা/ইংরেজি) অটো চিনে নেবে'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl bg-white/15 hover:bg-white/25 text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 sm:p-6 space-y-4 overflow-y-auto text-xs flex-1">
          {/* Isolation Safety Reassurance / Cross-Line Warning */}
          {isDish ? (
            <div className="p-3 rounded-2xl bg-violet-50 border border-violet-200 text-violet-950 flex items-center gap-2.5">
              <ShieldCheck className="w-4 h-4 text-violet-700 shrink-0" />
              <span>
                <strong>সুরক্ষা নিশ্চিত:</strong> এই ফাইলটি শুধুমাত্র <strong>Dish (কেবল টিভি)</strong> পোর্টালে ইমপোর্ট/আপডেট হবে—আপনার <strong>WiFi পোর্টালের</strong> কোনো গ্রাহক বা ডেটায় কোনো পরিবর্তন হবে না।
              </span>
            </div>
          ) : looksLikeDishSheet ? (
            <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-300 text-rose-950 flex items-start gap-2.5 font-semibold">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span>
                <strong>সতর্কতা!</strong> এই ফাইলটি দেখতে <strong>Dish (কেবল টিভি)</strong> রেজিস্টারের মতো (কার্ড নং / লাইন কাটা)। WiFi পোর্টালে ভুল করে ইমপোর্ট না করে আগে মডাল বন্ধ করে ওপরে থেকে <strong>Dish (কেবল টিভি)</strong> সিলেক্ট করুন, তারপর Excel ইমপোর্ট খুলুন।
              </span>
            </div>
          ) : null}

          {/* Mode Tabs + Template Download */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="grid grid-cols-3 gap-2 w-full sm:w-auto">
              <button
                type="button"
                onClick={() => setInputMode('file')}
                className={`min-h-[42px] px-3 py-2 rounded-xl font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
                  inputMode === 'file'
                    ? 'bg-[#0b3b8c] text-white shadow-xs'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                <Upload className="w-4 h-4 shrink-0" />
                <span>Excel ফাইল আপলোড</span>
              </button>
              <button
                type="button"
                onClick={() => setInputMode('paste')}
                className={`min-h-[42px] px-3 py-2 rounded-xl font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
                  inputMode === 'paste'
                    ? 'bg-[#0b3b8c] text-white shadow-xs'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                <ClipboardPaste className="w-4 h-4 shrink-0" />
                <span>কপি-পেস্ট</span>
              </button>
              <button
                type="button"
                onClick={() => setInputMode('gsheet')}
                className={`min-h-[42px] px-3 py-2 rounded-xl font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
                  inputMode === 'gsheet'
                    ? 'bg-[#0b3b8c] text-white shadow-xs'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                <Link2 className="w-4 h-4 shrink-0" />
                <span>Google Sheet লিংক</span>
              </button>
            </div>

            <button
              type="button"
              onClick={handleDownloadSampleXlsx}
              className="min-h-[42px] w-full sm:w-auto px-3.5 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 font-bold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>নমুনা Excel (.xlsx)</span>
            </button>
          </div>

          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-300 text-rose-800 font-semibold flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Input Section */}
          {inputMode === 'file' && (
            <div className="space-y-3">
              <label className="block border-2 border-dashed border-blue-300 hover:border-blue-600 bg-[#f8fbff] rounded-2xl p-6 text-center cursor-pointer transition">
                <input
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  onChange={handleFileUpload}
                  className="hidden"
                />
                <Upload className="w-8 h-8 text-[#0b3b8c] mx-auto mb-2" />
                <div className="font-black text-sm text-[#092b6b]">
                  {fileName
                    ? `নির্বাচিত ফাইল: ${fileName} (আরেকটি ফাইল দিতে ক্লিক করুন)`
                    : `এখানে ক্লিক করে আপনার ${isDish ? 'Dish ' : ''}Excel (.xlsx, .xls, .csv) ফাইল আপলোড করুন`}
                </div>
                <p className="text-[11px] text-slate-600 mt-1">
                  {isDish
                    ? 'ক্রম, কার্ড নং, নাম, পিতা/স্বামীর নাম, মোবাইল নং, এলাকার নাম (যেমন: ১নং পাহাড়) ও লাইন কাটা অটোমেটিক শনাক্ত হবে'
                    : 'status, Conetion Date, IP, গ্রাহকের নাম, পিতার নাম, গ্রাম, পাড়া, মোবাইল নং ও টাকা (যেমন: ৭০০) অটোমেটিক শনাক্ত হবে'}
                </p>
              </label>

              {sheetNames.length > 1 && (
                <div className="flex flex-wrap items-center gap-2 bg-[#eff6ff] border border-blue-200 rounded-xl px-3.5 py-2.5">
                  <span className="font-extrabold text-[#092b6b]">Excel শিট পাতা (Tab) বাছাই করুন:</span>
                  <div className="flex flex-wrap gap-1.5">
                    {sheetNames.map((sName) => (
                      <button
                        key={sName}
                        type="button"
                        onClick={() => handleSelectSheetTab(sName)}
                        className={`px-3 py-1 rounded-lg font-bold cursor-pointer border ${
                          selectedSheetName === sName
                            ? 'bg-[#0b3b8c] text-white border-[#0b3b8c]'
                            : 'bg-white text-slate-700 border-blue-200 hover:border-blue-400'
                        }`}
                      >
                        {sName}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {inputMode === 'paste' && (
            <div className="space-y-2.5 bg-[#f8fbff] p-3.5 rounded-2xl border border-blue-200">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="font-extrabold text-[#092b6b]">
                  আপনার Excel বা Google Sheet থেকে হেডারসহ সারিগুলো কপি করে নিচে পেস্ট করুন:
                </label>
                <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                  <span className="text-slate-500 font-bold">হেডার না থাকলে কলাম অর্ডার:</span>
                  {(
                    [
                      { id: 'ip_name_addr', label: isDish ? 'কার্ড নং | নাম | ঠিকানা' : 'IP/PPPoE | Name | Address' },
                      { id: 'name_ip_addr', label: isDish ? 'নাম | কার্ড নং | ঠিকানা' : 'Name | IP/PPPoE | Address' },
                    ] as const
                  ).map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setPastePreset(p.id)}
                      className={`px-2.5 py-1 rounded-lg font-bold cursor-pointer border ${
                        pastePreset === p.id
                          ? 'bg-[#0b3b8c] text-white border-[#0b3b8c]'
                          : 'bg-white text-slate-700 border-slate-300'
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>

              <textarea
                rows={5}
                value={pasteText}
                onChange={(e) => setPasteText(e.target.value)}
                placeholder={
                  isDish
                    ? `ক্রম\tকার্ড নং\tনাম\tপিতা/স্বামীর নাম\tমোবাইল নং\tপূর্বের বকেয়া\tআগস্ট'২৬\n1\t001\tমোঃ নাজিম\tরাজা মিয়া\t০১৭১৩৩৭৬৬৫৩\t\tজুন'২৬`
                    : `status\tConetion Date\tIP\tগ্রাহকের নাম\tপিতার নাম\tগ্রাম\tপাড়া\tমোবাইল নং\tটাকা\nOn\t\tsb-sahid\tশহিদুল হাসান চৌ\tআহমদ হোসেন চৌ\tমিনাগাজির টিলা\tহামিদ শরিফ মিয়ার বাড়ি\t01815000001\t৭০০`
                }
                className="w-full bg-white border border-blue-200 rounded-xl p-3 font-mono text-xs text-slate-900 focus:outline-none focus:border-blue-600"
              />
              <button
                type="button"
                onClick={handleParsePaste}
                className="min-h-[42px] px-4 py-2 rounded-xl bg-[#0b3b8c] hover:bg-blue-700 text-white font-bold cursor-pointer"
              >
                তালিকা প্রিভিউ দেখুন
              </button>
            </div>
          )}

          {inputMode === 'gsheet' && (
            <div className="space-y-3 bg-[#f8fbff] p-4 rounded-2xl border border-blue-200">
              <label className="block font-extrabold text-[#092b6b]">
                আপনার Google Sheet-এর লিংক (URL) এখানে পেস্ট করুন:
              </label>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="url"
                  value={sheetUrl}
                  onChange={(e) => setSheetUrl(e.target.value)}
                  placeholder="https://docs.google.com/spreadsheets/d/..."
                  className="flex-1 min-h-[44px] bg-white border border-blue-200 rounded-xl px-3.5 py-2 text-xs text-slate-900 font-mono focus:outline-none focus:border-blue-600"
                />
                <button
                  type="button"
                  disabled={isFetchingSheet}
                  onClick={handleFetchGoogleSheet}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-[#0b3b8c] hover:bg-blue-700 text-white font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw className={`w-4 h-4 ${isFetchingSheet ? 'animate-spin' : ''}`} />
                  <span>{isFetchingSheet ? 'লোড হচ্ছে...' : 'Sheet থেকে আনুন'}</span>
                </button>
              </div>
              <p className="text-[11px] text-slate-600">
                * Google Sheet-এর Share সেটিংস <strong>"Anyone with the link → Viewer"</strong> থাকতে হবে। Private Sheet হলে .xlsx ফাইল ডাউনলোড করে আপলোড করুন।
              </p>
            </div>
          )}

          {/* Default Package + Default Area Radio Selectors */}
          <div className="p-4 rounded-2xl bg-[#f8fbff] border border-blue-100 space-y-3.5">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="font-extrabold text-[#092b6b] flex items-center gap-1.5">
                  <Zap className="w-4 h-4 text-amber-500" />
                  <span>ডিফল্ট প্যাকেজ ও মাসিক বিল (শিটে টাকা/প্যাকেজ ফাঁকা থাকলে এটি বসবে):</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="text-[11px] font-bold text-slate-600">কাস্টম মাসিক বিল:</span>
                  <input
                    type="number"
                    min={0}
                    value={defaultFee}
                    onChange={(e) => setDefaultFee(Math.max(0, Number(e.target.value) || 0))}
                    className="w-24 bg-white border border-blue-200 rounded-lg px-2.5 py-1 text-xs font-black text-[#092b6b] tabular-nums focus:outline-none focus:border-blue-600"
                  />
                  <span className="text-[11px] font-bold text-slate-500">৳</span>
                </div>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {packagePresets.map((pkg) => {
                  const selected = defaultPackage === pkg.name && defaultFee === pkg.fee;
                  return (
                    <label
                      key={pkg.name}
                      className={`min-h-[44px] flex items-center justify-between gap-2 px-3 py-2 rounded-xl border font-bold cursor-pointer transition ${
                        selected
                          ? 'bg-[#0b3b8c] text-white border-[#0b3b8c] shadow-xs'
                          : 'bg-white text-slate-800 border-slate-200 hover:border-blue-400'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <input
                          type="radio"
                          name="importDefaultPkg"
                          checked={selected}
                          onChange={() => {
                            setDefaultPackage(pkg.name);
                            setDefaultFee(pkg.fee);
                          }}
                          className="accent-amber-400"
                        />
                        <span>{pkg.name}</span>
                      </div>
                      <span className={`font-black tabular-nums ${selected ? 'text-amber-300' : 'text-emerald-700'}`}>
                        ৳{pkg.fee}
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2 pt-2 border-t border-blue-100">
              <div className="font-extrabold text-[#092b6b] flex items-center gap-1.5">
                <MapPin className="w-4 h-4 text-blue-600" />
                <span>ডিফল্ট এলাকা / গ্রাম (শিটে গ্রাম/এলাকা ফাঁকা থাকলে এটি বসবে):</span>
              </div>
              <div className="flex flex-wrap gap-2">
                {areas.map((a) => (
                  <label
                    key={a}
                    className={`min-h-[38px] inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border font-bold cursor-pointer transition ${
                      defaultArea === a
                        ? 'bg-[#0b3b8c] text-white border-[#0b3b8c] shadow-xs'
                        : 'bg-white text-slate-700 border-slate-200 hover:border-blue-400'
                    }`}
                  >
                    <input
                      type="radio"
                      name="importDefaultArea"
                      value={a}
                      checked={defaultArea === a}
                      onChange={() => setDefaultArea(a)}
                      className="accent-amber-400"
                    />
                    <span>{a}</span>
                  </label>
                ))}
              </div>
            </div>
          </div>

          {/* Column Mapping & Preview */}
          {rawHeaders.length > 0 && (
            <div className="space-y-4">
              <div className="border border-slate-200 rounded-2xl p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-black text-[#092b6b] text-xs">
                    কলাম ম্যাচিং (স্বয়ংক্রিয়ভাবে ম্যাচ হয়েছে — প্রয়োজনে বদলে নিতে পারেন):
                  </h3>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[11px] font-bold text-slate-600">মিল পেলে কী হবে:</span>
                    <select
                      value={duplicateMode}
                      onChange={(e) => setDuplicateMode(e.target.value as 'update' | 'skip' | 'allow')}
                      className="bg-white border border-blue-200 rounded-lg px-2.5 py-1.5 text-xs font-bold text-[#092b6b]"
                    >
                      <option value="update">কার্ড নং/ID মিললে নাম ও তথ্য আপডেট + নতুন যোগ</option>
                      <option value="skip">আগেরগুলো বাদ দিয়ে শুধু নতুন যোগ</option>
                      <option value="allow">সবগুলো নতুন হিসেবে যোগ</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                  {fieldLabels.map((f) => (
                    <div key={f.key}>
                      <label className="block text-[11px] font-bold text-slate-600 mb-1">
                        {f.label}
                      </label>
                      <select
                        value={mapping[f.key]}
                        onChange={(e) => setMapping({ ...mapping, [f.key]: e.target.value })}
                        className={`w-full min-h-[38px] border rounded-lg px-2.5 py-1.5 text-xs text-slate-900 font-semibold ${
                          mapping[f.key]
                            ? 'bg-emerald-50/70 border-emerald-300'
                            : 'bg-[#f8fbff] border-slate-200'
                        }`}
                      >
                        <option value="">-- বাদ দিন / ডিফল্ট --</option>
                        {rawHeaders.map((h) => (
                          <option key={h} value={h}>
                            {h}
                          </option>
                        ))}
                      </select>
                    </div>
                  ))}
                </div>
              </div>

              {/* Preview Table */}
              <div className="border border-emerald-200 rounded-2xl overflow-hidden">
                <div className="bg-emerald-50 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 border-b border-emerald-200">
                  <div className="font-extrabold text-emerald-900 flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    <span>
                      প্রিভিউ:{' '}
                      {updatedExistingClients.length > 0
                        ? `আপডেট ${updatedExistingClients.length} জন`
                        : ''}
                      {updatedExistingClients.length > 0 && parsedClients.length > 0 ? ' + ' : ''}
                      {parsedClients.length > 0 || updatedExistingClients.length === 0
                        ? `নতুন ${parsedClients.length} জন`
                        : ''}
                      {duplicateSkippedCount > 0 ? ` (${duplicateSkippedCount}টি ডুপ্লিকেট বাদ)` : ''}
                    </span>
                  </div>
                  <span className="text-[11px] text-emerald-800 font-semibold">
                    নতুন গ্রাম/এলাকা ({discoveredAreas.length} টি) স্বয়ংক্রিয়ভাবে সেভ হবে
                  </span>
                </div>

                <div className="overflow-x-auto max-h-64">
                  <table className="w-full text-left text-xs whitespace-nowrap">
                    <thead className="bg-slate-100 text-slate-700 font-bold">
                      <tr>
                        <th className="py-2 px-3">ক্রম</th>
                        <th className="py-2 px-3">অ্যাকশন</th>
                        <th className="py-2 px-3">স্ট্যাটাস</th>
                        <th className="py-2 px-3">{isDish ? 'কার্ড নং' : 'IP / PPPoE'}</th>
                        <th className="py-2 px-3">গ্রাহকের নাম</th>
                        <th className="py-2 px-3">পিতা/স্বামীর নাম</th>
                        <th className="py-2 px-3">এলাকা / পাহাড়</th>
                        <th className="py-2 px-3">মোবাইল</th>
                        <th className="py-2 px-3 text-right">বকেয়া</th>
                        <th className="py-2 px-3 text-right">মাসিক বিল</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {previewRows.slice(0, 40).map(({ client: c, isUpdate }) => (
                        <tr key={`${isUpdate ? 'upd' : 'new'}-${c.id}-${c.pppoeUsername}`} className="hover:bg-blue-50/40">
                          <td className="py-2 px-3 font-mono font-bold text-[#0d47a1]">{c.serial}</td>
                          <td className="py-2 px-3">
                            <span
                              className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                                isUpdate
                                  ? 'bg-amber-100 text-amber-800'
                                  : 'bg-sky-100 text-sky-800'
                              }`}
                            >
                              {isUpdate ? 'আপডেট' : 'নতুন'}
                            </span>
                          </td>
                          <td className="py-2 px-3">
                            <span
                              className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                                c.status === 'active'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : 'bg-rose-100 text-rose-800'
                              }`}
                            >
                              {c.status === 'active' ? 'ON' : c.status === 'suspended' ? 'SUSPEND' : 'লাইন কাটা'}
                            </span>
                          </td>
                          <td className="py-2 px-3 font-mono font-bold text-slate-900">{c.pppoeUsername}</td>
                          <td className="py-2 px-3 font-bold text-slate-900">{c.clientName}</td>
                          <td className="py-2 px-3 text-slate-600">{c.fatherName}</td>
                          <td className="py-2 px-3 font-semibold text-[#0b3b8c]">{c.area}</td>
                          <td className="py-2 px-3 font-mono text-slate-700">{c.mobile}</td>
                          <td className="py-2 px-3 text-right font-semibold text-rose-600">
                            {c.previousDue > 0 ? `৳${c.previousDue}` : '৳0'}
                          </td>
                          <td className="py-2 px-3 text-right font-black text-emerald-700">৳{c.monthlyFee}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-end gap-2 shrink-0 pb-safe">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-5 rounded-xl bg-white border border-slate-300 text-slate-700 font-bold cursor-pointer"
          >
            বাতিল
          </button>
          <button
            type="button"
            disabled={totalActionCount === 0}
            onClick={handleConfirmImport}
            className="min-h-[44px] px-6 rounded-xl bg-gradient-to-r from-emerald-600 to-green-600 hover:brightness-110 disabled:opacity-40 text-white font-black shadow-md flex items-center gap-2 cursor-pointer"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>
              {updatedExistingClients.length > 0 && parsedClients.length > 0
                ? `${updatedExistingClients.length} আপডেট ও ${parsedClients.length} জন ${isDish ? 'Dish' : 'WiFi'}-এ ইমপোর্ট করুন`
                : updatedExistingClients.length > 0
                ? `${updatedExistingClients.length} জন ${isDish ? 'Dish' : 'WiFi'} গ্রাহক আপডেট করুন`
                : `${parsedClients.length} জন ${isDish ? 'Dish' : 'WiFi'} গ্রাহক ইমপোর্ট করুন`}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};
