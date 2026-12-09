/** One page of a bundled manual: title, page in the bundled PDF, page in the original manual PDF. */
export type ManualItem = { t: string; p: number; m: number };
export type ManualCategory = { id: string; title: string; subtitle: string; items: ManualItem[] };
export type ManualData = {
  pages: number;
  categories: ManualCategory[];
  codes: { c: string; d: string }[];
  text: { p: number; x: string }[];
};
