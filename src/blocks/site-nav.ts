import { PRACTICE_EXAMS } from '@/lib/practice/exams';
import { m } from '@/paraglide/messages.js';
import { getLocale } from '@/paraglide/runtime.js';
import type { NavLink } from '@/components/site-header';
import { CALCULATORS } from '@/content/calculators';
import { NAV_DATA } from '@/content/nav.generated';
import { localeText } from '@/content/text';

import { curveCategoryHref, curveCategoryLabel } from './curve-categories';

/**
 * The one list of top-level sections (docs/NAVIGATION.md §2). The site
 * header, the menu on immersive pages and the footer columns are all built
 * from it. Each top-level link goes to its section's hub; a dropdown's group
 * titles go one level down, its items to pages, its footer back to the hub.
 * Lab, wonder and curve names come from `NAV_DATA` (`pnpm nav:data`): the
 * chrome is on every page and must not pull their content in with it.
 */
export function siteNavLinks(): NavLink[] {
  const lang = getLocale() === 'zh' ? 'zh' : 'en';
  const { subjects, wonders, curveCategories } = NAV_DATA;
  return [
    // Solver first (docs/SOLVER_PLAN.md): the product's front door.
    { href: '/solve', label: m['landing.nav.solve']() },
    // Practice tests and calculators are English only
    // (docs/SOLVER_SITE_ARCHITECTURE.md §2).
    ...(lang === 'en'
      ? [
          {
            href: '/practice-tests',
            label: m['landing.nav.practice'](),
            menu: {
              groups: [
                {
                  links: PRACTICE_EXAMS.map((exam) => ({
                    href: `/practice-tests/${exam.slug}`,
                    label: exam.name,
                  })),
                },
              ],
              footer: {
                href: '/practice-tests',
                label: m['landing.nav.practice'](),
              },
            },
          },
          {
            href: '/calculators',
            label: m['landing.nav.calculators'](),
            menu: {
              groups: [
                {
                  links: [
                    ...CALCULATORS.map((calculator) => ({
                      href: `/calculators/${calculator.slug}`,
                      label: calculator.name,
                    })),
                    { href: '/unit-circle', label: 'Unit Circle' },
                  ],
                },
              ],
              footer: {
                href: '/calculators',
                label: m['landing.nav.calculators'](),
              },
            },
          },
        ]
      : []),
    {
      href: '/labs',
      label: m['landing.nav.labs'](),
      menu: {
        groups: subjects.map((subject) => ({
          title: localeText(subject.name, lang),
          href: subject.href,
          links: subject.suites.map((suite) => ({
            href: suite.href,
            label: localeText(suite.name, lang),
            note: m['labs.index.chapters']({ count: suite.chapters }),
          })),
        })),
        footer: {
          href: '/labs',
          label: m['landing.nav.all_labs']({ count: NAV_DATA.labCount }),
        },
      },
    },
    {
      href: '/wonders',
      label: m['landing.nav.wonders'](),
      menu: {
        groups: [
          {
            links: wonders.map((wonder) => ({
              href: wonder.href,
              label: localeText(wonder.name, lang),
              note: localeText(wonder.question, lang),
            })),
          },
        ],
        footer: {
          href: '/wonders',
          label: m['landing.nav.all_wonders']({ count: wonders.length }),
        },
      },
    },
    {
      href: '/curves',
      label: m['landing.nav.curves'](),
      menu: {
        groups: [
          {
            links: curveCategories.map(({ category, examples }) => ({
              href: curveCategoryHref(category),
              label: curveCategoryLabel(category),
              note: examples
                .map((name) => localeText(name, lang))
                .join(lang === 'zh' ? '、' : ', '),
            })),
          },
        ],
        footer: {
          href: '/curves',
          label: m['landing.nav.all_curves']({ count: NAV_DATA.curveCount }),
        },
      },
    },
    { href: '/creator', label: m['landing.nav.create']() },
    { href: '/pricing', label: m['landing.nav.pricing']() },
  ];
}
