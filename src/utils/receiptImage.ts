import QRCode from 'qrcode';
import { Client, CollectionRecord } from '../types/isp';
import {
  getClientDiscountAmount,
  getEffectiveMonthlyBill,
  getClientTotalDue,
  getPublicWebsiteUrl,
} from './storage';
import {
  InstitutionalBillLineItem,
  amountToWordsEn,
  formatClientAddress,
} from './institutionalBill';

export interface GeneratedReceiptImage {
  blob: Blob;
  pngBlob?: Blob;
  dataUrl: string;
  base64: string;
  fileName: string;
  hostedCardUrl?: string;
  hostedImageUrl?: string;
}

export function formatBdWhatsAppNumber(rawMobile?: string): string | null {
  if (!rawMobile) return null;
  const bnDigits = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];
  const ascii = String(rawMobile).replace(/[০-৯]/g, (d) => {
    const idx = bnDigits.indexOf(d);
    return idx >= 0 ? String(idx) : d;
  });

  const candidates = ascii
    .split(/[/,;|\n]+/)
    .map((part) => part.trim())
    .filter(Boolean);

  for (const candidate of candidates) {
    let digits = candidate.replace(/[^0-9]/g, '');
    if (!digits || digits.length < 10) continue;
    if (digits.startsWith('00880') && digits.length >= 15) {
      digits = digits.slice(2);
    }
    if (digits.startsWith('88001') && digits.length >= 14) {
      digits = `880${digits.slice(4)}`;
    }
    if (digits.startsWith('8801') && digits.length >= 13) return digits.slice(0, 13);
    if (digits.startsWith('01') && digits.length >= 11) return `88${digits.slice(0, 11)}`;
    if (digits.startsWith('1') && digits.length === 10) return `880${digits}`;
    if (digits.length <= 15) return digits;
  }
  return null;
}

export function buildWhatsAppCaption(
  receipt: CollectionRecord,
  client?: Client,
  businessNumber = '01815528967'
): string {
  const isDish = (receipt.businessLine || client?.businessLine) === 'dish';
  const fatherName =
    client?.fatherName && client.fatherName.trim() !== '-' ? client.fatherName.trim() : '';
  const fullAddress = formatClientAddress(
    client || { area: '', address: '' }
  );
  const discountAmt =
    receipt.discountAtPayment !== undefined
      ? receipt.discountAtPayment
      : client && client.status === 'active'
      ? Math.min(Math.max(0, client.monthlyDiscount || 0), client.monthlyFee || 0)
      : 0;
  const lines = [
    `*SCN - Shilok Cable Network* (${isDish ? 'Dish TV' : 'WiFi Internet'})`,
    `✅ *পেমেন্ট সফল হয়েছে (Payment Receipt)*`,
    ``,
    `📄 রশিদ নং: *${receipt.id}*`,
    `👤 গ্রাহক: *${receipt.clientName}* (${receipt.clientId})`,
    ...(fatherName ? [`👨‍👦 পিতার নাম: *${fatherName}*`] : []),
    `📍 ঠিকানা: ${fullAddress}`,
    `🔌 ${isDish ? 'কার্ড নং' : 'IP/PPPoE'}: ${receipt.pppoeUsername}`,
    `📅 বিলের মাস: ${receipt.month}`,
    ...(discountAmt > 0 ? [`🎁 মাসিক ডিসকাউন্ট: *-৳${discountAmt}*`] : []),
    ...(receipt.advanceUsedAtPayment
      ? [`💳 পূর্বের অগ্রিম সমন্বয়: *-৳${receipt.advanceUsedAtPayment}*`]
      : []),
    ...(receipt.paidUntilMonth ? [`🗓 পেইড মেয়াদ: *${receipt.paidUntilMonth} পর্যন্ত*`] : []),
    `💰 পরিশোধিত: *৳${receipt.amount}* (${receipt.method})`,
    ...(receipt.newAdvanceBalance
      ? [`✨ আপনার নামে অগ্রিম জমা রইল (পরবর্তী মাসে অ্যাডজাস্ট হবে): *৳${receipt.newAdvanceBalance}*`]
      : [`📌 অবশিষ্ট বকেয়া: *৳${receipt.newDueRemaining}*`]),
    `👷 আদায়কারী: ${receipt.collectorName}`,
    ``,
    `${isDish ? 'সবার জন্য বিনোদন ও ডিশ সেবা' : 'সবার জন্য ইন্টারনেট'} • হটলাইন: ${businessNumber}`,
    `🌐 ওয়েবসাইট ও অনলাইন বিল: ${getPublicWebsiteUrl()}`,
  ];
  return lines.join('\n');
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawFittedDetailText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  fontWeight: string,
  startSize: number,
  minSize = 13,
  fontFamily = '"Hind Siliguri", Arial, sans-serif'
) {
  let size = startSize;
  while (size > minSize) {
    ctx.font = `${fontWeight} ${size}px ${fontFamily}`;
    if (ctx.measureText(text).width <= maxWidth) {
      break;
    }
    size -= 0.5;
  }
  ctx.font = `${fontWeight} ${size}px ${fontFamily}`;
  if (ctx.measureText(text).width <= maxWidth) {
    ctx.fillText(text, x, y);
    return;
  }
  let trimmed = text;
  while (trimmed.length > 3 && ctx.measureText(`${trimmed}…`).width > maxWidth) {
    trimmed = trimmed.slice(0, -1);
  }
  ctx.fillText(`${trimmed}…`, x, y);
}

export async function generateReceiptJpg(
  receipt: CollectionRecord,
  client?: Client
): Promise<GeneratedReceiptImage> {
  const width = 900;
  const height = 1080;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas context unavailable');
  }

  const isDish = (receipt.businessLine || client?.businessLine) === 'dish';
  const primaryDark = isDish ? '#3b0764' : '#092b6b';
  const primaryMid = isDish ? '#6d28d9' : '#0d47a1';
  const accentSky = isDish ? '#a855f7' : '#0284c7';

  // Background
  ctx.fillStyle = '#eff6ff';
  ctx.fillRect(0, 0, width, height);

  // Outer Card
  ctx.fillStyle = '#ffffff';
  roundRect(ctx, 28, 28, width - 56, height - 56, 28);
  ctx.fill();
  ctx.strokeStyle = isDish ? '#d8b4fe' : '#93c5fd';
  ctx.lineWidth = 3;
  ctx.stroke();

  // Top Header Gradient
  const hdrGrad = ctx.createLinearGradient(28, 28, width - 28, 170);
  hdrGrad.addColorStop(0, primaryDark);
  hdrGrad.addColorStop(1, primaryMid);
  ctx.fillStyle = hdrGrad;
  roundRect(ctx, 28, 28, width - 56, 145, 26);
  ctx.fill();
  ctx.fillRect(28, 120, width - 56, 53);

  // Brand Title
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 34px "Plus Jakarta Sans", Arial, sans-serif';
  ctx.fillText('SCN - SHILOK CABLE NETWORK', 64, 88);

  ctx.fillStyle = '#fde047';
  ctx.font = 'bold 19px "Hind Siliguri", Arial, sans-serif';
  ctx.fillText(
    isDish
      ? 'Dish Cable TV Official Receipt • সবার জন্য বিনোদন ও ডিশ সেবা'
      : 'WiFi Broadband Official Receipt • সবার জন্য ইন্টারনেট',
    64,
    124
  );

  // Badge on right of header
  ctx.fillStyle = '#fbbf24';
  roundRect(ctx, width - 250, 56, 190, 44, 12);
  ctx.fill();
  ctx.fillStyle = '#092b6b';
  ctx.font = 'bold 17px "Plus Jakarta Sans", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('PAYMENT RECEIPT', width - 155, 84);
  ctx.textAlign = 'left';

  // Navy Meta Bar (Receipt No & Date)
  ctx.fillStyle = '#f8fafc';
  roundRect(ctx, 56, 194, width - 112, 66, 14);
  ctx.fill();
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  const formattedDate = new Date(receipt.date).toLocaleDateString('en-GB');
  ctx.fillStyle = '#475569';
  ctx.font = 'bold 15px Arial, sans-serif';
  ctx.fillText('Receipt No:', 80, 221);
  ctx.fillStyle = primaryDark;
  ctx.font = 'bold 21px monospace';
  ctx.fillText(receipt.id, 80, 246);

  ctx.fillStyle = '#475569';
  ctx.font = 'bold 15px Arial, sans-serif';
  ctx.fillText('Date:', 470, 221);
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 20px Arial, sans-serif';
  ctx.fillText(formattedDate, 470, 246);

  ctx.fillStyle = '#059669';
  roundRect(ctx, width - 186, 207, 108, 38, 19);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 16px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(!client || client.status === 'active' ? 'STATUS: ON' : 'STATUS: OFF', width - 132, 232);
  ctx.textAlign = 'left';

  // Client Details Box
  ctx.fillStyle = '#f8fbff';
  roundRect(ctx, 56, 280, width - 112, 242, 18);
  ctx.fill();
  ctx.strokeStyle = '#bfdbfe';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  const packageFee =
    receipt.monthlyFeeAtPayment !== undefined
      ? receipt.monthlyFeeAtPayment
      : client
      ? client.status === 'active'
        ? client.monthlyFee
        : 0
      : receipt.amount;
  const discountApplied =
    receipt.discountAtPayment !== undefined
      ? receipt.discountAtPayment
      : client && client.status === 'active'
      ? Math.min(Math.max(0, client.monthlyDiscount || 0), packageFee)
      : 0;
  const netMonthlyBill = Math.max(0, packageFee - discountApplied);
  const fatherDisplay =
    client?.fatherName && client.fatherName.trim() !== '-' ? client.fatherName.trim() : '—';
  const formattedAddress = formatClientAddress(client);

  const details: [string, string][] = [
    ['Client ID', receipt.clientId],
    ['Client Name', receipt.clientName],
    ["Father's Name", fatherDisplay],
    isDish
      ? ['Card No', receipt.pppoeUsername || receipt.clientId]
      : ['IP / PPPoE', `${receipt.pppoeUsername}${client?.ipAddress ? ` (${client.ipAddress})` : ''}`],
    ['Address / Area', formattedAddress],
    ['Mobile', client?.mobile && client.mobile !== '-' ? client.mobile : '—'],
    [
      'Package',
      isDish
        ? `${client?.packageSpeed || 'Dish TV'} (৳${netMonthlyBill}/মাস${
            discountApplied > 0 ? ` · -৳${discountApplied} ছাড়` : ''
          })`
        : `${client?.packageSpeed || 'WiFi'} (৳${netMonthlyBill}/মাস${
            discountApplied > 0 ? ` · -৳${discountApplied} ছাড়` : ''
          })`,
    ],
  ];

  details.forEach(([k, v], i) => {
    const y = 313 + i * 31;
    ctx.fillStyle = primaryDark;
    ctx.font = 'bold 17px "Hind Siliguri", Arial, sans-serif';
    ctx.fillText(k, 80, y);

    ctx.fillStyle = '#0f172a';
    drawFittedDetailText(
      ctx,
      `: ${String(v)}`,
      248,
      y,
      width - 248 - 74,
      i === 1 ? 'bold' : '600',
      i === 1 ? 18 : 17,
      12.5
    );
  });

  // Payment Ledger Box
  const previousDue = Math.max(0, receipt.previousDueAtPayment - netMonthlyBill);
  const totalDue = receipt.previousDueAtPayment ?? netMonthlyBill;

  const ledgerRows: { label: string; value: string; bg?: string; color?: string; bold?: boolean }[] = [
    { label: 'Previous Due (পূর্ব বকেয়া)', value: `৳ ${previousDue}` },
    { label: `${receipt.month} Package Fee`, value: `৳ ${packageFee}` },
    ...(discountApplied > 0
      ? [
          {
            label: 'Admin Discount (মাসিক ছাড়)',
            value: `- ৳ ${discountApplied}`,
            bg: '#ecfdf5',
            color: '#047857',
            bold: true,
          },
        ]
      : []),
    { label: 'Total Due (মোট প্রদেয়)', value: `৳ ${totalDue}`, bg: '#dbeafe', color: primaryDark, bold: true },
    {
      label: `Paid (${receipt.method})${
        receipt.settledWithDiscount ? (isDish ? ' • ৩ মাস (৳৫০০)' : ' • 3M Pkg') : ''
      }`,
      value: `৳ ${receipt.amount}`,
      bg: '#dcfce7',
      color: '#15803d',
      bold: true,
    },
  ];

  if (receipt.advanceUsedAtPayment) {
    ledgerRows.splice(ledgerRows.length - 2, 0, {
      label: 'Prior Advance Used (অগ্রিম সমন্বয়)',
      value: `- ৳ ${receipt.advanceUsedAtPayment}`,
      bg: '#ecfdf5',
      color: '#047857',
      bold: true,
    });
  }

  if (receipt.paidUntilMonth) {
    ledgerRows.push({
      label: 'Paid Until Month (মেয়াদ)',
      value: `${receipt.paidUntilMonth} পর্যন্ত`,
      bg: '#f3e8ff',
      color: '#6b21a8',
      bold: true,
    });
  }

  if (receipt.newAdvanceBalance && receipt.newAdvanceBalance > 0) {
    ledgerRows.push({
      label: 'Advance Credit (পরবর্তী মাসে জমা)',
      value: `৳ ${receipt.newAdvanceBalance}`,
      bg: '#ecfdf5',
      color: '#047857',
      bold: true,
    });
  } else {
    ledgerRows.push({
      label: 'Remaining Due (অবশিষ্ট বকেয়া)',
      value: `৳ ${receipt.newDueRemaining}`,
      color: receipt.newDueRemaining > 0 ? '#dc2626' : '#059669',
      bold: true,
    });
  }

  const tableX = 56;
  const tableW = 540;
  let rowY = 538;

  // Table header
  ctx.fillStyle = primaryDark;
  roundRect(ctx, tableX, rowY, tableW, 40, 10);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 18px Arial, sans-serif';
  ctx.fillText('Description', tableX + 20, rowY + 26);
  ctx.textAlign = 'right';
  ctx.fillText('Amount', tableX + tableW - 20, rowY + 26);
  ctx.textAlign = 'left';
  rowY += 42;

  ledgerRows.forEach((row) => {
    const rowH = ledgerRows.length > 6 ? 41 : 44;
    ctx.fillStyle = row.bg || '#ffffff';
    ctx.fillRect(tableX, rowY, tableW, rowH);
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 1;
    ctx.strokeRect(tableX, rowY, tableW, rowH);

    ctx.fillStyle = row.color || '#1e293b';
    ctx.font = row.bold ? 'bold 16.5px "Hind Siliguri", Arial, sans-serif' : '600 16.5px "Hind Siliguri", Arial, sans-serif';
    ctx.fillText(row.label, tableX + 18, rowY + 27);

    ctx.textAlign = 'right';
    ctx.font = 'bold 18px Arial, sans-serif';
    ctx.fillText(row.value, tableX + tableW - 18, rowY + 27);
    ctx.textAlign = 'left';
    rowY += rowH;
  });

  // Right Side: Verified Seal + QR Code
  const sealCenterX = 728;
  const sealCenterY = 610;
  ctx.beginPath();
  ctx.arc(sealCenterX, sealCenterY, 72, 0, Math.PI * 2);
  ctx.fillStyle = '#16a34a';
  ctx.fill();
  ctx.setLineDash([7, 5]);
  ctx.strokeStyle = '#bbf7d0';
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.font = 'bold 18px Arial, sans-serif';
  ctx.fillText('PAYMENT', sealCenterX, sealCenterY - 12);
  ctx.fillText('SUCCESSFUL', sealCenterX, sealCenterY + 12);
  ctx.font = 'bold 26px Arial, sans-serif';
  ctx.fillText('✓', sealCenterX, sealCenterY + 42);

  // Thank You Pill
  ctx.fillStyle = '#fbbf24';
  roundRect(ctx, sealCenterX - 66, sealCenterY + 56, 132, 30, 15);
  ctx.fill();
  ctx.fillStyle = '#092b6b';
  ctx.font = 'bold 14px Arial, sans-serif';
  ctx.fillText('THANK YOU!', sealCenterX, sealCenterY + 76);
  ctx.textAlign = 'left';

  // QR Code
  const qrPayload = JSON.stringify({
    org: 'SCN - Shilok Cable Network',
    receiptNo: receipt.id,
    client: receipt.clientName,
    clientId: receipt.clientId,
    amount: `${receipt.amount} BDT`,
    month: receipt.month,
    paidUntil: receipt.paidUntilMonth || receipt.month,
    collector: receipt.collectorName,
    date: formattedDate,
  });

  const qrCanvas = document.createElement('canvas');
  await QRCode.toCanvas(qrCanvas, qrPayload, {
    width: 144,
    margin: 1,
    color: { dark: '#092b6b', light: '#ffffff' },
  });

  ctx.fillStyle = '#ffffff';
  roundRect(ctx, sealCenterX - 78, 712, 156, 176, 14);
  ctx.fill();
  ctx.strokeStyle = '#93c5fd';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.drawImage(qrCanvas, sealCenterX - 72, 718, 144, 144);
  ctx.fillStyle = primaryDark;
  ctx.textAlign = 'center';
  ctx.font = 'bold 12px Arial, sans-serif';
  ctx.fillText('SCAN TO VERIFY RECEIPT', sealCenterX, 878);
  ctx.textAlign = 'left';

  // Bottom Collector & Authorized Strip
  ctx.fillStyle = '#e6f0fa';
  roundRect(ctx, 56, 910, width - 112, 108, 16);
  ctx.fill();
  ctx.strokeStyle = '#93c5fd';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = accentSky;
  ctx.font = 'bold 14px Arial, sans-serif';
  ctx.fillText('Collected By:', 80, 940);
  ctx.fillStyle = primaryDark;
  ctx.font = 'bold 19px "Hind Siliguri", Arial, sans-serif';
  ctx.fillText(receipt.collectorName, 80, 968);
  ctx.fillStyle = '#475569';
  ctx.font = '600 14px Arial, sans-serif';
  ctx.fillText(`Collector ID: ${receipt.collectorId}`, 80, 994);

  ctx.fillStyle = accentSky;
  ctx.font = 'bold 14px Arial, sans-serif';
  ctx.fillText('Authorized By:', 460, 940);
  ctx.fillStyle = primaryDark;
  ctx.font = 'bold 20px Arial, sans-serif';
  ctx.fillText('MD. JABED Hossain', 460, 968);
  ctx.fillStyle = '#334155';
  ctx.font = '600 14px Arial, sans-serif';
  ctx.fillText('Jabed Telecom, Shilok Bazer • 01815528967', 460, 994);

  const dataUrl = canvas.toDataURL('image/jpeg', 0.92);
  const base64 = dataUrl.split(',')[1] || '';
  const [blob, pngBlob] = await Promise.all([
    new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error('Failed to encode JPG'))),
        'image/jpeg',
        0.92
      );
    }),
    new Promise<Blob | undefined>((resolve) => {
      canvas.toBlob((b) => resolve(b || undefined), 'image/png');
    }),
  ]);

  const safeClient = receipt.clientName.replace(/[^a-zA-Z0-9\u0980-\u09FF_-]+/g, '_').slice(0, 24);
  const fileName = `SCN_${receipt.id}_${safeClient || 'Receipt'}.jpg`;

  return { blob, pngBlob, dataUrl, base64, fileName };
}

