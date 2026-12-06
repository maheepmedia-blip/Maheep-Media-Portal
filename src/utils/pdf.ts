import { jsPDF } from 'jspdf';
import type { Advertisement, Edition, EditionPage } from '../types/news.ts';

function hasNonLatin(text: string): boolean {
  return /[^\u0000-\u024F\u2000-\u206F]/.test(text);
}

/**
 * Renders any text block (including Hindi Devanagari script) onto an offscreen
 * high-DPI canvas and returns a PNG data URL so jsPDF preserves crisp Unicode shaping.
 */
function renderUnicodeTextToImage(
  text: string,
  widthMm: number,
  fontSizePx: number,
  fontWeight: '400' | '600' | '700',
  color: string,
  bgColor = '#ffffff',
): { dataUrl: string; heightMm: number } {
  const pxPerMm = 3.2;
  const scale = 1.6;
  const canvasWidth = Math.floor(widthMm * pxPerMm * scale);
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d')!;
  const scaledFont = fontSizePx * scale;
  ctx.font = `${fontWeight} ${scaledFont}px "Noto Sans Devanagari", "Plus Jakarta Sans", sans-serif`;

  const words = text.split(/\s+/);
  const lines: string[] = [];
  let current = '';
  const maxTextWidth = canvasWidth - 8;

  for (const w of words) {
    const test = current ? `${current} ${w}` : w;
    if (ctx.measureText(test).width > maxTextWidth && current) {
      lines.push(current);
      current = w;
    } else {
      current = test;
    }
  }
  if (current) lines.push(current);

  const lineHeight = Math.round(scaledFont * 1.42);
  canvas.width = canvasWidth;
  canvas.height = Math.max(lineHeight, lines.length * lineHeight + 8);

  const drawCtx = canvas.getContext('2d')!;
  drawCtx.fillStyle = bgColor;
  drawCtx.fillRect(0, 0, canvas.width, canvas.height);
  drawCtx.fillStyle = color;
  drawCtx.font = `${fontWeight} ${scaledFont}px "Noto Sans Devanagari", "Plus Jakarta Sans", sans-serif`;
  drawCtx.textBaseline = 'top';

  lines.forEach((line, i) => {
    drawCtx.fillText(line, 2, i * lineHeight + 2);
  });

  const heightMm = canvas.height / (pxPerMm * scale);
  return { dataUrl: canvas.toDataURL('image/jpeg', 0.9), heightMm };
}

const PDF_LEGACY_CTA_RE =
  /^(Click "Read Full Publisher Dispatch"|पूरी रिपोर्ट विस्तार से पढ़ने के लिए नीचे|Open the publisher attribution link below|पूरी मूल रिपोर्ट देखने के लिए नीचे दिए गए स्रोत लिंक)/i;

function getParagraphsForPdf(summary: string, content?: string): string[] {
  const cleanSummary = (summary || '').trim();
  const cleanContent = (content || '').trim();
  if (!cleanContent || cleanContent === cleanSummary) {
    return cleanSummary
      ? cleanSummary
          .split(/\n+/)
          .map((p) => p.trim())
          .filter((p) => Boolean(p) && !PDF_LEGACY_CTA_RE.test(p))
      : [];
  }
  const bodyParas = cleanContent
    .split(/\n+/)
    .map((p) => p.trim())
    .filter((p) => Boolean(p) && !PDF_LEGACY_CTA_RE.test(p));
  const firstMatches =
    cleanSummary.length > 20 &&
    bodyParas.length > 0 &&
    bodyParas[0].toLowerCase().startsWith(cleanSummary.slice(0, 40).toLowerCase());
  return firstMatches || !cleanSummary || PDF_LEGACY_CTA_RE.test(cleanSummary)
    ? bodyParas
    : [cleanSummary, ...bodyParas];
}

export interface DownloadEditionPdfOptions {
  fileName?: string;
  singlePageNumber?: number;
  editionTag?: string;
}

