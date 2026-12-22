import QRCode from 'qrcode';
import { WebsiteSettings } from '../types/isp';
import { getPublicWebsiteUrl } from './storage';
import heroFiberImg from '../assets/images/scn_hero_fiber_1797856350389.jpg';
import offerRouterImg from '../assets/images/scn_offer_router_1797856352180.jpg';
import ftpEntertainmentImg from '../assets/images/scn_ftp_entertainment_1797856352924.jpg';
import fiberNetworkImg from '../assets/images/scn_fiber_network_1797856350405.jpg';

export type PromoCardId = 'packages' | 'offer' | 'payment' | 'ftp' | 'coverage';
export type PromoCardRatio = 'square' | 'portrait';

export interface PromoCardMeta {
  id: PromoCardId;
  label: string;
  shortDesc: string;
  badge: string;
  accentHex: string;
  imageUrl: string;
}

export const PROMO_CARD_TEMPLATES: PromoCardMeta[] = [
  {
    id: 'packages',
    label: 'WiFi ও Dish প্যাকেজ',
    shortDesc: 'সব প্যাকেজের স্পিড ও মাসিক ফি',
    badge: 'প্যাকেজ তালিকা',
    accentHex: '#38bdf8',
    imageUrl: heroFiberImg,
  },
  {
    id: 'offer',
    label: 'বিশেষ অফার কার্ড',
    shortDesc: 'ডিশ বান্ডেল ও ফ্রি সেটআপ অফার',
    badge: 'সীমিত সময়ের অফার',
    accentHex: '#fbbf24',
    imageUrl: offerRouterImg,
  },
  {
    id: 'payment',
    label: 'অনলাইন বিল পেমেন্ট',
    shortDesc: 'bKash, Nagad ও Rocket নম্বর',
    badge: 'সহজ পেমেন্ট',
    accentHex: '#34d399',
    imageUrl: heroFiberImg,
  },
  {
    id: 'ftp',
    label: 'FTP মুভি ও লাইভ টিভি',
    shortDesc: 'বিনামূল্যে বিনোদন সার্ভার',
    badge: 'ফ্রি বিনোদন',
    accentHex: '#f472b6',
    imageUrl: ftpEntertainmentImg,
  },
  {
    id: 'coverage',
    label: 'কভারেজ ও নতুন সংযোগ',
    shortDesc: 'এলাকা তালিকা ও হটলাইন',
    badge: 'নতুন সংযোগ',
    accentHex: '#60a5fa',
    imageUrl: fiberNetworkImg,
  },
];

export interface RenderPromoCardOptions {
  cardId: PromoCardId;
  ratio: PromoCardRatio;
  settings: WebsiteSettings;
  hotlineNumber: string;
  paymentNumber: string;
  areas: string[];
  activeClientCount: number;
  customHeadline?: string;
  customSubtext?: string;
}

export interface RenderedPromoCard {
  blob: Blob;
  dataUrl: string;
  fileName: string;
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number
) {
  const imgRatio = img.width / img.height;
  const boxRatio = w / h;
  let sx = 0;
  let sy = 0;
  let sw = img.width;
  let sh = img.height;
  if (imgRatio > boxRatio) {
    sw = img.height * boxRatio;
    sx = (img.width - sw) / 2;
  } else {
    sh = img.width / boxRatio;
    sy = (img.height - sh) / 2;
  }
  ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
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

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines = 4
): string[] {
  const words = text.replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = words[0];

  for (let i = 1; i < words.length; i++) {
    const next = `${current} ${words[i]}`;
    if (ctx.measureText(next).width <= maxWidth) {
      current = next;
    } else {
      lines.push(current);
      current = words[i];
      if (lines.length === maxLines - 1) break;
    }
  }
  if (lines.length < maxLines) {
    lines.push(current);
  }
  // Truncate last line neatly if overflow
  const lastIdx = lines.length - 1;
  if (lastIdx >= 0 && ctx.measureText(lines[lastIdx]).width > maxWidth) {
    let trimmed = lines[lastIdx];
    while (trimmed.length > 3 && ctx.measureText(`${trimmed}...`).width > maxWidth) {
      trimmed = trimmed.slice(0, -1);
    }
    lines[lastIdx] = `${trimmed}...`;
  }
  return lines;
}