export function downloadReceiptBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function resolveClientWhatsAppNumber(
  client?: Client,
  overridePhone?: string
): string | null {
  return (
    formatBdWhatsAppNumber(overridePhone) ||
    formatBdWhatsAppNumber(client?.mobile) ||
    formatBdWhatsAppNumber(client?.kyc?.emergencyContact)
  );
}

async function copyReceiptImageToClipboard(
  dataUrl: string,
  precomputedPngBlob?: Blob
): Promise<boolean> {
  try {
    if (
      typeof navigator === 'undefined' ||
      !navigator.clipboard?.write ||
      typeof ClipboardItem === 'undefined'
    ) {
      return false;
    }
    const writeWithTimeout = async (blob: Blob): Promise<boolean> => {
      const writePromise = navigator.clipboard
        .write([new ClipboardItem({ 'image/png': blob })])
        .then(() => true)
        .catch(() => false);
      const timeoutPromise = new Promise<boolean>((resolve) =>
        setTimeout(() => resolve(false), 1000)
      );
      return Promise.race([writePromise, timeoutPromise]);
    };

    if (precomputedPngBlob) {
      return await writeWithTimeout(precomputedPngBlob);
    }
    const img = new Image();
    img.src = dataUrl;
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('Image load failed'));
    });
    const canvas = document.createElement('canvas');
    canvas.width = img.width;
    canvas.height = img.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return false;
    ctx.drawImage(img, 0, 0);
    const pngBlob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
    if (!pngBlob) return false;
    return await writeWithTimeout(pngBlob);
  } catch {
    return false;
  }
}

function isCoarseTouchDevice(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia('(pointer: coarse)').matches;
}

export async function uploadReceiptJpgForLink(
  generated: GeneratedReceiptImage,
  meta?: { title?: string; subtitle?: string; timeoutMs?: number }
): Promise<{ viewUrl: string; imageUrl: string } | null> {
  if (generated.hostedCardUrl && generated.hostedImageUrl) {
    return { viewUrl: generated.hostedCardUrl, imageUrl: generated.hostedImageUrl };
  }
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), meta?.timeoutMs ?? 2500);
    const res = await fetch('/api/media/receipt-jpg', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        imageBase64: generated.base64,
        fileName: generated.fileName,
        title: meta?.title,
        subtitle: meta?.subtitle,
      }),
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!res.ok) return null;
    const data = (await res.json()) as {
      ok?: boolean;
      viewPath?: string;
      imagePath?: string;
    };
    if (!data.ok || !data.viewPath || !data.imagePath) return null;
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    const viewUrl = `${origin}${data.viewPath}`;
    const imageUrl = `${origin}${data.imagePath}`;
    generated.hostedCardUrl = viewUrl;
    generated.hostedImageUrl = imageUrl;
    return { viewUrl, imageUrl };
  } catch {
    return null;
  }
}

export function canShareReceiptFiles(): boolean {
  if (typeof navigator === 'undefined') return false;
  if (typeof navigator.share !== 'function' || typeof navigator.canShare !== 'function') {
    return false;
  }
  try {
    const testFile = new File([new Uint8Array([1])], 'test.jpg', { type: 'image/jpeg' });
    return navigator.canShare({ files: [testFile] });
  } catch {
    return false;
  }
}

function buildDirectWhatsAppUrl(phone: string | null, messageText: string): string {
  const encodedText = encodeURIComponent(messageText);
  return phone
    ? `https://api.whatsapp.com/send?phone=${phone}&text=${encodedText}`
    : `https://api.whatsapp.com/send?text=${encodedText}`;
}

function openExternalWhatsAppUrl(waUrl: string): void {
  const opened = typeof window !== 'undefined' ? window.open(waUrl, '_blank', 'noopener,noreferrer') : null;
  if (opened) return;
  const waLink = document.createElement('a');
  waLink.href = waUrl;
  waLink.target = '_blank';
  waLink.rel = 'noopener noreferrer';
  document.body.appendChild(waLink);
  waLink.click();
  document.body.removeChild(waLink);
}

export async function openDirectClientWhatsAppWithJpg(
  receipt: CollectionRecord,
  client?: Client,
  businessNumber = '01815528967',
  preGenerated?: GeneratedReceiptImage | null,
  overridePhone?: string
): Promise<{
  mode: 'direct_wa' | 'wa_picker';
  phone: string | null;
  copiedToClipboard: boolean;
  downloadedFallback: boolean;
  hostedUrl?: string;
  message: string;
}> {
  const generated = preGenerated || (await generateReceiptJpg(receipt, client));
  const phone = resolveClientWhatsAppNumber(client, overridePhone);

  // Copy PNG image while user gesture activation is fresh
  const copiedToClipboard = await copyReceiptImageToClipboard(
    generated.dataUrl,
    generated.pngBlob
  );

  const caption = buildWhatsAppCaption(receipt, client, businessNumber);

  // On touch phones, WhatsApp rarely pastes ClipboardItem PNGs reliably, so save .jpg to Downloads for instant 📎 Attach too
  let downloadedFallback = false;
  if (!copiedToClipboard || isCoarseTouchDevice()) {
    downloadReceiptBlob(generated.blob, generated.fileName);
    downloadedFallback = true;
  }

  const waUrl = buildDirectWhatsAppUrl(phone, caption);
  openExternalWhatsAppUrl(waUrl);

  if (phone) {
    return {
      mode: 'direct_wa',
      phone,
      copiedToClipboard,
      downloadedFallback,
      message:
        copiedToClipboard && !downloadedFallback
          ? `গ্রাহকের চ্যাট (+${phone}) খোলা হয়েছে! মেসেজ বক্সে Ctrl+V (Paste) চাপলেই JPG ছবি বসে যাবে, তারপর Send দিন।`
          : `গ্রাহকের চ্যাট (+${phone}) খোলা হয়েছে ও JPG সেভ হয়েছে — চ্যাটে 📎 (Gallery) থেকে JPG যুক্ত করুন অথবা "📸 JPG ছবিসহ WhatsApp" বাটন চাপুন।`,
    };
  }

  return {
    mode: 'wa_picker',
    phone: null,
    copiedToClipboard,
    downloadedFallback,
    message:
      copiedToClipboard && !downloadedFallback
        ? 'WhatsApp খোলা হয়েছে! গ্রাহকের চ্যাটে Ctrl+V (Paste) করে JPG ছবি পাঠান।'
        : 'WhatsApp খোলা হয়েছে ও JPG সেভ হয়েছে — চ্যাটে 📎 থেকে ছবি দিন বা "📸 JPG ছবিসহ WhatsApp" ব্যবহার করুন।',
  };
}

