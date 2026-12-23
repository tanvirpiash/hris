import 'server-only';
import { PDFDocument, type PDFFont, type PDFPage, rgb, StandardFonts } from 'pdf-lib';
import { dateLabel, localDate, monthRange } from '@/lib/calendar';
import { DEPARTMENTS, label } from '@/lib/options';
import type { PayLine, payrollRun, payslip } from '@/server/db/schema';

type Slip = typeof payslip.$inferSelect;
type Run = typeof payrollRun.$inferSelect;

const INK = rgb(0.13, 0.12, 0.18);
const MUTED = rgb(0.45, 0.44, 0.5);
const LINE = rgb(0.87, 0.86, 0.9);
const BRAND = rgb(0.33, 0.22, 0.62);
const BAND = rgb(0.95, 0.93, 0.99);
const RED = rgb(0.78, 0.16, 0.2);

/** Characters the standard (WinAnsi) fonts can draw; anything else becomes "?". */
const REPLACE: Record<string, string> = {
   '‘': "'",
   '’': "'",
   '“': '"',
   '”': '"',
   '–': '-',
   '—': '-',
   '…': '...',
   ' ': ' ',
   '−': '-',
   '÷': '/',
};
function safe(font: PDFFont, text: string) {
   let out = '';
   for (const ch of text) {
      const c = REPLACE[ch] ?? ch;
      try {
         font.encodeText(c);
         out += c;
      } catch {
         out += '?';
      }
   }
   return out;
}

const money = (n: number) => `BDT ${Math.round(n).toLocaleString('en-IN')}`;
const monthLabel = (m: string) =>
   new Date(`${m}-01T00:00:00Z`).toLocaleDateString('en-GB', {
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
   });
const num = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));