function drawScnLogoBadge(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
  ctx.save();
  roundRect(ctx, x, y, w, h, 18);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(191, 219, 254, 0.9)';
  ctx.stroke();

  // Scale internal 120x75 logo coordinates inside badge
  const scaleX = (w - 16) / 120;
  const scaleY = (h - 10) / 75;
  ctx.translate(x + 8, y + 5);
  ctx.scale(scaleX, scaleY);

  // Upper red arc
  ctx.beginPath();
  ctx.moveTo(12, 42);
  ctx.bezierCurveTo(25, 14, 70, 10, 90, 16);
  ctx.bezierCurveTo(65, 6, 18, 12, 8, 44);
  ctx.closePath();
  ctx.fillStyle = '#ef4444';
  ctx.fill();

  // Lower blue arc
  ctx.beginPath();
  ctx.moveTo(10, 58);
  ctx.bezierCurveTo(35, 72, 85, 70, 108, 52);
  ctx.bezierCurveTo(80, 65, 35, 66, 12, 52);
  ctx.closePath();
  ctx.fillStyle = '#0d47a1';
  ctx.fill();

  // SCN text
  ctx.fillStyle = '#092b6b';
  ctx.font = 'italic 900 32px "Plus Jakarta Sans", Arial, sans-serif';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText('SCN', 16, 50);

  // WiFi arcs
  ctx.strokeStyle = '#ef4444';
  ctx.lineWidth = 4.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(95, 36, 14, -Math.PI / 2, 0);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(94, 37, 24, -Math.PI / 2 + 0.12, -0.1);
  ctx.stroke();

  ctx.restore();
}