function formatLocalBdNumberForSearch(phone: string | null): string | null {
  if (!phone) return null;
  if (phone.startsWith('8801') && phone.length === 13) {
    return `0${phone.slice(2)}`;
  }
  return phone;
}

export async function shareReceiptJpgViaSheet(
  receipt: CollectionRecord,
  client?: Client,
  businessNumber = '01815528967',
  preGenerated?: GeneratedReceiptImage | null,
  overridePhone?: string
): Promise<{ mode: 'web_share' | 'direct_wa' | 'wa_picker' | 'cancelled'; message: string }> {
  const generated = preGenerated || (await generateReceiptJpg(receipt, client));
  const caption = buildWhatsAppCaption(receipt, client, businessNumber);
  const phone = resolveClientWhatsAppNumber(client, overridePhone);
  const searchPhone = formatLocalBdNumberForSearch(phone);
  const file = new File([generated.blob], generated.fileName, { type: 'image/jpeg' });

  if (
    typeof navigator !== 'undefined' &&
    typeof navigator.share === 'function' &&
    typeof navigator.canShare === 'function' &&
    navigator.canShare({ files: [file] })
  ) {
    if (searchPhone && navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(searchPhone).catch(() => {});
    }
    try {
      await navigator.share({
        title: `SCN Receipt ${receipt.id}`,
        text: caption,
        files: [file],
      });
      return {
        mode: 'web_share',
        message: searchPhone
          ? `JPG ও টেক্সট শেয়ার করা হয়েছে! WhatsApp-এ কন্টাক্ট চাইলে Search-এ Paste করুন (${searchPhone} কপি করা আছে)।`
          : 'Share থেকে সরাসরি JPG রশিদ পাঠানো হয়েছে!',
      };
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        return {
          mode: 'cancelled',
          message: 'শেয়ার বাতিল করা হয়েছে।',
        };
      }
      // Fall through to direct WhatsApp link (e.g. if blocked in cross-origin iframe)
    }
  }

  const direct = await openDirectClientWhatsAppWithJpg(
    receipt,
    client,
    businessNumber,
    generated,
    overridePhone
  );
  return { mode: direct.mode, message: direct.message };
}

export async function shareOrOpenWhatsAppWithJpg(
  receipt: CollectionRecord,
  client?: Client,
  businessNumber = '01815528967',
  preGenerated?: GeneratedReceiptImage | null,
  overridePhone?: string,
  options?: { preferShareSheet?: boolean }
): Promise<{ mode: 'web_share' | 'direct_wa' | 'wa_picker' | 'cancelled'; message: string }> {
  const phone = resolveClientWhatsAppNumber(client, overridePhone);

  // Whenever the client has a WhatsApp/mobile number, ALWAYS open their direct WhatsApp chat unless user explicitly requests OS Share Sheet
  if (phone && !options?.preferShareSheet) {
    const direct = await openDirectClientWhatsAppWithJpg(
      receipt,
      client,
      businessNumber,
      preGenerated,
      overridePhone
    );
    return { mode: direct.mode, message: direct.message };
  }

  return shareReceiptJpgViaSheet(
    receipt,
    client,
    businessNumber,
    preGenerated,
    overridePhone
  );
}

export async function sendWhatsAppReceiptViaServer(
  receipt: CollectionRecord,
  client?: Client,
  businessNumber = '01815528967',
  overridePhone?: string
): Promise<{ ok: boolean; configured: boolean; message: string }> {
  const recipient = resolveClientWhatsAppNumber(client, overridePhone);
  if (!recipient) {
    return {
      ok: false,
      configured: true,
      message: 'গ্রাহকের মোবাইল নম্বর না থাকায় WhatsApp-এ পাঠানো যায়নি।',
    };
  }

  try {
    const { base64, fileName } = await generateReceiptJpg(receipt, client);
    const caption = buildWhatsAppCaption(receipt, client, businessNumber);
    const res = await fetch('/api/whatsapp/send-receipt', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        to: recipient,
        businessNumber,
        imageBase64: base64,
        fileName,
        caption,
      }),
    });
    const data = (await res.json()) as { ok?: boolean; configured?: boolean; message?: string };
    return {
      ok: Boolean(data.ok),
      configured: data.configured !== false,
      message: data.message || 'WhatsApp স্ট্যাটাস অজানা।',
    };
  } catch {
    return {
      ok: false,
      configured: false,
      message: 'সার্ভারের সাথে সংযোগ করা যায়নি — ডিরেক্ট JPG শেয়ার ব্যবহার করুন।',
    };
  }
}

// ============== DUE PAYMENT NOTICE CARD (FOR UNPAID CLIENTS) ==============

export function buildDueWhatsAppCaption(
  client: Client,
  currentMonth: string,
  businessNumber = '01815528967'
): string {
  const isDish = client.businessLine === 'dish';
  const totalDue = getClientTotalDue(client, currentMonth);
  const netMonthly = getEffectiveMonthlyBill(client);
  const discountAmt = client.status === 'active' ? getClientDiscountAmount(client) : 0;
  const creditsApplied = (client.paidThisMonth || 0) + Math.max(0, client.advanceBalance || 0);
  const fatherName =
    client.fatherName && client.fatherName.trim() !== '-' ? client.fatherName.trim() : '';
  const fullAddress = formatClientAddress(client);

  const lines = [
    `*SCN - Shilok Cable Network* (${isDish ? 'Dish TV' : 'WiFi Internet'})`,
    `🔔 *বকেয়া বিল পেমেন্ট নোটিশ (Due Payment Card)*`,
    ``,
    `👤 গ্রাহক: *${client.clientName}* (${client.id})`,
    ...(fatherName ? [`👨‍👦 পিতার নাম: *${fatherName}*`] : []),
    `📍 ঠিকানা: ${fullAddress}`,
    `🔌 ${isDish ? 'STB/Line' : 'IP/PPPoE'}: ${client.pppoeUsername}`,
    `📅 বিলের মাস: ${currentMonth}`,
    `📦 প্যাকেজ: ${client.packageSpeed} (৳${netMonthly}/মাস${discountAmt > 0 ? `, -৳${discountAmt} ছাড়` : ''})`,
    ...(client.previousDue > 0 ? [`📌 পূর্ব বকেয়া: *৳${client.previousDue}*`] : []),
    ...(creditsApplied > 0 ? [`✅ ইতিমধ্যে জমা / অগ্রিম সমন্বয়: *-৳${creditsApplied}*`] : []),
    `💳 *মোট পরিশোধযোগ্য বকেয়া: ৳${totalDue}*`,
    ``,
    `📲 বিকাশ / নগদ পেমেন্ট নম্বর: *${businessNumber}*`,
    `দ্রুত বিল পরিশোধ করে নিরবচ্ছিন্ন সংযোগ উপভোগ করুন। ধন্যবাদ!`,
    `🌐 ওয়েবসাইট ও অনলাইন বিল: ${getPublicWebsiteUrl()}`,
  ];
  return lines.join('\n');
}

