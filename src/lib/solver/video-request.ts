/**
 * Does this text ask for a video rather than an answer? The home page box
 * takes both, and people do paste "make an animation of…" into the solver.
 * It needs a verb of making near the word, so "a video game costs $40" and
 * "an animated film sold 3 tickets" stay math problems.
 */
const PATTERNS: RegExp[] = [
  /\b(make|create|generate|build|produce|render|design|give me|i (?:want|need)|turn .{1,40} into)\b.{0,80}\b(animation|animated (?:video|explainer)|animator|video(?! ?games?)|manim)\b/is,
  /^\s*(please\s+)?(animate|animation (?:of|for|about|showing)|an? animation|video (?:of|for|about|explaining)|manim)\b/i,
  /(做|制作|生成|创建|画|来|要|出|想要).{0,24}(动画|视频|影片)/s,
  /^\s*(动画|视频)(演示|讲解|展示|：|:)/,
  /(动画|视频)(演示|讲解)/,
  /(создай|сделай|сгенерируй|нужн[ао]).{0,60}(анимаци|видео)/is,
  /(анимаци|видео)\S*.{0,40}(жаса|жасап|керек)/is,
  /\b(crea|haz|hacer|genera|quiero)\b.{0,60}\b(animaci[oó]n|v[ií]deo)\b/is,
];

export function asksForVideo(text: string): boolean {
  const head = text.slice(0, 600);
  return PATTERNS.some((pattern) => pattern.test(head));
}
