/** Whole taka with lakh grouping, as used in Bangladesh: 123456 → "1,23,456". */
export const amount = (n: number) => Math.round(n).toLocaleString('en-IN');

/** "৳ 1,23,456" for screens. (PDFs use `amount` with "BDT": the standard PDF fonts lack ৳.) */
export const taka = (n: number) => `৳ ${amount(n)}`;

export const monthName = (month: string) =>
   new Date(`${month}-01T00:00:00Z`).toLocaleDateString('en-GB', {
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
   });