export async function generateDueCardJpg(
  client: Client,
  currentMonth: string,
  businessNumber = '01815528967'
): Promise<GeneratedReceiptImage> {
  const width = 900;
  const height = 1080;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas context unavailable');
  }

  const isDish = client.businessLine === 'dish';
  const primaryDark = isDish ? '#3b0764' : '#092b6b';
  const primaryMid = isDish ? '#6d28d9' : '#0d47a1';
  const accentSky = isDish ? '#a855f7' : '#0284c7';

  const packageFee = client.status === 'active' ? client.monthlyFee || 0 : 0;
  const discountApplied = client.status === 'active' ? getClientDiscountAmount(client) : 0;
  const netMonthlyBill = getEffectiveMonthlyBill(client);
  const previousDue = client.previousDue || 0;
  const creditsApplied = (client.paidThisMonth || 0) + Math.max(0, client.advanceBalance || 0);
  const totalDue = getClientTotalDue(client, currentMonth);

  // Background
  ctx.fillStyle = '#fff7ed';
  ctx.fillRect(0, 0, width, height);

  // Outer Card
  ctx.fillStyle = '#ffffff';
  roundRect(ctx, 28, 28, width - 56, height - 56, 28);
  ctx.fill();
  ctx.strokeStyle = '#fdba74';
  ctx.lineWidth = 3;
  ctx.stroke();

  // Top Header Gradient
  const hdrGrad = ctx.createLinearGradient(28, 28, width - 28, 170);
  hdrGrad.addColorStop(0, primaryDark);
  hdrGrad.addColorStop(1, primaryMid);
  ctx.fillStyle = hdrGrad;
  roundRect(ctx, 28, 28, width - 56, 145, 26);
  ctx.fill();
  ctx.fillRect(28, 120, width - 56, 53);

  // Brand Title
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 34px "Plus Jakarta Sans", Arial, sans-serif';
  ctx.fillText('SCN - SHILOK CABLE NETWORK', 64, 88);

  ctx.fillStyle = '#fde047';
  ctx.font = 'bold 19px "Hind Siliguri", Arial, sans-serif';
  ctx.fillText(
    `${isDish ? 'Dish Cable TV Due Notice' : 'WiFi Broadband Due Payment Card'} • সবার জন্য ইন্টারনেট`,
    64,
    124
  );

  // Badge on right of header
  ctx.fillStyle = '#ef4444';
  roundRect(ctx, width - 260, 56, 200, 44, 12);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 17px "Plus Jakarta Sans", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('BILL DUE NOTICE', width - 160, 84);
  ctx.textAlign = 'left';

  // Meta Bar
  ctx.fillStyle = '#fffbeb';
  roundRect(ctx, 56, 194, width - 112, 66, 14);
  ctx.fill();
  ctx.strokeStyle = '#fcd34d';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  const noticeId = `DUE-${client.id}`;
  const formattedDate = new Date().toLocaleDateString('en-GB');
  ctx.fillStyle = '#92400e';
  ctx.font = 'bold 15px Arial, sans-serif';
  ctx.fillText('Notice Ref:', 80, 221);
  ctx.fillStyle = primaryDark;
  ctx.font = 'bold 21px monospace';
  ctx.fillText(noticeId, 80, 246);

  ctx.fillStyle = '#92400e';
  ctx.font = 'bold 15px Arial, sans-serif';
  ctx.fillText('Billing Month / Date:', 430, 221);
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 18px "Hind Siliguri", Arial, sans-serif';
  ctx.fillText(`${currentMonth} • ${formattedDate}`, 430, 246);

  ctx.fillStyle = '#dc2626';
  roundRect(ctx, width - 196, 207, 118, 38, 19);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 15px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('UNPAID DUE', width - 137, 232);
  ctx.textAlign = 'left';

  // Client Details Box
  ctx.fillStyle = '#f8fbff';
  roundRect(ctx, 56, 280, width - 112, 242, 18);
  ctx.fill();
  ctx.strokeStyle = '#bfdbfe';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  const fatherDisplay =
    client.fatherName && client.fatherName.trim() !== '-' ? client.fatherName.trim() : '—';
  const formattedAddress = formatClientAddress(client);

  const details: [string, string][] = [
    ['Client ID', client.id],
    ['Client Name', client.clientName],
    ["Father's Name", fatherDisplay],
    ['IP / PPPoE / STB', `${client.pppoeUsername}${client.ipAddress && client.ipAddress !== client.pppoeUsername ? ` (${client.ipAddress})` : ''}`],
    ['Address / Area', formattedAddress],
    ['Mobile', client.mobile && client.mobile !== '-' ? client.mobile : '—'],
    [
      'Package',
      `${client.packageSpeed} (৳${netMonthlyBill}/মাস${discountApplied > 0 ? ` · -৳${discountApplied} ছাড়` : ''})`,
    ],
  ];

  details.forEach(([k, v], i) => {
    const y = 313 + i * 31;
    ctx.fillStyle = primaryDark;
    ctx.font = 'bold 17px "Hind Siliguri", Arial, sans-serif';
    ctx.fillText(k, 80, y);

    ctx.fillStyle = '#0f172a';
    drawFittedDetailText(
      ctx,
      `: ${String(v)}`,
      248,
      y,
      width - 248 - 74,
      i === 1 ? 'bold' : '600',
      i === 1 ? 18 : 17,
      12.5
    );
  });

  // Ledger Rows
  const ledgerRows: { label: string; value: string; bg?: string; color?: string; bold?: boolean }[] = [
    { label: 'Previous Due (পূর্ব বকেয়া)', value: `৳ ${previousDue}` },
    { label: `${currentMonth} Package Fee`, value: `৳ ${packageFee}` },
    ...(discountApplied > 0
      ? [
          {
            label: 'Admin Discount (মাসিক ছাড়)',
            value: `- ৳ ${discountApplied}`,
            bg: '#ecfdf5',
            color: '#047857',
            bold: true,
          },
        ]
      : []),
    ...(creditsApplied > 0
      ? [
          {
            label: 'Paid / Advance Adjusted (জমা সমন্বয়)',
            value: `- ৳ ${creditsApplied}`,
            bg: '#eff6ff',
            color: '#1d4ed8',
            bold: true,
          },
        ]
      : []),
    {
      label: 'Total Payable Due (মোট পরিশোধযোগ্য)',
      value: `৳ ${totalDue}`,
      bg: '#fee2e2',
      color: '#b91c1c',
      bold: true,
    },
    {
      label: 'bKash / Nagad Payment No',
      value: businessNumber,
      bg: '#fef3c7',
      color: '#92400e',
      bold: true,
    },
  ];

  const tableX = 56;
  const tableW = 540;
  let rowY = 538;

  ctx.fillStyle = primaryDark;
  roundRect(ctx, tableX, rowY, tableW, 40, 10);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 18px Arial, sans-serif';
  ctx.fillText('Due Bill Summary', tableX + 20, rowY + 26);
  ctx.textAlign = 'right';
  ctx.fillText('Amount', tableX + tableW - 20, rowY + 26);
  ctx.textAlign = 'left';
  rowY += 42;

  ledgerRows.forEach((row) => {
    const rowH = ledgerRows.length > 5 ? 44 : 48;
    ctx.fillStyle = row.bg || '#ffffff';
    ctx.fillRect(tableX, rowY, tableW, rowH);
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 1;
    ctx.strokeRect(tableX, rowY, tableW, rowH);

    ctx.fillStyle = row.color || '#1e293b';
    ctx.font = row.bold ? 'bold 16.5px "Hind Siliguri", Arial, sans-serif' : '600 16.5px "Hind Siliguri", Arial, sans-serif';
    ctx.fillText(row.label, tableX + 18, rowY + 29);

    ctx.textAlign = 'right';
    ctx.font = 'bold 19px Arial, sans-serif';
    ctx.fillText(row.value, tableX + tableW - 18, rowY + 29);
    ctx.textAlign = 'left';
    rowY += rowH;
  });

  // Right Side: Due Bill Badge + QR Code
  const sealCenterX = 728;
  const sealCenterY = 610;
  ctx.beginPath();
  ctx.arc(sealCenterX, sealCenterY, 74, 0, Math.PI * 2);
  ctx.fillStyle = '#dc2626';
  ctx.fill();
  ctx.setLineDash([7, 5]);
  ctx.strokeStyle = '#fecaca';
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.font = 'bold 16px Arial, sans-serif';
  ctx.fillText('TOTAL DUE', sealCenterX, sealCenterY - 18);
  ctx.font = 'bold 28px Arial, sans-serif';
  ctx.fillText(`৳${totalDue}`, sealCenterX, sealCenterY + 14);
  ctx.font = 'bold 14px "Hind Siliguri", Arial, sans-serif';
  ctx.fillText('বকেয়া বিল', sealCenterX, sealCenterY + 38);

  // Pay Now Pill
  ctx.fillStyle = '#fbbf24';
  roundRect(ctx, sealCenterX - 66, sealCenterY + 56, 132, 30, 15);
  ctx.fill();
  ctx.fillStyle = '#092b6b';
  ctx.font = 'bold 14px Arial, sans-serif';
  ctx.fillText('PLEASE PAY', sealCenterX, sealCenterY + 76);
  ctx.textAlign = 'left';

  // QR Code
  const qrPayload = JSON.stringify({
    org: 'SCN - Shilok Cable Network',
    type: 'BILL_DUE_NOTICE',
    clientId: client.id,
    clientName: client.clientName,
    pppoe: client.pppoeUsername,
    month: currentMonth,
    payableDue: `${totalDue} BDT`,
    payToBkashNagad: businessNumber,
  });

  const qrCanvas = document.createElement('canvas');
  await QRCode.toCanvas(qrCanvas, qrPayload, {
    width: 144,
    margin: 1,
    color: { dark: '#092b6b', light: '#ffffff' },
  });

  ctx.fillStyle = '#ffffff';
  roundRect(ctx, sealCenterX - 78, 712, 156, 176, 14);
  ctx.fill();
  ctx.strokeStyle = '#fdba74';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.drawImage(qrCanvas, sealCenterX - 72, 718, 144, 144);
  ctx.fillStyle = primaryDark;
  ctx.textAlign = 'center';
  ctx.font = 'bold 12px Arial, sans-serif';
  ctx.fillText('SCAN DUE DETAILS', sealCenterX, 878);
  ctx.textAlign = 'left';

  // Bottom Payment Instruction & Authorized Strip
  ctx.fillStyle = '#e6f0fa';
  roundRect(ctx, 56, 910, width - 112, 108, 16);
  ctx.fill();
  ctx.strokeStyle = '#93c5fd';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = '#b91c1c';
  ctx.font = 'bold 15px "Hind Siliguri", Arial, sans-serif';
  ctx.fillText('বিল পরিশোধের নিয়ম:', 80, 940);
  ctx.fillStyle = primaryDark;
  ctx.font = 'bold 17px "Hind Siliguri", Arial, sans-serif';
  ctx.fillText(`bKash / Nagad: ${businessNumber}`, 80, 968);
  ctx.fillStyle = '#334155';
  ctx.font = '600 13px "Hind Siliguri", Arial, sans-serif';
  ctx.fillText('রেফারেন্সে আপনার Client ID বা নাম লিখুন', 80, 994);

  ctx.fillStyle = accentSky;
  ctx.font = 'bold 14px Arial, sans-serif';
  ctx.fillText('Authorized By:', 460, 940);
  ctx.fillStyle = primaryDark;
  ctx.font = 'bold 20px Arial, sans-serif';
  ctx.fillText('MD. JABED Hossain', 460, 968);
  ctx.fillStyle = '#334155';
  ctx.font = '600 14px Arial, sans-serif';
  ctx.fillText(`Jabed Telecom, Shilok Bazer • ${businessNumber}`, 460, 994);

  const dataUrl = canvas.toDataURL('image/jpeg', 0.92);
  const base64 = dataUrl.split(',')[1] || '';
  const [blob, pngBlob] = await Promise.all([
    new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error('Failed to encode JPG'))),
        'image/jpeg',
        0.92
      );
    }),
    new Promise<Blob | undefined>((resolve) => {
      canvas.toBlob((b) => resolve(b || undefined), 'image/png');
    }),
  ]);

  const safeClient = client.clientName.replace(/[^a-zA-Z0-9\u0980-\u09FF_-]+/g, '_').slice(0, 24);
  const fileName = `SCN_DUE_${client.id}_${safeClient || 'Notice'}.jpg`;

  return { blob, pngBlob, dataUrl, base64, fileName };
}

export async function shareOrOpenWhatsAppWithDueCard(
  client: Client,
  currentMonth: string,
  businessNumber = '01815528967',
  preGenerated?: GeneratedReceiptImage | null,
  overridePhone?: string,
  options?: { customCaption?: string; preferShareSheet?: boolean }
): Promise<{ mode: 'web_share' | 'direct_wa' | 'wa_picker' | 'cancelled'; message: string }> {
  const generated = preGenerated || (await generateDueCardJpg(client, currentMonth, businessNumber));
  const baseCaption =
    options?.customCaption || buildDueWhatsAppCaption(client, currentMonth, businessNumber);
  const phone = resolveClientWhatsAppNumber(client, overridePhone);
  const searchPhone = formatLocalBdNumberForSearch(phone);

  // Only open OS Share Sheet when there's no phone number or user explicitly asks for Share Sheet
  const useShareSheet = !phone || Boolean(options?.preferShareSheet);
  const file = new File([generated.blob], generated.fileName, { type: 'image/jpeg' });
  if (
    useShareSheet &&
    typeof navigator !== 'undefined' &&
    typeof navigator.share === 'function' &&
    typeof navigator.canShare === 'function' &&
    navigator.canShare({ files: [file] })
  ) {
    if (searchPhone && navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(searchPhone).catch(() => {});
    }
    try {
      await navigator.share({
        title: `SCN Due Notice ${client.id}`,
        text: baseCaption,
        files: [file],
      });
      return {
        mode: 'web_share',
        message: searchPhone
          ? `বকেয়া কার্ড JPG ও টেক্সট শেয়ার করা হয়েছে! WhatsApp Search-এ Paste করুন (${searchPhone} কপি করা আছে)।`
          : 'Share থেকে সরাসরি বকেয়া পেমেন্ট কার্ড JPG পাঠানো হয়েছে!',
      };
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        return {
          mode: 'cancelled',
          message: 'শেয়ার বাতিল করা হয়েছে।',
        };
      }
      // Fallback to direct WhatsApp link
    }
  }

  // Copy PNG image while user gesture is active for direct chat paste
  const copiedToClipboard = await copyReceiptImageToClipboard(
    generated.dataUrl,
    generated.pngBlob
  );

  const caption = baseCaption;
  const shouldDownload = !copiedToClipboard || isCoarseTouchDevice();
  if (shouldDownload) {
    downloadReceiptBlob(generated.blob, generated.fileName);
  }

  const waUrl = buildDirectWhatsAppUrl(phone, caption);
  openExternalWhatsAppUrl(waUrl);

  if (phone) {
    return {
      mode: 'direct_wa',
      message:
        copiedToClipboard && !shouldDownload
          ? `গ্রাহকের চ্যাট (+${phone}) খোলা হয়েছে! মেসেজ বক্সে Ctrl+V (Paste) চাপলেই বকেয়া কার্ড JPG বসে যাবে, তারপর Send দিন।`
          : `গ্রাহকের চ্যাট (+${phone}) খোলা হয়েছে ও বকেয়া কার্ড JPG সেভ হয়েছে — চ্যাটে 📎 থেকে যুক্ত করুন অথবা "📸 JPG ছবিসহ WhatsApp" ব্যবহার করুন।`,
    };
  }

  return {
    mode: 'wa_picker',
    message:
      copiedToClipboard && !shouldDownload
        ? 'WhatsApp খোলা হয়েছে! গ্রাহকের চ্যাটে Ctrl+V (Paste) করে বকেয়া কার্ড পাঠান।'
        : 'WhatsApp খোলা হয়েছে ও বকেয়া কার্ড JPG সেভ হয়েছে — চ্যাটে 📎 থেকে যুক্ত করে পাঠান।',
  };
}

export async function sendWhatsAppDueCardViaServer(
  client: Client,
  currentMonth: string,
  businessNumber = '01815528967',
  overridePhone?: string,
  customCaption?: string
): Promise<{ ok: boolean; configured: boolean; message: string }> {
  const recipient = resolveClientWhatsAppNumber(client, overridePhone);
  if (!recipient) {
    return {
      ok: false,
      configured: true,
      message: 'গ্রাহকের মোবাইল নম্বর না থাকায় WhatsApp-এ পাঠানো যায়নি।',
    };
  }

  try {
    const { base64, fileName } = await generateDueCardJpg(client, currentMonth, businessNumber);
    const caption = customCaption || buildDueWhatsAppCaption(client, currentMonth, businessNumber);
    const res = await fetch('/api/whatsapp/send-receipt', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        to: recipient,
        businessNumber,
        imageBase64: base64,
        fileName,
        caption,
      }),
    });
    const data = (await res.json()) as { ok?: boolean; configured?: boolean; message?: string };
    return {
      ok: Boolean(data.ok),
      configured: data.configured !== false,
      message: data.message || 'WhatsApp স্ট্যাটাস অজানা।',
    };
  } catch {
    return {
      ok: false,
      configured: false,
      message: 'সার্ভারের সাথে সংযোগ করা যায়নি — ডিরেক্ট JPG শেয়ার ব্যবহার করুন।',
    };
  }
}

// ============== INSTITUTIONAL OFFICIAL BILL / INVOICE ==============