function getShortDisplayUrl(url: string): string {
  return url.replace(/^https?:\/\//i, '').replace(/\/+$/, '');
}

export function buildFacebookPostCaption(opts: {
  cardId: PromoCardId;
  settings: WebsiteSettings;
  hotlineNumber: string;
  paymentNumber: string;
  areas: string[];
}): string {
  const { cardId, settings, hotlineNumber, paymentNumber, areas } = opts;
  const websiteUrl = getPublicWebsiteUrl();
  const fbUrl = settings.facebookUrl || 'https://www.facebook.com/sctv2jabed';
  const tags = '#ShilokCableNetwork #SCN #Shilok #Rangunia #FiberInternet #DishTV #Chattogram';

  const footer = [
    ``,
    `📞 হটলাইন / WhatsApp: ${hotlineNumber}`,
    `📍 অফিস: ${settings.officeAddress}`,
    `🌐 ওয়েবসাইট ও অনলাইন বিল: ${websiteUrl}`,
    `📘 Facebook পেজ: ${fbUrl}`,
    ``,
    tags,
  ];

  if (cardId === 'packages') {
    const pkgLines = settings.packages.map(
      (p) => `✅ ${p.speedLabel} — ৳${p.fee}/মাস${p.offerNote ? ` (${p.offerNote})` : ''}`
    );
    return [
      `🚀 *${settings.companyName} — হাই-স্পিড ফাইবার ইন্টারনেট ও ডিশ প্যাকেজ!*`,
      `${settings.taglineBn}`,
      ``,
      ...pkgLines,
      ``,
      `🎁 সব WiFi প্যাকেজেই আনলিমিটেড ডেটা, ফ্রি BDIX, FTP মুভি ও লাইভ টিভি সার্ভার!`,
      ...footer,
    ].join('\n');
  }

  if (cardId === 'offer') {
    return [
      `🎉 *বিশেষ অফার — ${settings.companyName}!*`,
      `🔥 ${settings.offerTitle}`,
      ``,
      settings.offerDescription,
      ``,
      ...(settings.offerMeta1 ? [`⭐ ${settings.offerMeta1}`] : []),
      ...(settings.offerMeta2 ? [`⭐ ${settings.offerMeta2}`] : []),
      ...footer,
    ].join('\n');
  }

  if (cardId === 'payment') {
    return [
      `💳 *ঘরে বসেই সহজে পরিশোধ করুন আপনার মাসিক WiFi ও Dish বিল!*`,
      `${settings.companyName}`,
      ``,
      `📲 bKash / Nagad / Rocket নম্বর: ${paymentNumber}`,
      `১️⃣ আমাদের ওয়েবসাইটে গিয়ে আপনার Client ID / মোবাইল দিয়ে বিল চেক করুন`,
      `২️⃣ উপরের নম্বরে টাকা পাঠিয়ে Transaction ID (TrxID) সাবমিট করুন`,
      `৩️⃣ অ্যাডমিন যাচাই করে ডিজিটাল রশিদ নিশ্চিত করবেন`,
      ...footer,
    ].join('\n');
  }

  if (cardId === 'ftp') {
    return [
      `🎬 *WiFi গ্রাহকদের জন্য সম্পূর্ণ ফ্রি FTP মুভি ও লাইভ টিভি!*`,
      `${settings.companyName}-এ সংযোগ নিলেই পাচ্ছেন:`,
      ``,
      `🎥 হাই-স্পিড FTP মুভি সার্ভার: ${settings.ftpMovieUrl}`,
      `📺 CTGFun লাইভ টিভি পোর্টাল: ${settings.ftpTvPortalUrl}`,
      `📲 Android Live TV অ্যাপ (LIVE.apk): ${settings.ftpTvApkUrl}`,
      ``,
      `বাফার-মুক্ত 4K স্ট্রিমিং ও লোকাল টেকনিশিয়ান সাপোর্ট।`,
      ...footer,
    ].join('\n');
  }

  const areaPreview = areas.slice(0, 12).join(', ');
  return [
    `📡 *নতুন ফাইবার WiFi বা Dish TV সংযোগ নিতে আজই যোগাযোগ করুন!*`,
    `${settings.companyName} — ${settings.taglineBn}`,
    ``,
    `📍 আমাদের কভারেজ এলাকাসমূহ:`,
    areaPreview || 'শিলক বাজার, মিনাগাজীর টিলা, পাকিয়ার টিলা, হিন্দু পাড়া, নাথ পাড়া, নটুয়ার টিলা',
    ``,
    `দ্রুত সংযোগ, স্থির স্পিড ও নির্ভরযোগ্য স্থানীয় সাপোর্ট!`,
    ...footer,
  ].join('\n');
}

export async function renderFacebookPromoCard(
  opts: RenderPromoCardOptions
): Promise<RenderedPromoCard> {
  const {
    cardId,
    ratio,
    settings,
    hotlineNumber,
    paymentNumber,
    areas,
    activeClientCount,
    customHeadline,
    customSubtext,
  } = opts;

  const meta = PROMO_CARD_TEMPLATES.find((t) => t.id === cardId) || PROMO_CARD_TEMPLATES[0];
  const width = 1080;
  const height = ratio === 'portrait' ? 1350 : 1080;
  const pad = 64;
  const innerW = width - pad * 2;
  const websiteUrl = getPublicWebsiteUrl();
  const shortFb = getShortDisplayUrl(settings.facebookUrl || 'https://www.facebook.com/sctv2jabed');

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas context unavailable');

  // Ensure fonts ready if browser supports it
  try {
    if (document.fonts?.ready) {
      await document.fonts.ready;
    }
  } catch {
    // ignore
  }

  // 1) Base deep navy background + full-bleed photo with subtle atmospheric scrim
  ctx.fillStyle = '#04122e';
  ctx.fillRect(0, 0, width, height);

  const bgImg = await loadImage(meta.imageUrl);
  if (bgImg) {
    ctx.save();
    ctx.globalAlpha = 0.42;
    drawCoverImage(ctx, bgImg, 0, 0, width, height);
    ctx.restore();
  }

  // Dramatic diagonal gradient overlay for high contrast readability
  const grad = ctx.createLinearGradient(0, 0, width * 0.4, height);
  grad.addColorStop(0, 'rgba(4, 18, 46, 0.94)');
  grad.addColorStop(0.5, 'rgba(8, 35, 92, 0.84)');
  grad.addColorStop(1, 'rgba(3, 14, 38, 0.96)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Subtle decorative glow orb top-right
  const glow = ctx.createRadialGradient(width - 120, 120, 20, width - 120, 120, 380);
  glow.addColorStop(0, `${meta.accentHex}33`);
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, height);

  // Top accent rule
  ctx.fillStyle = meta.accentHex;
  ctx.fillRect(0, 0, width, 10);

  // 2) Brand header bar
  drawScnLogoBadge(ctx, pad, 48, 126, 80);

  ctx.fillStyle = '#ffffff';
  ctx.font = '800 34px "Plus Jakarta Sans", "Hind Siliguri", sans-serif';
  ctx.textBaseline = 'top';
  ctx.fillText(settings.companyName, pad + 148, 56);

  ctx.fillStyle = '#fcd34d';
  ctx.font = '700 22px "Hind Siliguri", "Plus Jakarta Sans", sans-serif';
  ctx.fillText(settings.taglineBn || 'সবার জন্য ইন্টারনেট', pad + 148, 98);

  // Right category label (clean minimal rectangle border)
  ctx.save();
  ctx.font = '700 21px "Hind Siliguri", "Plus Jakarta Sans", sans-serif';
  const badgeW = Math.min(300, ctx.measureText(meta.badge).width + 38);
  const badgeX = width - pad - badgeW;
  roundRect(ctx, badgeX, 62, badgeW, 50, 12);
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = meta.accentHex;
  ctx.stroke();
  ctx.fillStyle = meta.accentHex;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(meta.badge, badgeX + badgeW / 2, 87);
  ctx.restore();

  // Divider under header
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.fillRect(pad, 154, innerW, 2);

  // 3) Card Body Content by template
  const bodyTop = 186;
  const footerH = 190;
  const bodyBottom = height - footerH - 22;
  const bodyH = bodyBottom - bodyTop;

  if (cardId === 'packages') {
    const headline = (customHeadline || '').trim() || 'হাই-স্পিড ফাইবার ও ডিশ প্যাকেজসমূহ';
    const sub =
      (customSubtext || '').trim() ||
      'আনলিমিটেড ডেটা · ফ্রি BDIX, FTP মুভি ও লাইভ টিভি সার্ভার';

    ctx.fillStyle = '#ffffff';
    ctx.font = '800 50px "Hind Siliguri", "Plus Jakarta Sans", sans-serif';
    ctx.textBaseline = 'top';
    const hLines = wrapTextLines(ctx, headline, innerW, 2);
    let cy = bodyTop;
    hLines.forEach((line) => {
      ctx.fillText(line, pad, cy);
      cy += 62;
    });

    ctx.fillStyle = '#bae6fd';
    ctx.font = '600 26px "Hind Siliguri", "Plus Jakarta Sans", sans-serif';
    ctx.fillText(sub, pad, cy + 4);
    cy += 58;

    // Draw package grid (up to 6 packages neatly)
    const pkgs = settings.packages.slice(0, 6);
    const cols = pkgs.length <= 2 ? pkgs.length : pkgs.length === 4 ? 2 : 3;
    const rows = Math.ceil(pkgs.length / cols);
    const gap = 22;
    const cardW = (innerW - gap * (cols - 1)) / cols;
    const availH = Math.max(200, bodyBottom - cy);
    const cardH = Math.min(ratio === 'portrait' ? 255 : 225, (availH - gap * (rows - 1)) / rows);

    pkgs.forEach((pkg, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const cx = pad + col * (cardW + gap);
      const py = cy + row * (cardH + gap);

      roundRect(ctx, cx, py, cardW, cardH, 22);
      ctx.fillStyle = pkg.featured ? '#fbbf24' : 'rgba(255,255,255,0.10)';
      ctx.fill();
      ctx.lineWidth = pkg.featured ? 3 : 1.5;
      ctx.strokeStyle = pkg.featured ? '#fef08a' : 'rgba(255,255,255,0.22)';
      ctx.stroke();

      const textDark = Boolean(pkg.featured);
      ctx.fillStyle = textDark ? '#061d4a' : '#7dd3fc';
      ctx.font = '700 20px "Hind Siliguri", "Plus Jakarta Sans", sans-serif';
      ctx.fillText(
        pkg.line === 'dish' ? 'ডিজিটাল কেবল টিভি' : 'অপটিক্যাল ফাইবার',
        cx + 22,
        py + 22
      );

      ctx.fillStyle = textDark ? '#04122e' : '#ffffff';
      ctx.font = '800 38px "Plus Jakarta Sans", "Hind Siliguri", sans-serif';
      ctx.fillText(pkg.speedLabel, cx + 22, py + 54);

      ctx.fillStyle = textDark ? '#0b3b8c' : '#fde68a';
      ctx.font = '800 42px "Plus Jakarta Sans", "Hind Siliguri", sans-serif';
      ctx.fillText(`৳${pkg.fee}`, cx + 22, py + cardH - 86);

      ctx.fillStyle = textDark ? '#1e3a8a' : '#cbd5e1';
      ctx.font = '600 20px "Hind Siliguri", "Plus Jakarta Sans", sans-serif';
      ctx.fillText('/ মাস (ফিক্সড)', cx + 22, py + cardH - 42);

      if (pkg.offerNote) {
        ctx.fillStyle = textDark ? '#7c2d12' : '#6ee7b7';
        ctx.font = '700 17px "Hind Siliguri", "Plus Jakarta Sans", sans-serif';
        const noteLines = wrapTextLines(ctx, pkg.offerNote, cardW - 44, 1);
        if (noteLines[0]) {
          ctx.fillText(noteLines[0], cx + 22, py + 102);
        }
      }
    });
  } else if (cardId === 'offer') {
    const headline = (customHeadline || '').trim() || settings.offerTitle;
    const desc = (customSubtext || '').trim() || settings.offerDescription;

    ctx.fillStyle = '#fbbf24';
    ctx.font = '700 28px "Hind Siliguri", "Plus Jakarta Sans", sans-serif';
    ctx.textBaseline = 'top';
    ctx.fillText(settings.offerEyebrow || 'বিশেষ অফার', pad, bodyTop);

    ctx.fillStyle = '#ffffff';
    ctx.font = '800 58px "Hind Siliguri", "Plus Jakarta Sans", sans-serif';
    const hLines = wrapTextLines(ctx, headline, innerW, 3);
    let cy = bodyTop + 50;
    hLines.forEach((line) => {
      ctx.fillText(line, pad, cy);
      cy += 72;
    });

    // Clear dark translucent content panel for description & highlights
    const panelY = cy + 20;
    const panelH = Math.max(220, bodyBottom - panelY - 12);
    roundRect(ctx, pad, panelY, innerW, panelH, 28);
    ctx.fillStyle = 'rgba(255,255,255,0.10)';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.5)';
    ctx.stroke();

    ctx.fillStyle = '#f1f5f9';
    ctx.font = '600 30px "Hind Siliguri", "Plus Jakarta Sans", sans-serif';
    const dLines = wrapTextLines(ctx, desc, innerW - 72, 4);
    let dy = panelY + 38;
    dLines.forEach((line) => {
      ctx.fillText(line, pad + 36, dy);
      dy += 46;
    });

    // Two highlight boxes at bottom of panel
    const metas = [settings.offerMeta1, settings.offerMeta2].filter(Boolean);
    if (metas.length > 0) {
      const mGap = 20;
      const mW = (innerW - 72 - mGap * (metas.length - 1)) / metas.length;
      const mY = panelY + panelH - 96;
      metas.forEach((mText, i) => {
        const mx = pad + 36 + i * (mW + mGap);
        roundRect(ctx, mx, mY, mW, 64, 16);
        ctx.fillStyle = i === 0 ? '#fbbf24' : '#0b3b8c';
        ctx.fill();
        ctx.fillStyle = i === 0 ? '#061d4a' : '#ffffff';
        ctx.font = '800 24px "Hind Siliguri", "Plus Jakarta Sans", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const fitted = wrapTextLines(ctx, mText, mW - 24, 1)[0] || mText;
        ctx.fillText(fitted, mx + mW / 2, mY + 32);
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
      });
    }
  } else if (cardId === 'payment') {
    const headline =
      (customHeadline || '').trim() || 'ঘরে বসেই পরিশোধ করুন মাসিক WiFi ও Dish বিল';
    const sub =
      (customSubtext || '').trim() ||
      'bKash, Nagad বা Rocket-এ বিল পাঠিয়ে ওয়েবসাইটে TrxID সাবমিট করুন';

    ctx.fillStyle = '#ffffff';
    ctx.font = '800 50px "Hind Siliguri", "Plus Jakarta Sans", sans-serif';
    ctx.textBaseline = 'top';
    let cy = bodyTop;
    wrapTextLines(ctx, headline, innerW, 2).forEach((line) => {
      ctx.fillText(line, pad, cy);
      cy += 64;
    });

    ctx.fillStyle = '#a7f3d0';
    ctx.font = '600 26px "Hind Siliguri", "Plus Jakarta Sans", sans-serif';
    ctx.fillText(sub, pad, cy + 8);
    cy += 64;

    // Official Number Hero Box
    roundRect(ctx, pad, cy, innerW, 172, 26);
    ctx.fillStyle = '#059669';
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#6ee7b7';
    ctx.stroke();

    ctx.fillStyle = '#d1fae5';
    ctx.font = '700 24px "Hind Siliguri", "Plus Jakarta Sans", sans-serif';
    ctx.fillText('অফিসিয়াল bKash / Nagad / Rocket নম্বর', pad + 38, cy + 28);

    ctx.fillStyle = '#ffffff';
    ctx.font = '800 72px "JetBrains Mono", "Plus Jakarta Sans", monospace';
    ctx.fillText(paymentNumber, pad + 38, cy + 70);

    // 3 simple steps below
    const stepsTop = cy + 204;
    const steps = [
      '০১. ওয়েবসাইটে Client ID / মোবাইল দিয়ে বকেয়া বিল যাচাই করুন',
      '০২. উপরের নম্বরে টাকা পাঠিয়ে Transaction ID (TrxID) সংরক্ষণ করুন',
      '০৩. TrxID সাবমিট করুন — অ্যাডমিন যাচাই করে ডিজিটাল রশিদ দিবেন',
    ];
    const stepH = Math.min(82, (bodyBottom - stepsTop - 24) / 3);
    steps.forEach((st, i) => {
      const sy = stepsTop + i * (stepH + 14);
      roundRect(ctx, pad, sy, innerW, stepH, 18);
      ctx.fillStyle = 'rgba(255,255,255,0.10)';
      ctx.fill();
      ctx.fillStyle = '#f8fafc';
      ctx.font = '700 26px "Hind Siliguri", "Plus Jakarta Sans", sans-serif';
      ctx.textBaseline = 'middle';
      ctx.fillText(wrapTextLines(ctx, st, innerW - 60, 1)[0] || st, pad + 30, sy + stepH / 2);
      ctx.textBaseline = 'top';
    });
  } else if (cardId === 'ftp') {
    const headline = (customHeadline || '').trim() || 'সম্পূর্ণ ফ্রি FTP মুভি ও লাইভ টিভি!';
    const sub =
      (customSubtext || '').trim() ||
      'আমাদের সকল WiFi গ্রাহকের জন্য অতিরিক্ত খরচ ছাড়াই হাই-স্পিড বিনোদন সার্ভার';

    ctx.fillStyle = '#f9a8d4';
    ctx.font = '700 24px "Hind Siliguri", "Plus Jakarta Sans", sans-serif';
    ctx.textBaseline = 'top';
    ctx.fillText('বাফার-মুক্ত 4K স্ট্রিমিং ও বিনোদন', pad, bodyTop);

    ctx.fillStyle = '#ffffff';
    ctx.font = '800 54px "Hind Siliguri", "Plus Jakarta Sans", sans-serif';
    let cy = bodyTop + 42;
    wrapTextLines(ctx, headline, innerW, 2).forEach((line) => {
      ctx.fillText(line, pad, cy);
      cy += 68;
    });

    ctx.fillStyle = '#e2e8f0';
    ctx.font = '600 26px "Hind Siliguri", "Plus Jakarta Sans", sans-serif';
    wrapTextLines(ctx, sub, innerW, 2).forEach((line) => {
      ctx.fillText(line, pad, cy + 4);
      cy += 38;
    });
    cy += 34;

    const features = [
      { title: 'FTP মুভি ও নাটক সার্ভার', sub: getShortDisplayUrl(settings.ftpMovieUrl) },
      { title: 'CTGFun লাইভ টিভি পোর্টাল', sub: getShortDisplayUrl(settings.ftpTvPortalUrl) },
      { title: 'Android Live TV অ্যাপ (LIVE.apk)', sub: 'মোবাইল ও স্মার্ট টিভিতে সহজ ইনস্টল' },
    ];
    const fH = Math.min(110, (bodyBottom - cy - 32) / 3);
    features.forEach((f, i) => {
      const fy = cy + i * (fH + 18);
      roundRect(ctx, pad, fy, innerW, fH, 20);
      ctx.fillStyle = i === 0 ? 'rgba(236, 72, 153, 0.25)' : 'rgba(255,255,255,0.10)';
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = i === 0 ? '#f472b6' : 'rgba(255,255,255,0.22)';
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.font = '800 30px "Hind Siliguri", "Plus Jakarta Sans", sans-serif';
      ctx.fillText(f.title, pad + 32, fy + 18);
      ctx.fillStyle = '#bae6fd';
      ctx.font = '600 22px "JetBrains Mono", "Hind Siliguri", sans-serif';
      ctx.fillText(wrapTextLines(ctx, f.sub, innerW - 64, 1)[0] || f.sub, pad + 32, fy + 62);
    });
  } else {
    // coverage card
    const headline =
      (customHeadline || '').trim() || 'আমাদের কভারেজ এলাকাসমূহ ও নতুন সংযোগ';
    const sub =
      (customSubtext || '').trim() ||
      `${activeClientCount > 0 ? `${activeClientCount}+ সক্রিয় গ্রাহক · ` : ''}${areas.length}+ টি এলাকায় নিজস্ব অপটিক্যাল ফাইবার নেটওয়ার্ক`;

    ctx.fillStyle = '#ffffff';
    ctx.font = '800 50px "Hind Siliguri", "Plus Jakarta Sans", sans-serif';
    ctx.textBaseline = 'top';
    let cy = bodyTop;
    wrapTextLines(ctx, headline, innerW, 2).forEach((line) => {
      ctx.fillText(line, pad, cy);
      cy += 62;
    });

    ctx.fillStyle = '#fde68a';
    ctx.font = '700 26px "Hind Siliguri", "Plus Jakarta Sans", sans-serif';
    ctx.fillText(sub, pad, cy + 8);
    cy += 64;

    const shownAreas = (
      areas.length > 0
        ? areas
        : ['শিলক বাজার', 'মিনাগাজীর টিলা', 'পাকিয়ার টিলা', 'হিন্দু পাড়া', 'নাথ পাড়া', 'নটুয়ার টিলা']
    ).slice(0, ratio === 'portrait' ? 12 : 9);

    const cols = 3;
    const rows = Math.ceil(shownAreas.length / cols);
    const gap = 16;
    const aw = (innerW - gap * (cols - 1)) / cols;
    const availH = Math.max(180, bodyBottom - cy - 110);
    const ah = Math.min(82, (availH - gap * (rows - 1)) / rows);

    shownAreas.forEach((area, i) => {
      const col = i % cols;
      const row = Math.floor(i / cols);
      const ax = pad + col * (aw + gap);
      const ay = cy + row * (ah + gap);
      roundRect(ctx, ax, ay, aw, ah, 16);
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      ctx.fill();
      ctx.lineWidth = 1;
      ctx.strokeStyle = 'rgba(147, 197, 253, 0.35)';
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.font = '700 23px "Hind Siliguri", "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(wrapTextLines(ctx, area, aw - 22, 1)[0] || area, ax + aw / 2, ay + ah / 2);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
    });

    // Call to action strip
    const ctaY = bodyBottom - 92;
    roundRect(ctx, pad, ctaY, innerW, 76, 18);
    ctx.fillStyle = '#fbbf24';
    ctx.fill();
    ctx.fillStyle = '#061d4a';
    ctx.font = '800 30px "Hind Siliguri", "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`নতুন সংযোগের জন্য কল করুন: ${hotlineNumber}`, width / 2, ctaY + 38);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
  }

  // Avoid unused var lint warnings
  void bodyH;

  // 4) Crisp Footer Bar with Website QR Code
  const footerY = height - footerH;
  ctx.fillStyle = 'rgba(2, 8, 23, 0.92)';
  ctx.fillRect(0, footerY, width, footerH);
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.fillRect(0, footerY, width, 2);

  // QR Code Box (right side)
  const qrSize = 132;
  const qrX = width - pad - qrSize - 14;
  const qrY = footerY + (footerH - (qrSize + 24)) / 2;
  roundRect(ctx, qrX - 8, qrY - 8, qrSize + 16, qrSize + 16, 14);
  ctx.fillStyle = '#ffffff';
  ctx.fill();

  try {
    const qrCanvas = document.createElement('canvas');
    await QRCode.toCanvas(qrCanvas, websiteUrl, {
      width: qrSize,
      margin: 0,
      color: { dark: '#061d4a', light: '#ffffff' },
    });
    ctx.drawImage(qrCanvas, qrX, qrY, qrSize, qrSize);
  } catch {
    ctx.fillStyle = '#061d4a';
    ctx.font = '700 18px sans-serif';
    ctx.fillText('SCAN', qrX + 36, qrY + 56);
  }

  ctx.fillStyle = '#bae6fd';
  ctx.font = '600 15px "Hind Siliguri", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('ওয়েবসাইট ভিজিট করুন', qrX + qrSize / 2, qrY + qrSize + 16);
  ctx.textAlign = 'left';

  // Left footer details
  ctx.fillStyle = '#fde68a';
  ctx.font = '800 34px "JetBrains Mono", "Plus Jakarta Sans", monospace';
  ctx.textBaseline = 'top';
  ctx.fillText(`Hotline: ${hotlineNumber}`, pad, footerY + 30);

  ctx.fillStyle = '#e2e8f0';
  ctx.font = '600 22px "Hind Siliguri", "Plus Jakarta Sans", sans-serif';
  const addrFitted = wrapTextLines(ctx, settings.officeAddress, width - pad * 2 - qrSize - 60, 1)[0] || settings.officeAddress;
  ctx.fillText(addrFitted, pad, footerY + 80);

  ctx.fillStyle = '#7dd3fc';
  ctx.font = '700 21px "Plus Jakarta Sans", "Hind Siliguri", sans-serif';
  ctx.fillText(`Facebook: ${shortFb}`, pad, footerY + 122);

  const dataUrl = canvas.toDataURL('image/png');
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('PNG export failed'))),
      'image/png',
      0.95
    );
  });

  const fileName = `SCN_Facebook_${cardId}_${ratio}.png`;
  return { blob, dataUrl, fileName };
}
