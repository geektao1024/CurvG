import { CURVE_CATEGORY_ORDER, CURVES, getCurvesByCategory } from './curves';
import {
  chapterPath,
  publicLabs,
  publicSubjects,
  subjectPath,
  suitesForSubject,
} from './labs';
import type { NavData } from './nav-types';
import { publicWonders, wonderPath } from './wonders';

/**
 * What the header, sidebar and footer say about the learning sections:
 * names, links and counts, taken from the content itself. The chrome is on
 * every page and the content is several hundred KB of script, so the chrome
 * reads the copy in `nav.generated.ts`; run `pnpm nav:data` after adding or
 * renaming a lab, wonder or curve (tests/nav-data.test.ts fails until then).
 */
export function buildNavData(): NavData {
  return {
    labCount: publicLabs().length,
    subjects: publicSubjects().map((subject) => ({
      name: subject.name,
      href: subjectPath(subject.id),
      suites: suitesForSubject(subject.id).map((suite) => ({
        name: suite.name,
        href: chapterPath(suite, suite.chapters[0]),
        chapters: suite.chapters.length,
      })),
    })),
    wonders: publicWonders().map((wonder) => ({
      name: wonder.name,
      question: wonder.question,
      href: wonderPath(wonder),
    })),
    curveCount: CURVES.length,
    curveCategories: CURVE_CATEGORY_ORDER.map((category) => ({
      category,
      examples: getCurvesByCategory(category)
        .slice(0, 3)
        .map((curve) => curve.name),
    })),
  };
}