export interface InstitutionalBillExportPayload {
  client: Client;
  currentMonth: string;
  invoiceNo: string;
  issueDate: string; // formatted DD/MM/YYYY
  dueDate: string; // formatted DD/MM/YYYY
  billToName: string;
  billAddress?: string;
  attentionLine: string;
  subjectLine: string;
  dueMonthsSummary: string;
  officialMessage: string;
  items: InstitutionalBillLineItem[];
  totalPayable: number;
  businessNumber: string;
  showSeal?: boolean;
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const paragraphs = String(text || '').split('\n');
  const lines: string[] = [];
  for (const para of paragraphs) {
    const words = para.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      lines.push('');
      continue;
    }
    let current = words[0];
    for (let i = 1; i < words.length; i++) {
      const candidate = `${current} ${words[i]}`;
      if (ctx.measureText(candidate).width <= maxWidth) {
        current = candidate;
      } else {
        lines.push(current);
        current = words[i];
      }
    }
    lines.push(current);
  }
  return lines;
}

function drawScnOfficialSealOnCanvas(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius = 64,
  dateLabel = ''
) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate((-10 * Math.PI) / 180);
  ctx.globalAlpha = 0.88;

  const ink = '#1e3a8a';
  const inkSoft = '#1d4ed8';

  // Faint stamp background wash
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(239, 246, 255, 0.72)';
  ctx.fill();

  // Outer thick ring
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.strokeStyle = ink;
  ctx.lineWidth = 3.5;
  ctx.stroke();

  // Second fine ring
  ctx.beginPath();
  ctx.arc(0, 0, radius - 5, 0, Math.PI * 2);
  ctx.strokeStyle = inkSoft;
  ctx.lineWidth = 1.2;
  ctx.stroke();

  // Inner circle
  ctx.beginPath();
  ctx.arc(0, 0, radius - 22, 0, Math.PI * 2);
  ctx.setLineDash([4, 3]);
  ctx.strokeStyle = inkSoft;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.setLineDash([]);

  // Top curved-style header text & bottom location text
  ctx.fillStyle = ink;
  ctx.textAlign = 'center';
  ctx.font = 'bold 9.5px "Plus Jakarta Sans", Arial, sans-serif';
  ctx.fillText('SHILOK CABLE NETWORK', 0, -(radius - 16));
  ctx.font = 'bold 8.5px "Plus Jakarta Sans", Arial, sans-serif';
  ctx.fillText('SHILOK BAZAR • RANGUNIA', 0, radius - 10);

  // Center banner strip
  ctx.fillStyle = ink;
  roundRect(ctx, -(radius - 12), -14, (radius - 12) * 2, 24, 4);
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 13px "Plus Jakarta Sans", Arial, sans-serif';
  ctx.fillText('SCN OFFICIAL', 0, 3);

  ctx.fillStyle = '#b91c1c';
  ctx.font = 'bold 10px Arial, sans-serif';
  ctx.fillText('★ APPROVED BILL ★', 0, 24);

  if (dateLabel) {
    ctx.fillStyle = ink;
    ctx.font = 'bold 9px monospace';
    ctx.fillText(dateLabel, 0, -22);
  }

  ctx.restore();
}

export function buildInstitutionalBillCaption(payload: InstitutionalBillExportPayload): string {
  const { client, currentMonth, invoiceNo, billToName, billAddress, dueMonthsSummary, totalPayable, businessNumber, dueDate } =
    payload;
  const isDish = client.businessLine === 'dish';
  const fatherName =
    client.fatherName && client.fatherName.trim() !== '-' ? client.fatherName.trim() : '';
  const fullAddr = (billAddress && billAddress.trim()) || formatClientAddress(client);
  const lines = [
    `*SCN - SHILOK CABLE NETWORK*`,
    `📄 *প্রাতিষ্ঠানিক অফিশিয়াল বিল / INVOICE*`,
    ``,
    `🧾 বিল নং: *${invoiceNo}*`,
    `🏢 প্রাপক / প্রতিষ্ঠান: *${billToName}* (${client.id})`,
    ...(fatherName ? [`👨‍👦 পিতা / প্রতিনিধি: *${fatherName}*`] : []),
    `📍 ঠিকানা: ${fullAddr}`,
    `🔌 ${isDish ? 'কার্ড / লাইন' : 'IP / PPPoE'}: ${client.pppoeUsername}`,
    `📅 চলতি বিল মাস: *${currentMonth}*`,
    ...(dueMonthsSummary ? [`📌 বকেয়া মাসের বিবরণ: *${dueMonthsSummary}*`] : []),
    `💰 *সর্বমোট পরিশোধযোগ্য বিল: ৳${totalPayable}*`,
    `🗓 পরিশোধের শেষ তারিখ: ${dueDate}`,
    ``,
    `💳 পেমেন্ট মাধ্যম: নগদ অথবা বিকাশ/নগদ (*${businessNumber}*) — রেফারেন্সে Client ID (${client.id}) দিন।`,
    `🌐 ওয়েবসাইট ও অনলাইন বিল: ${getPublicWebsiteUrl()}`,
    `ধন্যবাদান্তে, MD. JABED Hossain • SCN (Jabed Telecom, Shilok Bazar)`,
  ];
  return lines.join('\n');
}