export function downloadEditionPdf(
  edition: Edition,
  ads: Advertisement[] = [],
  options?: DownloadEditionPdfOptions,
): void {
  let pages: EditionPage[] = [];
  try {
    const parsed = JSON.parse(edition.content_json || '{}');
    pages = Array.isArray(parsed.pages) ? parsed.pages : [];
  } catch {
    pages = [];
  }

  if (options?.singlePageNumber && options.singlePageNumber >= 1) {
    const matched = pages.filter((p) => p.pageNumber === options.singlePageNumber);
    if (matched.length > 0) {
      pages = matched;
    }
  }

  if (pages.length === 0) return;

  const totalStoriesInExport = pages.reduce((sum, p) => sum + (p.articles?.length || 0), 0);
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = 210;
  const margin = 14;
  const contentWidth = pageWidth - margin * 2;
  let pdfPageCounter = 0;

  const drawPageChrome = (sectionTitle: string, isContinuation = false) => {
    if (pdfPageCounter > 0) doc.addPage();
    pdfPageCounter += 1;

    // Top meta strip: Date | Section | Domain
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(223, 37, 37);
    doc.text('MAHEEP E-PAPER', margin, 10.5);
    doc.setTextColor(55, 65, 81);
    doc.setFont('helvetica', 'normal');
    doc.text(
      `|  ${edition.edition_date}  |  ${options?.editionTag || 'IST FREE EDITION'}`,
      margin + 26,
      10.5,
    );
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(223, 37, 37);
    doc.text('maheep-media-portal.onrender.com', pageWidth - margin, 10.5, { align: 'right' });

    // Main emerald green nameplate + right golden ear panel
    const earWidth = 48;
    const greenWidth = contentWidth - earWidth;
    doc.setFillColor(0, 138, 80);
    doc.rect(margin, 12.5, greenWidth, 14.5, 'F');
    doc.setFillColor(246, 200, 21);
    doc.rect(margin + greenWidth, 12.5, earWidth, 14.5, 'F');

    doc.setTextColor(255, 255, 255);
    doc.setFont('times', 'bold');
    doc.setFontSize(17);
    doc.text('MAHEEP NEWS', margin + 4, 21);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.2);
    doc.text(
      `Sach Ke Saath, Janata Ke Vishwas Ke Saath · ${pages.length} ${pages.length === 1 ? 'Page' : 'Pages'} · ${totalStoriesInExport} Stories`,
      margin + 4,
      25,
    );

    doc.setTextColor(17, 24, 39);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.text('DAILY BROADSHEET', margin + greenWidth + 3, 17.5);
    doc.setFillColor(223, 37, 37);
    doc.rect(margin + greenWidth + 3, 19.2, 22, 4.5, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(6.5);
    doc.text('FREE E-PAPER', margin + greenWidth + 5, 22.3);

    let y = 32;
    const label = isContinuation ? `${sectionTitle} (Continued)` : sectionTitle;
    doc.setTextColor(223, 37, 37);
    if (hasNonLatin(label)) {
      const img = renderUnicodeTextToImage(label, contentWidth - 60, 11.5, '700', '#DF2525');
      doc.addImage(img.dataUrl, 'JPEG', margin, y - 3, contentWidth - 60, img.heightMm);
      y += Math.max(5, img.heightMm + 1);
    } else {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.text(label.toUpperCase(), margin, y);
      y += 4.5;
    }

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7);
    doc.setTextColor(0, 101, 46);
    doc.text('NATIONAL  |  INTERNATIONAL  |  LOCAL', pageWidth - margin, 31.5, { align: 'right' });

    doc.setDrawColor(246, 200, 21);
    doc.setLineWidth(0.9);
    doc.line(margin, y, pageWidth - margin, y);

    // Footer
    doc.setDrawColor(209, 213, 219);
    doc.setLineWidth(0.25);
    doc.line(margin, 282, pageWidth - margin, 282);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(107, 114, 128);
    doc.text('Maheep News Portal · National · International · Local Broadsheet', margin, 287);
    doc.text(`Sheet ${pdfPageCounter}`, pageWidth - margin, 287, { align: 'right' });

    return y + 5.5;
  };

  const epaperAds = ads.filter((a) =>
    [
      'epaper_banner',
      'epaper_front_page',
      'epaper_quarter_page',
      'epaper_half_page',
      'epaper_full_page',
      'all_slots',
    ].includes(a.placement),
  );
  const frontPageAd = epaperAds.find((a) => a.placement === 'epaper_front_page') || null;
  const bannerAd =
    epaperAds.find((a) => a.placement === 'epaper_banner') ||
    epaperAds.find((a) => a.placement === 'all_slots') ||
    null;
  const quarterAd = epaperAds.find((a) => a.placement === 'epaper_quarter_page') || null;
  const halfAd = epaperAds.find((a) => a.placement === 'epaper_half_page') || null;
  const fullAd = epaperAds.find((a) => a.placement === 'epaper_full_page') || null;

  const drawAdBox = (
    ad: Advertisement,
    startY: number,
    variant: 'banner' | 'front' | 'quarter' | 'half' = 'banner',
  ): number => {
    const boxY = startY;
    const isQuarter = variant === 'quarter';
    const boxWidth = isQuarter ? Math.floor(contentWidth * 0.5) : contentWidth;
    const textWidth = boxWidth - 8;
    const titleText = ad.title || 'Sponsored Notice';
    const descText = ad.description || '';
    const boxHeight = variant === 'half' ? (descText ? 34 : 26) : variant === 'front' ? (descText ? 26 : 19) : descText ? 23 : 16;

    doc.setFillColor(234, 245, 229);
    doc.setDrawColor(0, 101, 46);
    doc.setLineWidth(variant === 'front' || variant === 'half' ? 0.6 : 0.4);
    doc.rect(margin, boxY, boxWidth, boxHeight, 'FD');

    const slotLabel =
      variant === 'front'
        ? 'BROADSHEET FRONT-PAGE AD'
        : variant === 'quarter'
          ? 'BROADSHEET QUARTER-PAGE AD'
          : variant === 'half'
            ? 'BROADSHEET HALF-PAGE AD'
            : 'E-PAPER READER BANNER';

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7);
    doc.setTextColor(0, 69, 31);
    doc.text(
      `${slotLabel}${ad.advertiser ? ` · ${ad.advertiser.toUpperCase()}` : ''}`,
      margin + 4,
      boxY + 4.5,
    );

    if (hasNonLatin(titleText)) {
      const tImg = renderUnicodeTextToImage(titleText, textWidth, variant === 'half' ? 12.5 : 11, '700', '#111827', '#EAF5E5');
      doc.addImage(tImg.dataUrl, 'JPEG', margin + 4, boxY + 6, textWidth, Math.min(8, tImg.heightMm));
    } else {
      doc.setFont('times', 'bold');
      doc.setFontSize(variant === 'half' ? 13 : 11);
      doc.setTextColor(17, 24, 39);
      doc.text(doc.splitTextToSize(titleText, textWidth)[0] || titleText, margin + 4, boxY + 10.5);
    }

    if (descText) {
      if (hasNonLatin(descText)) {
        const dImg = renderUnicodeTextToImage(descText, textWidth, 9, '400', '#374151', '#EAF5E5');
        doc.addImage(dImg.dataUrl, 'JPEG', margin + 4, boxY + 14, textWidth, Math.min(8, dImg.heightMm));
      } else {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8.5);
        doc.setTextColor(55, 65, 81);
        doc.text(doc.splitTextToSize(descText, textWidth)[0] || descText, margin + 4, boxY + 16);
      }
    }

    if (ad.target_url) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(0, 101, 46);
      doc.text(`${ad.cta_text || 'Visit'}: ${ad.target_url}`, margin + 4, boxY + boxHeight - 2.5);
    }

    return boxY + boxHeight + 5;
  };

  pages.forEach((page, pIdx) => {
    let y = drawPageChrome(page.sectionTitle, false);

    if (pIdx === 0 && frontPageAd) {
      y = drawAdBox(frontPageAd, y, 'front');
    } else if (pIdx === 0 && bannerAd) {
      y = drawAdBox(bannerAd, y, 'banner');
    }

    for (const art of page.articles) {
      if (y > 250) {
        y = drawPageChrome(page.sectionTitle, true);
      }

      const kicker = `${art.category_name || 'News'}${art.state_name ? ` · ${art.state_name}` : ''}${art.subtopic ? ` · ${art.subtopic}` : ''} · ${art.source_name || 'Maheep Desk'}`;
      if (hasNonLatin(kicker)) {
        const kImg = renderUnicodeTextToImage(kicker, contentWidth, 8.5, '700', '#00652E');
        doc.addImage(kImg.dataUrl, 'JPEG', margin, y - 2, contentWidth, Math.min(5, kImg.heightMm));
        y += Math.max(4, kImg.heightMm + 0.5);
      } else {
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8);
        doc.setTextColor(0, 101, 46);
        doc.text(kicker, margin, y);
        y += 4.2;
      }

      if (hasNonLatin(art.title)) {
        const titleImg = renderUnicodeTextToImage(art.title, contentWidth, 13.5, '700', '#111827');
        if (y + titleImg.heightMm > 272) y = drawPageChrome(page.sectionTitle, true);
        doc.addImage(titleImg.dataUrl, 'JPEG', margin, y - 2, contentWidth, titleImg.heightMm);
        y += titleImg.heightMm + 2;
      } else {
        doc.setFont('times', 'bold');
        doc.setFontSize(12.5);
        doc.setTextColor(17, 24, 39);
        const titleLines = doc.splitTextToSize(art.title, contentWidth) as string[];
        if (y + titleLines.length * 5 > 272) y = drawPageChrome(page.sectionTitle, true);
        doc.text(titleLines, margin, y);
        y += titleLines.length * 5 + 1.2;
      }

      const paragraphs = getParagraphsForPdf(art.summary, art.content);
      for (const para of paragraphs) {
        if (hasNonLatin(para)) {
          const pImg = renderUnicodeTextToImage(para, contentWidth, 10.5, '400', '#374151');
          if (y + pImg.heightMm > 274) {
            y = drawPageChrome(page.sectionTitle, true);
          }
          doc.addImage(pImg.dataUrl, 'JPEG', margin, y - 1.5, contentWidth, pImg.heightMm);
          y += pImg.heightMm + 1.5;
        } else {
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(9.5);
          doc.setTextColor(55, 65, 81);
          const pLines = doc.splitTextToSize(para, contentWidth) as string[];
          for (const line of pLines) {
            if (y > 274) {
              y = drawPageChrome(page.sectionTitle, true);
              doc.setFont('helvetica', 'normal');
              doc.setFontSize(9.5);
              doc.setTextColor(55, 65, 81);
            }
            doc.text(line, margin, y);
            y += 4.2;
          }
          y += 1.5;
        }
      }

      if (y > 274) y = drawPageChrome(page.sectionTitle, true);
      const bylineText = `By ${art.author || 'Editorial Desk'}${art.source_name ? ` · Source: ${art.source_name}` : ''}`;
      if (hasNonLatin(bylineText)) {
        const bImg = renderUnicodeTextToImage(bylineText, contentWidth, 8, '400', '#6B7280');
        doc.addImage(bImg.dataUrl, 'JPEG', margin, y - 1.5, contentWidth, Math.min(4.5, bImg.heightMm));
        y += Math.max(4, bImg.heightMm + 0.5);
      } else {
        doc.setFont('helvetica', 'italic');
        doc.setFontSize(8);
        doc.setTextColor(107, 114, 128);
        doc.text(bylineText, margin, y);
        y += 4;
      }

      doc.setDrawColor(229, 231, 235);
      doc.setLineWidth(0.2);
      doc.line(margin, y, pageWidth - margin, y);
      y += 5;
    }

    if (pIdx === 0) {
      if (quarterAd && y < 245) y = drawAdBox(quarterAd, y, 'quarter');
      if (halfAd && y < 235) drawAdBox(halfAd, y, 'half');
    } else if (bannerAd && y < 245) {
      drawAdBox(bannerAd, y, 'banner');
    }
  });

  if (fullAd) {
    const fy = drawPageChrome('Broadsheet Full-Page Sponsor', false);
    doc.setFillColor(234, 245, 229);
    doc.setDrawColor(0, 101, 46);
    doc.setLineWidth(0.8);
    doc.rect(margin, fy, contentWidth, 210, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(0, 69, 31);
    doc.text(
      `BROADSHEET FULL-PAGE AD${fullAd.advertiser ? ` · SPONSORED BY ${fullAd.advertiser.toUpperCase()}` : ''}`,
      margin + 8,
      fy + 12,
    );
    if (hasNonLatin(fullAd.title)) {
      const fTitle = renderUnicodeTextToImage(fullAd.title, contentWidth - 16, 18, '700', '#111827', '#EAF5E5');
      doc.addImage(fTitle.dataUrl, 'JPEG', margin + 8, fy + 22, contentWidth - 16, Math.min(30, fTitle.heightMm));
    } else {
      doc.setFont('times', 'bold');
      doc.setFontSize(22);
      doc.setTextColor(17, 24, 39);
      doc.text(doc.splitTextToSize(fullAd.title, contentWidth - 16), margin + 8, fy + 32);
    }
    if (fullAd.description) {
      if (hasNonLatin(fullAd.description)) {
        const fDesc = renderUnicodeTextToImage(fullAd.description, contentWidth - 16, 12, '400', '#374151', '#EAF5E5');
        doc.addImage(fDesc.dataUrl, 'JPEG', margin + 8, fy + 64, contentWidth - 16, Math.min(45, fDesc.heightMm));
      } else {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(12);
        doc.setTextColor(55, 65, 81);
        doc.text(doc.splitTextToSize(fullAd.description, contentWidth - 16), margin + 8, fy + 68);
      }
    }
    if (fullAd.target_url) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.setTextColor(0, 101, 46);
      doc.text(`${fullAd.cta_text || 'Visit'}: ${fullAd.target_url}`, margin + 8, fy + 198);
    }
  }

  const safeName = (options?.fileName || `maheep-epaper-${edition.edition_date}`)
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  doc.save(`${safeName || 'maheep-epaper'}.pdf`);
}
