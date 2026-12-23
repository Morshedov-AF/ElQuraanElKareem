// Islamic-style PDF reports: the yearly prayer schedule and the word card.
// Pages are drawn on canvases with the bundled Amiri Quran and Scheherazade
// fonts, then packed into one PDF file by ./pdf.
import { formatDecimal, formatNumber } from './arabic';
import type { WordInfo } from './corpus';
import { MONTHS_AR, WEEKDAYS_AR, formatClock, localizeDigits } from './prayerFormat';
import { computeSettingsDay } from './prayerSettings';
import type { PrayerSettings } from './prayerSettings';
import { CALCULATION_METHODS, PRAYER_KEYS, PRAYER_NAMES_AR } from './prayerTimes';
import {
  PDF_PAGE,
  canvasesToPdf,
  createPdfCanvas,
  deliverPdfFile,
  ensureIslamicFonts,
} from './pdf';
import type { PdfDeliveryResult } from './pdf';

const C = {
  paper: '#f7eedd',
  card: '#fffdf6',
  rowAlt: '#fbf5e8',
  green: '#1e5b4a',
  greenDeep: '#143f35',
  greenSoft: '#e6f0eb',
  gold: '#b58a4a',
  goldDeep: '#8b662f',
  goldSoft: '#f6ead3',
  ink: '#24352f',
  muted: '#6b7b74',
};

const FONT_TITLE = '"Amiri Quran", "Scheherazade New", serif';
const FONT_BODY = '"Scheherazade New", "Amiri Quran", serif';
const BASMALA = 'بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ';

const CONTENT = { left: 64, width: 1112, bottom: 1632 } as const;

interface Column {
  label: string;
  width: number;
  align: 'center' | 'right';
}

interface ShellOptions {
  title: string;
  subtitle?: string;
  meta?: string[];
}

interface Shell {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  /** First free y below the page header. */
  y: number;
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function paintFrame(ctx: CanvasRenderingContext2D): void {
  const { width: w, height: h } = PDF_PAGE;
  ctx.fillStyle = C.paper;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = C.card;
  ctx.fillRect(46, 46, w - 92, h - 92);
  ctx.strokeStyle = C.gold;
  ctx.lineWidth = 5;
  ctx.strokeRect(24, 24, w - 48, h - 48);
  ctx.strokeStyle = C.green;
  ctx.lineWidth = 1.6;
  ctx.strokeRect(38, 38, w - 76, h - 76);
  const corners: [number, number][] = [
    [38, 38],
    [w - 38, 38],
    [38, h - 38],
    [w - 38, h - 38],
  ];
  for (const [cx, cy] of corners) {
    ctx.beginPath();
    ctx.arc(cx, cy, 11, 0, Math.PI * 2);
    ctx.fillStyle = C.gold;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(cx, cy, 5, 0, Math.PI * 2);
    ctx.fillStyle = C.card;
    ctx.fill();
  }
}

function drawCentered(
  ctx: CanvasRenderingContext2D,
  text: string,
  y: number,
  font: string,
  color: string,
): void {
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, PDF_PAGE.width / 2, y);
}