export async function generateInstitutionalBillJpg(
  payload: InstitutionalBillExportPayload
): Promise<GeneratedReceiptImage> {
  const {
    client,
    currentMonth,
    invoiceNo,
    issueDate,
    dueDate,
    billToName,
    billAddress,
    attentionLine,
    subjectLine,
    dueMonthsSummary,
    officialMessage,
    items,
    totalPayable,
    businessNumber,
    showSeal = true,
  } = payload;

  const width = 900;
  const height = 1240;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas context unavailable');
  }

  const isDish = client.businessLine === 'dish';
  const navy = '#0f2347';
  const royal = isDish ? '#5b21b6' : '#1e3a8a';

  // Crisp paper background
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);

  // Subtle formal outer border
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 2;
  ctx.strokeRect(26, 26, width - 52, height - 52);

  // Top navy letterhead bar
  ctx.fillStyle = navy;
  ctx.fillRect(26, 26, width - 52, 118);

  // Accent gold rule below header
  ctx.fillStyle = '#d97706';
  ctx.fillRect(26, 144, width - 52, 5);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 31px "Plus Jakarta Sans", Arial, sans-serif';
  ctx.fillText('SCN - SHILOK CABLE NETWORK', 54, 76);

  ctx.fillStyle = '#cbd5e1';
  ctx.font = '600 15px "Hind Siliguri", Arial, sans-serif';
  ctx.fillText(
    `${isDish ? 'Dish Cable TV & Satellite Service' : 'High-Speed Broadband Internet Service'} • Jabed Telecom, Shilok Bazar, Rangunia`,
    54,
    105
  );
  ctx.fillStyle = '#fbbf24';
  ctx.font = 'bold 14px Arial, sans-serif';
  ctx.fillText(`Hotline / bKash / Nagad: ${businessNumber}`, 54, 128);

  // Right Official Invoice Badge
  ctx.fillStyle = '#ffffff';
  roundRect(ctx, width - 252, 48, 198, 70, 8);
  ctx.fill();
  ctx.fillStyle = navy;
  ctx.textAlign = 'center';
  ctx.font = 'bold 18px "Plus Jakarta Sans", Arial, sans-serif';
  ctx.fillText('OFFICIAL BILL', width - 153, 79);
  ctx.fillStyle = '#b45309';
  ctx.font = 'bold 13px "Hind Siliguri", Arial, sans-serif';
  ctx.fillText('প্রাতিষ্ঠানিক ইনভয়েস', width - 153, 102);
  ctx.textAlign = 'left';

  // Meta Strip (Invoice No, Month, Issue Date, Due Date)
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(46, 166, width - 92, 74);
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(46, 166, width - 92, 74);

  const metaCols = [
    { label: 'INVOICE NO', value: invoiceNo, x: 64 },
    { label: 'BILLING MONTH', value: currentMonth, x: 300 },
    { label: 'ISSUE DATE', value: issueDate, x: 540 },
    { label: 'DUE DATE', value: dueDate, x: 705 },
  ];
  metaCols.forEach((m) => {
    ctx.fillStyle = '#64748b';
    ctx.font = 'bold 11px Arial, sans-serif';
    ctx.fillText(m.label, m.x, 191);
    ctx.fillStyle = navy;
    ctx.font = 'bold 16px "Hind Siliguri", Arial, sans-serif';
    ctx.fillText(m.value, m.x, 219);
  });

  // Two-column Client / Institution Info Box
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(46, 256, width - 92, 186);
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 1.2;
  ctx.strokeRect(46, 256, width - 92, 186);

  // Vertical divider inside info box
  ctx.beginPath();
  ctx.moveTo(485, 256);
  ctx.lineTo(485, 442);
  ctx.stroke();

  // Left: Bill To
  ctx.fillStyle = royal;
  ctx.font = 'bold 12px "Hind Siliguri", Arial, sans-serif';
  ctx.fillText('বিল প্রাপক (BILL TO):', 64, 282);

  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 20px "Hind Siliguri", Arial, sans-serif';
  ctx.fillText(billToName.slice(0, 34), 64, 310);

  ctx.fillStyle = '#334155';
  ctx.font = '600 13.5px "Hind Siliguri", Arial, sans-serif';
  ctx.fillText(`মনোযোগ / পদবি: ${attentionLine || 'হিসাবরক্ষণ / কর্তৃপক্ষ'}`.slice(0, 48), 64, 332);
  const fullAddr = (billAddress && billAddress.trim()) || formatClientAddress(client);
  const addrLines = wrapCanvasText(ctx, `ঠিকানা: ${fullAddr}`, 406).slice(0, 2);
  addrLines.forEach((line, idx) => {
    ctx.fillText(line, 64, 356 + idx * 19);
  });
  const afterAddrY = addrLines.length > 1 ? 399 : 382;
  ctx.fillText(`মোবাইল: ${client.mobile || '—'}`, 64, afterAddrY);
  if (client.fatherName && client.fatherName !== '-') {
    ctx.fillText(`পিতা / প্রতিনিধি: ${client.fatherName}`.slice(0, 46), 64, afterAddrY + 23);
  }

  // Right: Connection Info
  ctx.fillStyle = royal;
  ctx.font = 'bold 12px "Hind Siliguri", Arial, sans-serif';
  ctx.fillText('সংযোগ তথ্য (CONNECTION DETAILS):', 506, 282);

  const connRows: [string, string][] = [
    ['Client ID', client.id],
    [isDish ? 'Card / Line' : 'IP / PPPoE', `${client.pppoeUsername}${client.ipAddress && client.ipAddress !== client.pppoeUsername ? ` (${client.ipAddress})` : ''}`],
    ['Package', `${client.packageSpeed || (isDish ? 'Dish TV' : 'Broadband')} (৳${client.monthlyFee}/মাস)`],
    ['Status', client.status === 'active' ? 'ACTIVE (ON)' : 'INACTIVE (OFF)'],
    ['Collector', client.assignedCollectorId || 'C1'],
  ];
  connRows.forEach(([k, v], idx) => {
    const y = 310 + idx * 27;
    ctx.fillStyle = '#475569';
    ctx.font = 'bold 13px Arial, sans-serif';
    ctx.fillText(k, 506, y);
    ctx.fillStyle = '#0f172a';
    ctx.font = '600 13px "Hind Siliguri", monospace';
    ctx.fillText(`: ${String(v).slice(0, 28)}`, 595, y);
  });

  // Subject & Due Months Highlight Strip
  ctx.fillStyle = '#f1f5f9';
  ctx.fillRect(46, 456, width - 92, dueMonthsSummary ? 64 : 40);
  ctx.strokeStyle = '#cbd5e1';
  ctx.strokeRect(46, 456, width - 92, dueMonthsSummary ? 64 : 40);

  ctx.fillStyle = navy;
  ctx.font = 'bold 14px "Hind Siliguri", Arial, sans-serif';
  ctx.fillText(`বিষয়: ${subjectLine}`.slice(0, 86), 62, 480);

  if (dueMonthsSummary) {
    ctx.fillStyle = '#b91c1c';
    ctx.font = 'bold 13.5px "Hind Siliguri", Arial, sans-serif';
    ctx.fillText(`বকেয়া ও বিলিং মাসসমূহ: ${dueMonthsSummary}`.slice(0, 88), 62, 506);
  }

  // Itemized Ledger Table
  let tableY = dueMonthsSummary ? 536 : 512;
  const tableX = 46;
  const tableW = width - 92;

  ctx.fillStyle = navy;
  ctx.fillRect(tableX, tableY, tableW, 38);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 14px "Hind Siliguri", Arial, sans-serif';
  ctx.fillText('ক্রমিক', tableX + 16, tableY + 24);
  ctx.fillText('মাসের নাম (Month)', tableX + 86, tableY + 24);
  ctx.fillText('বিবরণ (Description)', tableX + 276, tableY + 24);
  ctx.textAlign = 'right';
  ctx.fillText('পরিমাণ (৳)', tableX + tableW - 18, tableY + 24);
  ctx.textAlign = 'left';
  tableY += 38;

  const displayItems = items.slice(0, 9);
  const rowH = displayItems.length > 6 ? 34 : 38;
  displayItems.forEach((item, idx) => {
    const isNegative = item.amount < 0;
    const isArrears = item.kind === 'arrears';
    ctx.fillStyle = isNegative ? '#ecfdf5' : isArrears ? '#fffbeb' : idx % 2 === 0 ? '#ffffff' : '#f8fafc';
    ctx.fillRect(tableX, tableY, tableW, rowH);
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 1;
    ctx.strokeRect(tableX, tableY, tableW, rowH);

    const textY = tableY + Math.round(rowH * 0.64);
    ctx.fillStyle = '#475569';
    ctx.font = 'bold 13px Arial, sans-serif';
    ctx.fillText(String(idx + 1).padStart(2, '0'), tableX + 20, textY);

    ctx.fillStyle = isArrears ? '#92400e' : '#0f172a';
    ctx.font = 'bold 14px "Hind Siliguri", Arial, sans-serif';
    ctx.fillText(item.monthLabel.slice(0, 22), tableX + 86, textY);

    ctx.fillStyle = isNegative ? '#047857' : '#334155';
    ctx.font = '600 13.5px "Hind Siliguri", Arial, sans-serif';
    ctx.fillText(item.description.slice(0, 44), tableX + 276, textY);

    ctx.textAlign = 'right';
    ctx.fillStyle = isNegative ? '#047857' : isArrears ? '#b45309' : '#0f172a';
    ctx.font = 'bold 15px Arial, sans-serif';
    const amtText = isNegative ? `- ৳ ${Math.abs(item.amount)}` : `৳ ${item.amount}`;
    ctx.fillText(amtText, tableX + tableW - 18, textY);
    ctx.textAlign = 'left';

    tableY += rowH;
  });

  // Grand Total Bar
  ctx.fillStyle = '#eff6ff';
  ctx.fillRect(tableX, tableY, tableW, 48);
  ctx.strokeStyle = navy;
  ctx.lineWidth = 1.5;
  ctx.strokeRect(tableX, tableY, tableW, 48);

  ctx.fillStyle = navy;
  ctx.font = 'bold 16px "Hind Siliguri", Arial, sans-serif';
  ctx.fillText('সর্বমোট পরিশোধযোগ্য বিল (Total Payable):', tableX + 18, tableY + 23);
  ctx.fillStyle = '#475569';
  ctx.font = '600 12px Arial, sans-serif';
  ctx.fillText(`In Words: ${amountToWordsEn(totalPayable)}`, tableX + 18, tableY + 40);

  ctx.textAlign = 'right';
  ctx.fillStyle = totalPayable > 0 ? '#b91c1c' : '#047857';
  ctx.font = 'bold 24px Arial, sans-serif';
  ctx.fillText(`৳ ${totalPayable}/-`, tableX + tableW - 18, tableY + 32);
  ctx.textAlign = 'left';

  // Official Message Box
  const msgY = Math.max(tableY + 62, 845);
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(46, msgY, width - 92, 118);
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 1;
  ctx.strokeRect(46, msgY, width - 92, 118);

  ctx.fillStyle = navy;
  ctx.font = 'bold 13px "Hind Siliguri", Arial, sans-serif';
  ctx.fillText('অফিশিয়াল বার্তা ও পেমেন্ট নির্দেশনা:', 62, msgY + 22);

  ctx.fillStyle = '#1e293b';
  ctx.font = '500 13.5px "Hind Siliguri", Arial, sans-serif';
  const wrappedLines = wrapCanvasText(ctx, officialMessage, width - 130).slice(0, 4);
  wrappedLines.forEach((line, i) => {
    ctx.fillText(line, 62, msgY + 46 + i * 20);
  });

  // Footer Zone: Payment Box (Left) + QR (Center-Left) + SCN Seal Stamp (Center-Right) + Signature (Right)
  const footerY = 1002;
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(46, footerY, width - 92, 168);
  ctx.strokeStyle = '#cbd5e1';
  ctx.strokeRect(46, footerY, width - 92, 168);

  // Payment Instructions
  ctx.fillStyle = navy;
  ctx.font = 'bold 13px "Hind Siliguri", Arial, sans-serif';
  ctx.fillText('পেমেন্ট মাধ্যম (Payment Info):', 64, footerY + 28);
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 15px monospace';
  ctx.fillText(`bKash / Nagad: ${businessNumber}`, 64, footerY + 54);
  ctx.fillStyle = '#475569';
  ctx.font = '500 12.5px "Hind Siliguri", Arial, sans-serif';
  ctx.fillText(`রেফারেন্সে Client ID (${client.id}) দিন।`, 64, footerY + 78);
  ctx.fillText('নগদ পরিশোধে অফিসিয়াল রশিদ নিন।', 64, footerY + 100);
  ctx.fillStyle = '#047857';
  ctx.font = 'bold 12px "Hind Siliguri", Arial, sans-serif';
  ctx.fillText('Jabed Telecom • Shilok Bazar', 64, footerY + 136);

  // QR Code
  const qrPayload = JSON.stringify({
    org: 'SCN - Shilok Cable Network',
    type: 'INSTITUTIONAL_BILL',
    invoiceNo,
    clientId: client.id,
    billTo: billToName,
    month: currentMonth,
    dueMonths: dueMonthsSummary,
    totalPayable: `${totalPayable} BDT`,
    payTo: businessNumber,
  });
  const qrCanvas = document.createElement('canvas');
  await QRCode.toCanvas(qrCanvas, qrPayload, {
    width: 112,
    margin: 1,
    color: { dark: navy, light: '#ffffff' },
  });
  ctx.drawImage(qrCanvas, 355, footerY + 18, 112, 112);
  ctx.fillStyle = '#475569';
  ctx.textAlign = 'center';
  ctx.font = 'bold 10.5px Arial, sans-serif';
  ctx.fillText('SCAN TO VERIFY', 411, footerY + 148);
  ctx.textAlign = 'left';

  // Official SCN Seal Stamp
  if (showSeal) {
    drawScnOfficialSealOnCanvas(ctx, 565, footerY + 84, 62, issueDate);
  }

  // Authorized Signature Block
  ctx.fillStyle = navy;
  ctx.textAlign = 'center';
  ctx.font = 'italic bold 25px Georgia, serif';
  ctx.fillText('Jabed Hossain', 752, footerY + 76);

  ctx.strokeStyle = navy;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(670, footerY + 92);
  ctx.lineTo(834, footerY + 92);
  ctx.stroke();

  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 13.5px Arial, sans-serif';
  ctx.fillText('MD. JABED Hossain', 752, footerY + 114);
  ctx.fillStyle = '#475569';
  ctx.font = '600 11.5px Arial, sans-serif';
  ctx.fillText('Proprietor • SCN Network', 752, footerY + 134);
  ctx.fillText(`Cell: ${businessNumber}`, 752, footerY + 152);
  ctx.textAlign = 'left';

  // Bottom bar
  ctx.fillStyle = navy;
  ctx.fillRect(26, height - 56, width - 52, 30);
  ctx.fillStyle = '#e2e8f0';
  ctx.font = '600 12px "Hind Siliguri", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(
    'SCN - Shilok Cable Network • নির্ধারিত তারিখের মধ্যে বিল পরিশোধের জন্য ধন্যবাদ',
    width / 2,
    height - 36
  );
  ctx.textAlign = 'left';

  const dataUrl = canvas.toDataURL('image/jpeg', 0.93);
  const base64 = dataUrl.split(',')[1] || '';
  const [blob, pngBlob] = await Promise.all([
    new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error('Failed to encode JPG'))),
        'image/jpeg',
        0.93
      );
    }),
    new Promise<Blob | undefined>((resolve) => {
      canvas.toBlob((b) => resolve(b || undefined), 'image/png');
    }),
  ]);

  const safeClient = billToName.replace(/[^a-zA-Z0-9\u0980-\u09FF_-]+/g, '_').slice(0, 24);
  const fileName = `SCN_BILL_${client.id}_${safeClient || 'Invoice'}.jpg`;

  return { blob, pngBlob, dataUrl, base64, fileName };
}

export async function shareOrOpenWhatsAppWithInstitutionalBill(
  payload: InstitutionalBillExportPayload,
  preGenerated?: GeneratedReceiptImage | null,
  overridePhone?: string,
  options?: { preferShareSheet?: boolean }
): Promise<{ mode: 'web_share' | 'direct_wa' | 'wa_picker' | 'cancelled'; message: string }> {
  const generated = preGenerated || (await generateInstitutionalBillJpg(payload));
  const caption = buildInstitutionalBillCaption(payload);
  const phone = resolveClientWhatsAppNumber(payload.client, overridePhone);
  const searchPhone = formatLocalBdNumberForSearch(phone);

  const useShareSheet = !phone || Boolean(options?.preferShareSheet);
  const file = new File([generated.blob], generated.fileName, { type: 'image/jpeg' });
  if (
    useShareSheet &&
    typeof navigator !== 'undefined' &&
    typeof navigator.share === 'function' &&
    typeof navigator.canShare === 'function' &&
    navigator.canShare({ files: [file] })
  ) {
    if (searchPhone && navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(searchPhone).catch(() => {});
    }
    try {
      await navigator.share({
        title: `SCN Official Bill ${payload.invoiceNo}`,
        text: caption,
        files: [file],
      });
      return {
        mode: 'web_share',
        message: searchPhone
          ? `অফিশিয়াল বিল JPG ও টেক্সট শেয়ার করা হয়েছে! WhatsApp Search-এ Paste করুন (${searchPhone} কপি করা আছে)।`
          : 'Share থেকে সরাসরি প্রাতিষ্ঠানিক বিল JPG পাঠানো হয়েছে!',
      };
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        return {
          mode: 'cancelled',
          message: 'শেয়ার বাতিল করা হয়েছে।',
        };
      }
    }
  }

  const copiedToClipboard = await copyReceiptImageToClipboard(
    generated.dataUrl,
    generated.pngBlob
  );
  const shouldDownload = !copiedToClipboard || isCoarseTouchDevice();
  if (shouldDownload) {
    downloadReceiptBlob(generated.blob, generated.fileName);
  }

  const waUrl = buildDirectWhatsAppUrl(phone, caption);
  openExternalWhatsAppUrl(waUrl);

  if (phone) {
    return {
      mode: 'direct_wa',
      message:
        copiedToClipboard && !shouldDownload
          ? `প্রতিষ্ঠানের চ্যাট (+${phone}) খোলা হয়েছে! মেসেজ বক্সে Ctrl+V (Paste) চাপলেই অফিশিয়াল বিল JPG যুক্ত হবে।`
          : `প্রতিষ্ঠানের চ্যাট (+${phone}) খোলা হয়েছে ও বিল JPG সেভ হয়েছে — চ্যাটে 📎 থেকে যুক্ত করুন অথবা "JPG Share" ব্যবহার করুন।`,
    };
  }

  return {
    mode: 'wa_picker',
    message:
      copiedToClipboard && !shouldDownload
        ? 'WhatsApp খোলা হয়েছে! চ্যাটে Ctrl+V (Paste) করে বিল JPG পাঠান।'
        : 'WhatsApp খোলা হয়েছে ও বিল JPG সেভ হয়েছে — চ্যাটে 📎 থেকে যুক্ত করে পাঠান।',
  };
}

export async function sendWhatsAppInstitutionalBillViaServer(
  payload: InstitutionalBillExportPayload,
  overridePhone?: string
): Promise<{ ok: boolean; configured: boolean; message: string }> {
  const recipient = resolveClientWhatsAppNumber(payload.client, overridePhone);
  if (!recipient) {
    return {
      ok: false,
      configured: true,
      message: 'গ্রাহকের মোবাইল নম্বর না থাকায় WhatsApp-এ পাঠানো যায়নি।',
    };
  }

  try {
    const { base64, fileName } = await generateInstitutionalBillJpg(payload);
    const caption = buildInstitutionalBillCaption(payload);
    const res = await fetch('/api/whatsapp/send-receipt', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        to: recipient,
        businessNumber: payload.businessNumber,
        imageBase64: base64,
        fileName,
        caption,
      }),
    });
    const data = (await res.json()) as { ok?: boolean; configured?: boolean; message?: string };
    return {
      ok: Boolean(data.ok),
      configured: data.configured !== false,
      message: data.message || 'WhatsApp স্ট্যাটাস অজানা।',
    };
  } catch {
    return {
      ok: false,
      configured: false,
      message: 'সার্ভারের সাথে সংযোগ করা যায়নি — ডিরেক্ট JPG শেয়ার ব্যবহার করুন।',
    };
  }
}

