import type { CurveCategory } from './curves';
import type { LocaleText } from './text';

/** Names and links of the learning sections, for the site chrome. */
export type NavData = {
  labCount: number;
  subjects: {
    name: LocaleText;
    href: string;
    suites: { name: LocaleText; href: string; chapters: number }[];
  }[];
  wonders: { name: LocaleText; question: LocaleText; href: string }[];
  curveCount: number;
  curveCategories: { category: CurveCategory; examples: LocaleText[] }[];
};