function drawDivider(ctx: CanvasRenderingContext2D, y: number): void {
  const w = PDF_PAGE.width;
  const mid = w / 2;
  ctx.strokeStyle = C.gold;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(180, y);
  ctx.lineTo(mid - 28, y);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(mid + 28, y);
  ctx.lineTo(w - 180, y);
  ctx.stroke();
  ctx.fillStyle = C.gold;
  ctx.beginPath();
  ctx.moveTo(mid, y - 8);
  ctx.lineTo(mid + 9, y);
  ctx.lineTo(mid, y + 8);
  ctx.lineTo(mid - 9, y);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = C.green;
  ctx.beginPath();
  ctx.arc(mid - 22, y, 3.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(mid + 22, y, 3.5, 0, Math.PI * 2);
  ctx.fill();
}

function createShell(options: ShellOptions, compact = false): Shell {
  const { canvas, ctx } = createPdfCanvas();
  ctx.direction = 'rtl';
  ctx.textBaseline = 'middle';
  paintFrame(ctx);

  if (compact) {
    drawCentered(ctx, BASMALA, 88, `400 26px ${FONT_TITLE}`, C.greenDeep);
    drawDivider(ctx, 118);
    drawCentered(ctx, options.title, 156, `400 38px ${FONT_TITLE}`, C.greenDeep);
    if (options.subtitle) {
      drawCentered(ctx, options.subtitle, 194, `400 24px ${FONT_BODY}`, C.goldDeep);
    }
    return { canvas, ctx, y: 222 };
  }

  drawCentered(ctx, BASMALA, 112, `400 34px ${FONT_TITLE}`, C.greenDeep);
  drawDivider(ctx, 146);
  drawCentered(ctx, options.title, 210, `400 54px ${FONT_TITLE}`, C.greenDeep);
  let y = 210;
  if (options.subtitle) {
    y += 52;
    drawCentered(ctx, options.subtitle, y, `400 30px ${FONT_BODY}`, C.goldDeep);
  }
  for (const line of options.meta ?? []) {
    y += 34;
    drawCentered(ctx, line, y, `400 25px ${FONT_BODY}`, C.muted);
  }
  y += 30;
  drawDivider(ctx, y);
  return { canvas, ctx, y: y + 30 };
}

function finishPages(pages: HTMLCanvasElement[], footer: string): void {
  const total = pages.length;
  pages.forEach((canvas, index) => {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.direction = 'rtl';
    ctx.textBaseline = 'middle';
    const y = 1670;
    ctx.strokeStyle = 'rgba(181, 138, 74, 0.45)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(84, y - 18);
    ctx.lineTo(PDF_PAGE.width - 84, y - 18);
    ctx.stroke();
    ctx.font = `400 22px ${FONT_BODY}`;
    ctx.fillStyle = C.muted;
    ctx.textAlign = 'center';
    ctx.fillText(footer, PDF_PAGE.width / 2, y);
    ctx.fillStyle = C.goldDeep;
    ctx.textAlign = 'left';
    ctx.direction = 'ltr';
    ctx.fillText(`${index + 1} / ${total}`, 84, y);
    ctx.direction = 'rtl';
  });
}

function drawTableHeader(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  columns: Column[],
  height: number,
): void {
  const total = columns.reduce((sum, column) => sum + column.width, 0);
  ctx.fillStyle = C.green;
  ctx.fillRect(x, y, total, height);
  ctx.strokeStyle = C.gold;
  ctx.lineWidth = 2;
  ctx.strokeRect(x, y, total, height);
  ctx.fillStyle = C.card;
  ctx.font = `400 28px ${FONT_BODY}`;
  ctx.textBaseline = 'middle';
  let right = x + total;
  for (const column of columns) {
    if (column.align === 'center') {
      ctx.textAlign = 'center';
      ctx.fillText(column.label, right - column.width / 2, y + height / 2 + 1);
    } else {
      ctx.textAlign = 'right';
      ctx.fillText(column.label, right - 14, y + height / 2 + 1);
    }
    right -= column.width;
  }
}

function drawTableRow(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  columns: Column[],
  cells: string[],
  height: number,
  index: number,
  fontSize = 25,
): void {
  const total = columns.reduce((sum, column) => sum + column.width, 0);
  ctx.fillStyle = index % 2 === 0 ? C.card : C.rowAlt;
  ctx.fillRect(x, y, total, height);
  ctx.strokeStyle = 'rgba(181, 138, 74, 0.22)';
  ctx.lineWidth = 1;
  let right = x + total;
  for (const column of columns) {
    right -= column.width;
    ctx.beginPath();
    ctx.moveTo(right, y);
    ctx.lineTo(right, y + height);
    ctx.stroke();
  }
  ctx.strokeRect(x, y, total, height);

  ctx.fillStyle = C.ink;
  ctx.font = `400 ${fontSize}px ${FONT_BODY}`;
  ctx.textBaseline = 'middle';
  right = x + total;
  for (let i = 0; i < columns.length; i += 1) {
    const column = columns[i];
    const text = cells[i] ?? '';
    if (column.align === 'center') {
      ctx.textAlign = 'center';
      ctx.fillText(text, right - column.width / 2, y + height / 2 + 1);
    } else {
      ctx.textAlign = 'right';
      ctx.fillText(text, right - 12, y + height / 2 + 1);
    }
    right -= column.width;
  }
}

function drawMonthRow(
  ctx: CanvasRenderingContext2D,
  y: number,
  width: number,
  label: string,
  height: number,
): void {
  const x = CONTENT.left;
  ctx.fillStyle = C.greenSoft;
  ctx.fillRect(x, y, width, height);
  ctx.strokeStyle = 'rgba(30, 91, 74, 0.3)';
  ctx.lineWidth = 1.2;
  ctx.strokeRect(x, y, width, height);
  ctx.fillStyle = C.greenDeep;
  ctx.font = `400 28px ${FONT_BODY}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x + width / 2, y + height / 2 + 1);
}

/** Builds a printable PDF of the whole year's prayer times with an Islamic layout. */
export async function exportPrayerYearPdf(
  settings: PrayerSettings,
  year: number,
): Promise<PdfDeliveryResult> {
  await ensureIslamicFonts();
  const method = CALCULATION_METHODS[settings.method];
  const yearText = localizeDigits(year, settings.arabicNumerals);
  const columns: Column[] = [
    { label: 'اليوم', width: 144, align: 'center' },
    { label: 'التاريخ', width: 266, align: 'right' },
    ...PRAYER_KEYS.map((key) => ({
      label: PRAYER_NAMES_AR[key],
      width: 117,
      align: 'center' as const,
    })),
  ];

  type YearItem =
    | { kind: 'month'; label: string }
    | { kind: 'day'; cells: string[] };
  const items: YearItem[] = [];
  const cursor = new Date(Date.UTC(year, 0, 1));
  let currentMonth = 0;
  while (cursor.getUTCFullYear() === year) {
    const month = cursor.getUTCMonth() + 1;
    const day = cursor.getUTCDate();
    const date = { year, month, day };
    if (month !== currentMonth) {
      currentMonth = month;
      items.push({
        kind: 'month',
        label: `${MONTHS_AR[month - 1]} ${localizeDigits(year, settings.arabicNumerals)}`,
      });
    }
    const result = computeSettingsDay(settings, date);
    const weekday = WEEKDAYS_AR[new Date(Date.UTC(year, month - 1, day)).getUTCDay()];
    const times = PRAYER_KEYS.map((key) =>
      formatClock(result.entries[key].finalMinutes, settings.use12h, settings.arabicNumerals),
    );
    items.push({
      kind: 'day',
      cells: [
        weekday,
        `${localizeDigits(day, settings.arabicNumerals)} ${MONTHS_AR[month - 1]}`,
        ...times,
      ],
    });
    cursor.setUTCDate(day + 1);
  }

  const meta = [
    `المدينة: ${settings.city} · طريقة الحساب: ${method.nameAr}`,
    `السنة الميلادية: ${yearText} · الوقت بنظام ${settings.use12h ? '12 ساعة' : '24 ساعة'}`,
    'تُحسب الأوقات على الجهاز مع هوامش الاحتياط المختارة',
  ];

  const pages: HTMLCanvasElement[] = [];
  let shell = createShell({
    title: 'أوقات الصلاة',
    subtitle: `للسنة ${yearText}`,
    meta,
  });
  pages.push(shell.canvas);
  let y = shell.y;
  drawTableHeader(shell.ctx, CONTENT.left, y, columns, 44);
  y += 44;

  const rowHeight = 36;
  const monthHeight = 44;
  items.forEach((item, index) => {
    const height = item.kind === 'month' ? monthHeight : rowHeight;
    if (y + height > CONTENT.bottom) {
      shell = createShell(
        {
          title: 'أوقات الصلاة',
          subtitle: `${settings.city} · ${yearText}`,
        },
        true,
      );
      pages.push(shell.canvas);
      y = shell.y;
      drawTableHeader(shell.ctx, CONTENT.left, y, columns, 40);
      y += 40;
    }
    if (item.kind === 'month') {
      drawMonthRow(shell.ctx, y, CONTENT.width, item.label, monthHeight);
    } else {
      drawTableRow(shell.ctx, CONTENT.left, y, columns, item.cells, rowHeight, index, 24);
    }
    y += height;
  });

  finishPages(pages, `تطبيق القرآن الكريم · أوقات الصلاة لسنة ${yearText}`);
  const pdf = canvasesToPdf(pages);
  return deliverPdfFile(`PrayerTimes-${year}.pdf`, pdf, `أوقات الصلاة ${year}`);
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (current && ctx.measureText(candidate).width > maxWidth) {
      lines.push(current);
      current = word;
    } else {
      current = candidate;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function drawSectionTitle(ctx: CanvasRenderingContext2D, y: number, title: string): number {
  const right = CONTENT.left + CONTENT.width;
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = C.greenDeep;
  ctx.font = `400 34px ${FONT_BODY}`;
  ctx.fillText(title, right, y + 22);
  const titleWidth = ctx.measureText(title).width;
  ctx.strokeStyle = C.gold;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(right, y + 44);
  ctx.lineTo(right - Math.max(90, Math.min(CONTENT.width, titleWidth + 30)), y + 44);
  ctx.stroke();
  return y + 62;
}

/** Builds a printable PDF report for the word statistics card. */
export async function exportWordCardPdf(
  info: WordInfo,
  totalWords: number,
): Promise<PdfDeliveryResult> {
  await ensureIslamicFonts();
  const pages: HTMLCanvasElement[] = [];
  let shell = createShell({
    title: 'بطاقة الكلمة',
    subtitle: `إحصاء كلمة «${info.word}» في القرآن الكريم`,
    meta: ['تطبيق القرآن الكريم · الحساب يتم على الجهاز بدون اتصال'],
  });
  pages.push(shell.canvas);
  let ctx = shell.ctx;
  let y = shell.y;

  const startCompactPage = () => {
    shell = createShell({ title: 'بطاقة الكلمة', subtitle: `كلمة «${info.word}»` }, true);
    pages.push(shell.canvas);
    ctx = shell.ctx;
    y = shell.y;
  };
  const ensure = (height: number) => {
    if (y + height > CONTENT.bottom) startCompactPage();
  };

  // The word in a framed banner.
  const bannerHeight = 118;
  ensure(bannerHeight + 24);
  ctx.fillStyle = C.goldSoft;
  roundRect(ctx, CONTENT.left, y, CONTENT.width, bannerHeight, 18);
  ctx.fill();
  ctx.strokeStyle = C.gold;
  ctx.lineWidth = 2;
  roundRect(ctx, CONTENT.left, y, CONTENT.width, bannerHeight, 18);
  ctx.stroke();
  ctx.fillStyle = C.greenDeep;
  ctx.font = `400 78px ${FONT_TITLE}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(info.word, PDF_PAGE.width / 2, y + bannerHeight / 2 + 4);
  y += bannerHeight + 22;

  // Three number tiles: count, ayahs, surahs.
  const gap = 16;
  const tileWidth = (CONTENT.width - gap * 2) / 3;
  const tileHeight = 142;
  const tiles = [
    { label: 'التكرار في القرآن الكريم', value: formatNumber(info.count), note: 'مرة' },
    { label: 'الآيات', value: formatNumber(info.ayahs.length), note: 'آية' },
    { label: 'السور', value: formatNumber(info.surahs.length), note: 'سورة' },
  ];
  ensure(tileHeight + 16);
  tiles.forEach((tile, index) => {
    const x = CONTENT.left + CONTENT.width - (index + 1) * tileWidth - index * gap;
    ctx.fillStyle = C.card;
    roundRect(ctx, x, y, tileWidth, tileHeight, 14);
    ctx.fill();
    ctx.strokeStyle = 'rgba(181, 138, 74, 0.5)';
    ctx.lineWidth = 1.6;
    roundRect(ctx, x, y, tileWidth, tileHeight, 14);
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = C.muted;
    ctx.font = `400 22px ${FONT_BODY}`;
    ctx.fillText(tile.label, x + tileWidth / 2, y + 30);
    ctx.fillStyle = C.greenDeep;
    ctx.font = `400 50px ${FONT_TITLE}`;
    ctx.fillText(tile.value, x + tileWidth / 2, y + 76);
    ctx.fillStyle = C.goldDeep;
    ctx.font = `400 22px ${FONT_BODY}`;
    ctx.fillText(tile.note, x + tileWidth / 2, y + 116);
  });
  y += tileHeight + 12;

  const percent = totalWords > 0 ? (info.count / totalWords) * 100 : 0;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = C.muted;
  ctx.font = `400 25px ${FONT_BODY}`;
  ctx.fillText(
    `${formatDecimal(percent, 2)}٪ من إجمالي كلمات القرآن الكريم`,
    PDF_PAGE.width / 2,
    y + 18,
  );
  y += 52;

  // Counted forms as chips.
  if (info.forms.length > 1) {
    const chipFont = `400 28px ${FONT_BODY}`;
    const chipHeight = 52;
    const chipGap = 12;
    ctx.font = chipFont;
    const measured = info.forms.map((form) => ({
      text: form.word,
      count: String(form.count),
      width: ctx.measureText(form.word).width + 58,
    }));
    type Chip = (typeof measured)[number];
    const rows: Chip[][] = [];
    let row: Chip[] = [];
    let rowWidth = 0;
    for (const chip of measured) {
      if (row.length > 0 && rowWidth + chip.width + chipGap > CONTENT.width) {
        rows.push(row);
        row = [];
        rowWidth = 0;
      }
      row.push(chip);
      rowWidth += chip.width + chipGap;
    }
    if (row.length > 0) rows.push(row);

    const sectionHeight = 62 + rows.length * (chipHeight + chipGap) + 44;
    ensure(sectionHeight);
    y = drawSectionTitle(ctx, y, 'أشكال الكلمة المحتسبة');
    for (const chipRow of rows) {
      let right = CONTENT.left + CONTENT.width;
      for (const chip of chipRow) {
        const x = right - chip.width;
        ctx.fillStyle = C.goldSoft;
        roundRect(ctx, x, y, chip.width, chipHeight, chipHeight / 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(181, 138, 74, 0.55)';
        ctx.lineWidth = 1.5;
        roundRect(ctx, x, y, chip.width, chipHeight, chipHeight / 2);
        ctx.stroke();
        ctx.fillStyle = C.greenDeep;
        ctx.font = chipFont;
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        ctx.fillText(chip.text, x + chip.width - 16, y + chipHeight / 2 + 1);
        ctx.fillStyle = C.goldDeep;
        ctx.font = `400 24px ${FONT_BODY}`;
        ctx.textAlign = 'left';
        ctx.fillText(chip.count, x + 16, y + chipHeight / 2 + 1);
        right = x - chipGap;
      }
      y += chipHeight + chipGap;
    }
    ctx.font = `400 23px ${FONT_BODY}`;
    const noteLines = wrapText(
      ctx,
      'هذا العدد يطابق نتائج البحث: يجمع الكلمة مع الكلمات الملحقة بها.',
      CONTENT.width,
    );
    ctx.textAlign = 'right';
    ctx.fillStyle = C.muted;
    for (const line of noteLines) {
      ensure(32);
      ctx.font = `400 23px ${FONT_BODY}`;
      ctx.fillText(line, CONTENT.left + CONTENT.width, y + 14);
      y += 30;
    }
    y += 14;
  }

  // Most frequent surahs table.
  const surahColumns: Column[] = [
    { label: 'السورة', width: 760, align: 'right' },
    { label: 'عدد الظهور', width: 352, align: 'center' },
  ];
  const surahRowHeight = 36;
  ensure(62 + 48 + surahRowHeight * 2);
  y = drawSectionTitle(ctx, y, 'أكثر السور ظهورًا');
  drawTableHeader(ctx, CONTENT.left, y, surahColumns, 44);
  y += 44;
  info.surahs.forEach((surah, index) => {
    ensure(surahRowHeight);
    drawTableRow(
      ctx,
      CONTENT.left,
      y,
      surahColumns,
      [`سورة ${surah.surahName}`, formatNumber(surah.count)],
      surahRowHeight,
      index,
      25,
    );
    y += surahRowHeight;
  });
  y += 20;

  // All occurrence positions in three columns.
  ensure(62 + 60);
  y = drawSectionTitle(
    ctx,
    y,
    `مواضع الظهور (${formatNumber(info.ayahs.length)} آية في ${formatNumber(info.surahs.length)} سورة)`,
  );
  const gridGap = 12;
  const cellWidth = (CONTENT.width - gridGap * 2) / 3;
  const cellHeight = 36;
  for (let start = 0; start < info.ayahs.length; start += 3) {
    ensure(cellHeight);
    for (let offset = 0; offset < 3; offset += 1) {
      const occ = info.ayahs[start + offset];
      if (!occ) break;
      const x = CONTENT.left + CONTENT.width - (offset + 1) * cellWidth - offset * gridGap;
      ctx.fillStyle = offset % 2 === 0 ? C.card : C.rowAlt;
      ctx.fillRect(x, y, cellWidth, cellHeight);
      ctx.strokeStyle = 'rgba(181, 138, 74, 0.35)';
      ctx.lineWidth = 1;
      ctx.strokeRect(x, y, cellWidth, cellHeight);
      ctx.fillStyle = C.ink;
      ctx.font = `400 23px ${FONT_BODY}`;
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      const countSuffix = occ.count > 1 ? ` ×${occ.count}` : '';
      ctx.fillText(
        `سورة ${occ.ayah.surahName} · الآية ${occ.ayah.ayahNumber}${countSuffix}`,
        x + cellWidth - 10,
        y + cellHeight / 2 + 1,
      );
    }
    y += cellHeight;
  }

  finishPages(pages, `تطبيق القرآن الكريم · بطاقة الكلمة «${info.word}»`);
  const pdf = canvasesToPdf(pages);
  return deliverPdfFile('WordCard.pdf', pdf, `بطاقة الكلمة ${info.word}`);
}