// ============== NEW CLIENT WELCOME CARD & CLIENT APP QR ==============

const BN_DIGIT_CHARS = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];
const BN_MONTH_NAMES = [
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
];

function toBengaliDigits(value: string | number): string {
  return String(value).replace(/[0-9]/g, (d) => BN_DIGIT_CHARS[Number(d)] ?? d);
}

export function getClientAppDownloadUrl(): string {
  if (typeof window !== 'undefined' && window.location?.origin) {
    return `${window.location.origin}/client/`;
  }
  return '/client/';
}

export function formatConnectionDateTimeBn(client: Client): {
  dateBn: string;
  timeBn: string;
  combinedBn: string;
  rawDate: string;
  rawTime: string;
} {
  let rawDate = (client.connectionDate || '').trim();
  if (!rawDate && client.connectedAt) {
    const parsed = new Date(client.connectedAt);
    if (!Number.isNaN(parsed.getTime())) {
      rawDate = `${parsed.getFullYear()}-${String(parsed.getMonth() + 1).padStart(2, '0')}-${String(
        parsed.getDate()
      ).padStart(2, '0')}`;
    }
  }
  if (!rawDate) {
    const now = new Date();
    rawDate = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
      now.getDate()
    ).padStart(2, '0')}`;
  }

  let dateBn = rawDate;
  const dateMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(rawDate);
  if (dateMatch) {
    const year = dateMatch[1];
    const monthIdx = Number(dateMatch[2]) - 1;
    const day = String(Number(dateMatch[3]));
    const monthLabel = BN_MONTH_NAMES[monthIdx] || dateMatch[2];
    dateBn = `${toBengaliDigits(day)} ${monthLabel} ${toBengaliDigits(year)}`;
  }

  let rawTime = (client.connectionTime || '').trim();
  if (!rawTime && client.connectedAt) {
    const parsed = new Date(client.connectedAt);
    if (!Number.isNaN(parsed.getTime())) {
      rawTime = `${String(parsed.getHours()).padStart(2, '0')}:${String(
        parsed.getMinutes()
      ).padStart(2, '0')}`;
    }
  }

  let timeBn = '';
  const timeMatch = /^(\d{1,2}):(\d{2})/.exec(rawTime);
  if (timeMatch) {
    const h24 = Number(timeMatch[1]);
    const mins = Number(timeMatch[2]);
    if (h24 >= 0 && h24 <= 23 && mins >= 0 && mins <= 59) {
      let period = 'রাত';
      if (h24 >= 4 && h24 < 6) period = 'ভোর';
      else if (h24 >= 6 && h24 < 12) period = 'সকাল';
      else if (h24 >= 12 && h24 < 15) period = 'দুপুর';
      else if (h24 >= 15 && h24 < 18) period = 'বিকাল';
      else if (h24 >= 18 && h24 < 20) period = 'সন্ধ্যা';

      const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
      const hStr = toBengaliDigits(String(h12).padStart(2, '0'));
      const mStr = toBengaliDigits(String(mins).padStart(2, '0'));
      timeBn = `${period} ${hStr}:${mStr} মি.`;
    }
  }

  const combinedBn = timeBn ? `${dateBn} · ${timeBn}` : dateBn;
  return { dateBn, timeBn, combinedBn, rawDate, rawTime };
}

export function getDefaultWelcomeGreeting(client: Client): string {
  const isDish = client.businessLine === 'dish';
  return `সম্মানিত ${client.clientName}, আমাদের ${
    isDish ? 'ডিশ ক্যাবল টিভি' : 'হাই-স্পিড ওয়াইফাই ইন্টারনেট'
  } পরিবারে যুক্ত হওয়ার জন্য আপনাকে আন্তরিক অভিনন্দন ও শুভেচ্ছা! নিরবচ্ছিন্ন ও মানসম্মত সেবা দিতে আমরা সর্বদা প্রতিশ্রুতিবদ্ধ।`;
}

export function buildWelcomeWhatsAppCaption(
  client: Client,
  businessNumber = '01815528967',
  clientAppUrl = getClientAppDownloadUrl(),
  customGreeting?: string
): string {
  const isDish = client.businessLine === 'dish';
  const netMonthly = getEffectiveMonthlyBill(client);
  const discountAmt = client.status === 'active' ? getClientDiscountAmount(client) : 0;
  const dateTime = formatConnectionDateTimeBn(client);
  const greeting = (customGreeting || '').trim() || getDefaultWelcomeGreeting(client);
  const fullAddress = formatClientAddress(client);
  const fatherName =
    client.fatherName && client.fatherName.trim() !== '-' ? client.fatherName.trim() : '';

  const lines = [
    `🎉 *SCN - Shilok Cable Network*-এ আপনাকে আন্তরিক স্বাগতম!`,
    `${greeting}`,
    ``,
    `🕒 *সংযোগের তারিখ ও সময়:* ${dateTime.combinedBn}`,
    ``,
    `📋 *আপনার সংযোগের বিস্তারিত তথ্য:*`,
    `🆔 গ্রাহক আইডি (Client ID): *${client.id}*`,
    `👤 গ্রাহকের নাম: *${client.clientName}*`,
    ...(fatherName ? [`👨‍👦 পিতা / স্বামীর নাম: *${fatherName}*`] : []),
    `🔌 ${isDish ? 'কার্ড / লাইন নং' : 'IP / PPPoE ইউজার'}: *${client.pppoeUsername || client.ipAddress}*`,
    `📦 প্যাকেজ ও মাসিক বিল: *${client.packageSpeed}* (৳${netMonthly}/মাস${
      discountAmt > 0 ? `, -৳${discountAmt} ছাড়` : ''
    })`,
    `📍 এলাকা ও ঠিকানা: ${fullAddress}`,
    ...(client.mobile && client.mobile !== '-' ? [`📱 মোবাইল: ${client.mobile}`] : []),
    ...(!isDish && client.router?.wifiSsid ? [`📶 WiFi নাম (SSID): ${client.router.wifiSsid}`] : []),
    ``,
    `📲 *আমাদের SCN Client অ্যাপ ডাউনলোড / ইনস্টল করুন:*`,
    `🔗 অ্যাপ লিংক: ${clientAppUrl}`,
    `💡 Chrome ব্রাউজারে লিংকটি খুলে *"Install App / Add to Home Screen"* চাপলেই অ্যাপটি ফোনে ইনস্টল হয়ে যাবে।`,
    `🔐 *লগইন:* আপনার *গ্রাহক আইডি (${client.id})* অথবা *মোবাইল নম্বর* দিয়ে অ্যাপে প্রবেশ করে মাসিক বিল, রশিদ ও সাপোর্ট সেবা নিতে পারবেন।`,
    ``,
    `💳 বিকাশ / নগদ পেমেন্ট ও ২৪/৭ হটলাইন: *${businessNumber}*`,
    `🌐 ওয়েবসাইট ও প্যাকেজসমূহ: ${getPublicWebsiteUrl()}`,
    `ধন্যবাদান্তে — *MD. JABED Hossain* (Jabed Telecom, Shilok Bazar, Rangunia)`,
  ];

  return lines.join('\n');
}

export async function generateWelcomeCardJpg(
  client: Client,
  businessNumber = '01815528967',
  clientAppUrl = getClientAppDownloadUrl(),
  customGreeting?: string
): Promise<GeneratedReceiptImage> {
  const width = 900;
  const height = 1200;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas context unavailable');
  }

  const isDish = client.businessLine === 'dish';
  const primaryDark = isDish ? '#3b0764' : '#092b6b';
  const primaryMid = isDish ? '#6d28d9' : '#0284c7';
  const accentEmerald = '#059669';

  const netMonthly = getEffectiveMonthlyBill(client);
  const discountAmt = client.status === 'active' ? getClientDiscountAmount(client) : 0;
  const dateTime = formatConnectionDateTimeBn(client);
  const greeting = (customGreeting || '').trim() || getDefaultWelcomeGreeting(client);
  const fullAddress = formatClientAddress(client);

  // Canvas Outer Background
  ctx.fillStyle = '#f1f5f9';
  ctx.fillRect(0, 0, width, height);

  // Main Card Shell
  ctx.fillStyle = '#ffffff';
  roundRect(ctx, 26, 26, width - 52, height - 52, 26);
  ctx.fill();
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Top Header Gradient
  const hdrGrad = ctx.createLinearGradient(26, 26, width - 26, 180);
  hdrGrad.addColorStop(0, primaryDark);
  hdrGrad.addColorStop(1, primaryMid);
  ctx.fillStyle = hdrGrad;
  roundRect(ctx, 26, 26, width - 52, 162, 24);
  ctx.fill();
  ctx.fillRect(26, 130, width - 52, 58);

  // Brand Title
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 32px "Plus Jakarta Sans", Arial, sans-serif';
  ctx.fillText('SCN - SHILOK CABLE NETWORK', 60, 82);

  ctx.fillStyle = '#fde047';
  ctx.font = 'bold 21px "Hind Siliguri", Arial, sans-serif';
  ctx.fillText(
    `নতুন সংযোগে আন্তরিক অভিনন্দন ও স্বাগতম • ${
      isDish ? 'Dish Cable TV' : 'WiFi Broadband'
    }`,
    60,
    120
  );

  ctx.fillStyle = '#e0f2fe';
  ctx.font = '600 15px "Hind Siliguri", Arial, sans-serif';
  ctx.fillText('Jabed Telecom, School Market, Shilok Bazar, Rangunia', 60, 152);

  // Welcome Pill in Header
  ctx.fillStyle = accentEmerald;
  roundRect(ctx, width - 246, 54, 188, 44, 10);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 16px "Plus Jakarta Sans", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('WELCOME TO SCN', width - 152, 82);
  ctx.textAlign = 'left';

  // Connection Date & Time Strip
  ctx.fillStyle = '#ecfdf5';
  roundRect(ctx, 54, 210, width - 108, 72, 14);
  ctx.fill();
  ctx.strokeStyle = '#6ee7b7';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = '#065f46';
  ctx.font = 'bold 14px "Hind Siliguri", Arial, sans-serif';
  ctx.fillText('সংযোগ চালুর তারিখ ও সময় (Connection Date & Time):', 78, 236);

  ctx.fillStyle = '#064e3b';
  ctx.font = 'bold 21px "Hind Siliguri", Arial, sans-serif';
  ctx.fillText(dateTime.combinedBn, 78, 266);

  // Status tag on right of strip
  ctx.fillStyle = client.status === 'active' ? '#059669' : '#d97706';
  roundRect(ctx, width - 210, 228, 134, 36, 10);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.font = 'bold 15px Arial, sans-serif';
  ctx.fillText(client.status === 'active' ? 'CONNECTED' : 'REGISTERED', width - 143, 251);
  ctx.textAlign = 'left';

  // Official Welcome Greeting Box
  ctx.fillStyle = '#f8fafc';
  roundRect(ctx, 54, 300, width - 108, 128, 16);
  ctx.fill();
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = primaryDark;
  ctx.font = 'bold 16px "Hind Siliguri", Arial, sans-serif';
  ctx.fillText('প্রতিষ্ঠানের পক্ষ থেকে শুভেচ্ছা বার্তা:', 78, 330);

  ctx.fillStyle = '#1e293b';
  ctx.font = '600 17px "Hind Siliguri", Arial, sans-serif';
  const greetingLines = wrapCanvasText(ctx, greeting, width - 160).slice(0, 3);
  greetingLines.forEach((line, idx) => {
    ctx.fillText(line, 78, 360 + idx * 26);
  });

  // Client & Connection Details Card
  const detailsCardY = 442;
  const detailsCardH = 286;
  ctx.fillStyle = '#f8fbff';
  roundRect(ctx, 54, detailsCardY, width - 108, detailsCardH, 16);
  ctx.fill();
  ctx.strokeStyle = '#bfdbfe';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = primaryDark;
  ctx.font = 'bold 17px "Hind Siliguri", Arial, sans-serif';
  ctx.fillText('সংযোগ ও প্যাকেজের বিস্তারিত (Connection Details):', 78, detailsCardY + 30);

  const fatherDisplay =
    client.fatherName && client.fatherName.trim() !== '-' ? client.fatherName.trim() : '—';

  const infoRows: [string, string][] = [
    ['গ্রাহক আইডি (Client ID)', client.id],
    ['গ্রাহকের নাম', client.clientName],
    ['পিতা / স্বামীর নাম', fatherDisplay],
    [
      isDish ? 'কার্ড / লাইন নং' : 'IP / PPPoE ইউজার',
      `${client.pppoeUsername || '—'}${
        client.ipAddress && client.ipAddress !== client.pppoeUsername
          ? ` (${client.ipAddress})`
          : ''
      }`,
    ],
    [
      'প্যাকেজ ও মাসিক বিল',
      `${client.packageSpeed} · ৳${netMonthly}/মাস${discountAmt > 0 ? ` (-৳${discountAmt} ছাড়)` : ''}`,
    ],
    ['এলাকা ও ঠিকানা', fullAddress],
    [
      'মোবাইল ও নেটওয়ার্ক',
      `${client.mobile && client.mobile !== '-' ? client.mobile : '—'}${
        !isDish && client.router?.wifiSsid ? `  •  WiFi: ${client.router.wifiSsid}` : ''
      }`,
    ],
  ];

  infoRows.forEach(([label, val], i) => {
    const y = detailsCardY + 62 + i * 32;
    ctx.fillStyle = '#334155';
    ctx.font = 'bold 15.5px "Hind Siliguri", Arial, sans-serif';
    ctx.fillText(label, 78, y);

    ctx.fillStyle = i === 0 ? primaryDark : '#0f172a';
    drawFittedDetailText(
      ctx,
      `: ${String(val)}`,
      284,
      y,
      width - 284 - 72,
      i === 0 || i === 1 ? 'bold' : '600',
      i === 0 || i === 1 ? 17 : 15.5,
      12
    );
  });

  // SCN Client App Download & Scannable QR Section
  const appBoxY = 744;
  const appBoxH = 258;
  ctx.fillStyle = '#faf5ff';
  roundRect(ctx, 54, appBoxY, width - 108, appBoxH, 18);
  ctx.fill();
  ctx.strokeStyle = '#d8b4fe';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = '#4c1d95';
  ctx.font = 'bold 21px "Hind Siliguri", Arial, sans-serif';
  ctx.fillText('SCN Client App ডাউনলোড ও ব্যবহার নির্দেশিকা', 78, appBoxY + 38);

  ctx.fillStyle = '#3b0764';
  ctx.font = '600 15.5px "Hind Siliguri", Arial, sans-serif';
  ctx.fillText('১. ডানপাশের QR কোড স্ক্যান করুন অথবা নিচের লিংকে যান।', 78, appBoxY + 72);
  ctx.fillText('২. Chrome ব্রাউজারে "Install App / Add to Home Screen" চাপুন।', 78, appBoxY + 98);
  ctx.fillText(
    `৩. আপনার গ্রাহক আইডি (${client.id}) বা মোবাইল নং দিয়ে লগইন করে`,
    78,
    appBoxY + 124
  );
  ctx.fillText('    মাসিক বিল, রশিদ ও ২৪/৭ সাপোর্ট টিকেট দেখুন।', 78, appBoxY + 148);

  // URL box inside App section
  ctx.fillStyle = '#ffffff';
  roundRect(ctx, 78, appBoxY + 170, 505, 56, 12);
  ctx.fill();
  ctx.strokeStyle = '#c084fc';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = '#6b21a8';
  ctx.font = 'bold 12px Arial, sans-serif';
  ctx.fillText('CLIENT APP DOWNLOAD LINK:', 94, appBoxY + 190);
  ctx.fillStyle = '#1e1b4b';
  ctx.font = 'bold 15px monospace';
  ctx.fillText(clientAppUrl.slice(0, 48), 94, appBoxY + 213);

  // QR Code on right side of App Section
  const qrCanvas = document.createElement('canvas');
  await QRCode.toCanvas(qrCanvas, clientAppUrl, {
    width: 176,
    margin: 1,
    color: { dark: '#3b0764', light: '#ffffff' },
    errorCorrectionLevel: 'M',
  });

  const qrBoxX = width - 266;
  const qrBoxY = appBoxY + 20;
  ctx.fillStyle = '#ffffff';
  roundRect(ctx, qrBoxX, qrBoxY, 192, 218, 14);
  ctx.fill();
  ctx.strokeStyle = '#a855f7';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.drawImage(qrCanvas, qrBoxX + 8, qrBoxY + 8, 176, 176);
  ctx.fillStyle = '#4c1d95';
  ctx.textAlign = 'center';
  ctx.font = 'bold 13px "Hind Siliguri", Arial, sans-serif';
  ctx.fillText('স্ক্যান করে অ্যাপ নিন', qrBoxX + 96, qrBoxY + 204);
  ctx.textAlign = 'left';

  // Bottom Authorized & Support Strip
  const footY = 1024;
  ctx.fillStyle = '#e6f0fa';
  roundRect(ctx, 54, footY, width - 108, 100, 16);
  ctx.fill();
  ctx.strokeStyle = '#93c5fd';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = primaryDark;
  ctx.font = 'bold 15px "Hind Siliguri", Arial, sans-serif';
  ctx.fillText('বিল পেমেন্ট ও ২৪/৭ সাপোর্ট:', 78, footY + 32);
  ctx.font = 'bold 19px monospace';
  ctx.fillText(`bKash / Nagad / Call: ${businessNumber}`, 78, footY + 60);
  ctx.fillStyle = '#334155';
  ctx.font = '600 13px "Hind Siliguri", Arial, sans-serif';
  ctx.fillText('Jabed Telecom, School Market, Shilok Bazar, Rangunia', 78, footY + 84);

  ctx.fillStyle = primaryDark;
  ctx.textAlign = 'center';
  ctx.font = 'italic bold 24px Georgia, serif';
  ctx.fillText('Jabed Hossain', width - 155, footY + 42);
  ctx.strokeStyle = primaryDark;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(width - 230, footY + 52);
  ctx.lineTo(width - 80, footY + 52);
  ctx.stroke();
  ctx.font = 'bold 13px Arial, sans-serif';
  ctx.fillText('MD. JABED Hossain', width - 155, footY + 72);
  ctx.fillStyle = '#475569';
  ctx.font = '600 11.5px Arial, sans-serif';
  ctx.fillText('Proprietor • SCN Network', width - 155, footY + 88);
  ctx.textAlign = 'left';

  // Navy Footer Bar
  ctx.fillStyle = primaryDark;
  ctx.fillRect(26, height - 56, width - 52, 30);
  ctx.fillStyle = '#e2e8f0';
  ctx.font = '600 12px "Hind Siliguri", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(
    'SCN - Shilok Cable Network • আমাদের সাথে থাকার জন্য আন্তরিক ধন্যবাদ',
    width / 2,
    height - 36
  );
  ctx.textAlign = 'left';

  const dataUrl = canvas.toDataURL('image/jpeg', 0.93);
  const base64 = dataUrl.split(',')[1] || '';
  const [blob, pngBlob] = await Promise.all([
    new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error('Failed to encode JPG'))),
        'image/jpeg',
        0.93
      );
    }),
    new Promise<Blob | undefined>((resolve) => {
      canvas.toBlob((b) => resolve(b || undefined), 'image/png');
    }),
  ]);

  const safeClient = client.clientName.replace(/[^a-zA-Z0-9\u0980-\u09FF_-]+/g, '_').slice(0, 24);
  const fileName = `SCN_WELCOME_${client.id}_${safeClient || 'Client'}.jpg`;

  return { blob, pngBlob, dataUrl, base64, fileName };
}

export async function shareOrOpenWhatsAppWithWelcomeCard(
  client: Client,
  businessNumber = '01815528967',
  clientAppUrl = getClientAppDownloadUrl(),
  preGenerated?: GeneratedReceiptImage | null,
  overridePhone?: string,
  options?: { customGreeting?: string; preferShareSheet?: boolean }
): Promise<{ mode: 'web_share' | 'direct_wa' | 'wa_picker' | 'cancelled'; message: string }> {
  const generated =
    preGenerated ||
    (await generateWelcomeCardJpg(
      client,
      businessNumber,
      clientAppUrl,
      options?.customGreeting
    ));
  const caption = buildWelcomeWhatsAppCaption(
    client,
    businessNumber,
    clientAppUrl,
    options?.customGreeting
  );
  const phone = resolveClientWhatsAppNumber(client, overridePhone);
  const searchPhone = formatLocalBdNumberForSearch(phone);

  const useShareSheet = !phone || Boolean(options?.preferShareSheet);
  const file = new File([generated.blob], generated.fileName, { type: 'image/jpeg' });
  if (
    useShareSheet &&
    typeof navigator !== 'undefined' &&
    typeof navigator.share === 'function' &&
    typeof navigator.canShare === 'function' &&
    navigator.canShare({ files: [file] })
  ) {
    if (searchPhone && navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(searchPhone).catch(() => {});
    }
    try {
      await navigator.share({
        title: `Welcome to SCN - ${client.clientName}`,
        text: caption,
        files: [file],
      });
      return {
        mode: 'web_share',
        message: searchPhone
          ? `স্বাগতম কার্ড JPG ও App লিংক শেয়ার করা হয়েছে! WhatsApp Search-এ Paste করুন (${searchPhone} কপি করা আছে)।`
          : 'Share থেকে সরাসরি স্বাগতম কার্ড JPG ও App লিংক পাঠানো হয়েছে!',
      };
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        return {
          mode: 'cancelled',
          message: 'শেয়ার বাতিল করা হয়েছে।',
        };
      }
    }
  }

  const copiedToClipboard = await copyReceiptImageToClipboard(
    generated.dataUrl,
    generated.pngBlob
  );
  const shouldDownload = !copiedToClipboard || isCoarseTouchDevice();
  if (shouldDownload) {
    downloadReceiptBlob(generated.blob, generated.fileName);
  }

  const waUrl = buildDirectWhatsAppUrl(phone, caption);
  openExternalWhatsAppUrl(waUrl);

  if (phone) {
    return {
      mode: 'direct_wa',
      message:
        copiedToClipboard && !shouldDownload
          ? `গ্রাহকের চ্যাট (+${phone}) খোলা হয়েছে! শুভেচ্ছা মেসেজ ও App লিংক তৈরি আছে — Ctrl+V (Paste) করলে Welcome QR কার্ড JPG যুক্ত হবে।`
          : `গ্রাহকের চ্যাট (+${phone}) খোলা হয়েছে ও Welcome QR কার্ড JPG সেভ হয়েছে — চ্যাটে 📎 থেকে যুক্ত করুন অথবা "JPG Share" ব্যবহার করুন।`,
    };
  }

  return {
    mode: 'wa_picker',
    message:
      copiedToClipboard && !shouldDownload
        ? 'WhatsApp খোলা হয়েছে! গ্রাহকের চ্যাটে Ctrl+V (Paste) করে স্বাগতম কার্ড JPG পাঠান।'
        : 'WhatsApp খোলা হয়েছে ও স্বাগতম কার্ড JPG সেভ হয়েছে — চ্যাটে 📎 থেকে যুক্ত করে পাঠান।',
  };
}

export async function sendWhatsAppWelcomeCardViaServer(
  client: Client,
  businessNumber = '01815528967',
  clientAppUrl = getClientAppDownloadUrl(),
  overridePhone?: string,
  customGreeting?: string
): Promise<{ ok: boolean; configured: boolean; message: string }> {
  const recipient = resolveClientWhatsAppNumber(client, overridePhone);
  if (!recipient) {
    return {
      ok: false,
      configured: true,
      message: 'গ্রাহকের মোবাইল নম্বর না থাকায় WhatsApp-এ স্বাগতম মেসেজ পাঠানো যায়নি।',
    };
  }

  try {
    const { base64, fileName } = await generateWelcomeCardJpg(
      client,
      businessNumber,
      clientAppUrl,
      customGreeting
    );
    const caption = buildWelcomeWhatsAppCaption(
      client,
      businessNumber,
      clientAppUrl,
      customGreeting
    );
    const res = await fetch('/api/whatsapp/send-receipt', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        to: recipient,
        businessNumber,
        imageBase64: base64,
        fileName,
        caption,
      }),
    });
    const data = (await res.json()) as { ok?: boolean; configured?: boolean; message?: string };
    return {
      ok: Boolean(data.ok),
      configured: data.configured !== false,
      message: data.message || 'WhatsApp স্ট্যাটাস অজানা।',
    };
  } catch {
    return {
      ok: false,
      configured: false,
      message: 'সার্ভারের সাথে সংযোগ করা যায়নি — ডিরেক্ট WhatsApp শেয়ার ব্যবহার করুন।',
    };
  }
}