/** A4 payslip for one employee and month. */
export async function payslipPdf(slip: Slip, run: Run, company: { name: string; timezone: string }) {
   const doc = await PDFDocument.create();
   doc.setTitle(`Payslip ${monthLabel(run.month)} - ${slip.name}`);
   doc.setAuthor(company.name);
   doc.setCreator(company.name);
   const page: PDFPage = doc.addPage([595.28, 841.89]);
   const regular = await doc.embedFont(StandardFonts.Helvetica);
   const bold = await doc.embedFont(StandardFonts.HelveticaBold);
   const { width, height } = page.getSize();
   const M = 48;
   const right = width - M;

   const text = (
      s: string,
      x: number,
      y: number,
      o: { size?: number; font?: PDFFont; color?: ReturnType<typeof rgb>; align?: 'left' | 'right' } = {},
   ) => {
      const font = o.font ?? regular;
      const size = o.size ?? 10;
      const t = safe(font, s);
      const w = font.widthOfTextAtSize(t, size);
      page.drawText(t, { x: o.align === 'right' ? x - w : x, y, size, font, color: o.color ?? INK });
   };
   const rule = (y: number, x1 = M, x2 = right, color = LINE) =>
      page.drawLine({ start: { x: x1, y }, end: { x: x2, y }, thickness: 0.8, color });

   // Header band
   page.drawRectangle({ x: 0, y: height - 110, width, height: 110, color: BAND });
   text(company.name, M, height - 52, { size: 20, font: bold, color: BRAND });
   text('Payslip', M, height - 76, { size: 12, color: MUTED });
   text(monthLabel(run.month), right, height - 52, { size: 16, font: bold, align: 'right' });
   const { start, end } = monthRange(run.month);
   text(`Pay period ${dateLabel(start)} - ${dateLabel(end)}`, right, height - 72, {
      size: 9,
      color: MUTED,
      align: 'right',
   });
   if (run.status === 'draft') {
      text('DRAFT - not final', right, height - 92, { size: 11, font: bold, color: RED, align: 'right' });
   } else if (run.finalizedAt) {
      text(`Finalized ${dateLabel(localDate(run.finalizedAt, company.timezone))}`, right, height - 92, {
         size: 9,
         color: MUTED,
         align: 'right',
      });
   }

   // Employee
   let y = height - 145;
   const field = (k: string, v: string, x: number, yy: number) => {
      text(k.toUpperCase(), x, yy, { size: 7.5, font: bold, color: MUTED });
      text(v, x, yy - 14, { size: 11 });
   };
   const col = (width - 2 * M) / 3;
   field('Employee', slip.name, M, y);
   field('Employee ID', slip.employeeCode, M + col, y);
   field('Department', label(DEPARTMENTS, slip.department), M + 2 * col, y);
   y -= 38;
   field('Designation', slip.designation, M, y);
   field('Paid days', `${slip.employedDays} of ${slip.calendarDays}`, M + col, y);
   field('Day rate', money(slip.dayRate), M + 2 * col, y);

   // Attendance strip
   y -= 36;
   page.drawRectangle({ x: M, y: y - 34, width: right - M, height: 44, color: rgb(0.98, 0.98, 0.99) });
   rule(y + 10);
   rule(y - 34);
   const stats: [string, string][] = [
      ['Working days', String(slip.workingDays)],
      ['Present', String(slip.presentDays)],
      ['Unpaid leave', num(slip.unpaidLeaveDays)],
      ['Absent', String(slip.absentDays)],
      ['Late', String(slip.lateCount)],
   ];
   const sw = (right - M) / stats.length;
   stats.forEach(([k, v], i) => {
      text(v, M + 12 + i * sw, y - 8, { size: 13, font: bold });
      text(k, M + 12 + i * sw, y - 24, { size: 8, color: MUTED });
   });

   // Earnings | Deductions
   y -= 70;
   const gap = 24;
   const half = (right - M - gap) / 2;
   const leftX = M;
   const rightX = M + half + gap;
   const earnings: PayLine[] = [...slip.earnings];
   if (slip.bonus > 0) earnings.push({ label: 'Bonus / adjustment', amount: slip.bonus });
   const deductions: PayLine[] = [...slip.deductions];
   if (slip.otherDeduction > 0) deductions.push({ label: 'Other deduction', amount: slip.otherDeduction });

   const table = (title: string, lines: PayLine[], x: number, top: number) => {
      text(title, x, top, { size: 11, font: bold, color: BRAND });
      rule(top - 8, x, x + half, BRAND);
      let yy = top - 26;
      if (!lines.length) {
         text('None', x, yy, { size: 10, color: MUTED });
         yy -= 20;
      }
      for (const l of lines) {
         text(l.label, x, yy, { size: 10 });
         text(money(l.amount), x + half, yy, { size: 10, align: 'right' });
         if (l.detail) {
            yy -= 12;
            text(l.detail, x, yy, { size: 8, color: MUTED });
         }
         yy -= 8;
         rule(yy, x, x + half);
         yy -= 14;
      }
      return yy;
   };
   const endL = table('Earnings', earnings, leftX, y);
   const endR = table('Deductions', deductions, rightX, y);
   y = Math.min(endL, endR) - 4;
   text('Gross pay', leftX, y, { size: 10, font: bold });
   text(money(slip.gross), leftX + half, y, { size: 10, font: bold, align: 'right' });
   text('Total deductions', rightX, y, { size: 10, font: bold });
   text(money(slip.totalDeductions), rightX + half, y, { size: 10, font: bold, align: 'right' });

   // Net pay
   y -= 44;
   page.drawRectangle({ x: M, y: y - 14, width: right - M, height: 46, color: BRAND });
   text('NET PAY', M + 16, y + 4, { size: 12, font: bold, color: rgb(1, 1, 1) });
   text(money(slip.net), right - 16, y + 2, { size: 18, font: bold, color: rgb(1, 1, 1), align: 'right' });

   if (slip.adjustmentNote) {
      y -= 44;
      text('Note', M, y, { size: 8, font: bold, color: MUTED });
      text(slip.adjustmentNote.slice(0, 120), M, y - 14, { size: 10 });
   }

   // Footer
   rule(60);
   text('Computer-generated payslip; no signature required.', M, 44, { size: 8, color: MUTED });
   const stamp = new Date().toLocaleString('en-GB', {
      timeZone: company.timezone,
      dateStyle: 'medium',
      timeStyle: 'short',
   });
   text(`Generated ${stamp}`, right, 44, { size: 8, color: MUTED, align: 'right' });

   return doc.save();
}
