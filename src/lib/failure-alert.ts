/**
 * When does a failing feature deserve an email (docs/SOLVER_PLAN.md §7)?
 *
 * Between 2026-12-11 and 12-19 every solver answer failed and nobody knew.
 * The rules are plain on purpose: count failures and successes of the last
 * day, and speak up when failures are more than bad luck. One email per area
 * per twelve hours.
 */

export type AlertArea =
  | 'solve'
  | 'practice'
  | 'photo'
  | 'video_match'
  | 'render'
  | 'fallback';

export const ALERT_WINDOW_MS = 24 * 60 * 60_000;
export const ALERT_COOLDOWN_MS = 12 * 60 * 60_000;

/** `minShare` is failures ÷ all attempts in the window. */
export const ALERT_RULES: Record<
  AlertArea,
  { minFailures: number; minShare: number }
> = {
  solve: { minFailures: 2, minShare: 0.3 },
  practice: { minFailures: 2, minShare: 0.3 },
  photo: { minFailures: 2, minShare: 0.3 },
  video_match: { minFailures: 3, minShare: 0.3 },
  // Templates never failed in 40 renders: the first failure is news.
  render: { minFailures: 1, minShare: 0 },
  // The backup model answering means the main one is down or out of money.
  fallback: { minFailures: 3, minShare: 0.3 },
};

export function shouldAlert(
  area: AlertArea,
  counts: { failures: number; successes: number }
): boolean {
  const rule = ALERT_RULES[area];
  if (counts.failures < rule.minFailures) return false;
  const attempts = counts.failures + counts.successes;
  return counts.failures / attempts >= rule.minShare;
}

const AREA_NAMES: Record<AlertArea, string> = {
  solve: '解题',
  practice: '出练习卷',
  photo: '拍照识题',
  video_match: '匹配视频模板',
  render: '视频渲染',
  fallback: '主模型（DeepSeek）',
};

const AREA_CHECKS: Record<AlertArea, string> = {
  solve: '先看 DeepSeek 余额，再看 KIE 备用是否可用。',
  practice: '先看 DeepSeek 余额，再看 KIE 备用是否可用。',
  photo: '先看 DeepSeek 余额，再看 KIE 备用是否可用。',
  video_match: '先看 DeepSeek 余额。匹配失败不影响解题，但答案下没有视频卡片。',
  render: '看渲染服务是否在线，以及这次渲染的报错。失败的渲染已经退回额度。',
  fallback: '用户还能正常用，是备用模型在答。先看 DeepSeek 余额。',
};

/** The email, in Chinese for the owner. No user data in it, ever. */
export function alertEmail(params: {
  area: AlertArea;
  failures: number;
  successes: number;
  /** Error code → count, most frequent first. */
  codes: [string, number][];
  appName: string;
}): { subject: string; text: string } {
  const { area, failures, successes, codes, appName } = params;
  const name = AREA_NAMES[area];
  const attempts = failures + successes;
  return {
    subject: `[${appName}] ${name}出错：24 小时内 ${failures}/${attempts} 次失败`,
    text: [
      `${name}在过去 24 小时失败了 ${failures} 次，成功 ${successes} 次。`,
      codes.length
        ? `错误码：${codes.map(([code, n]) => `${code} × ${n}`).join('，')}`
        : '',
      '',
      AREA_CHECKS[area],
      '',
      '同一项 12 小时内只发一封。收件人在后台 设置 → 邮件 → 告警邮箱 修改。',
    ]
      .filter((line, i, all) => line !== '' || all[i - 1] !== '')
      .join('\n'),
  };
}
