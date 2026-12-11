import { useState, type FormEvent } from 'react';
import { ArrowRight, Loader2 } from 'lucide-react';

import {
  PRACTICE_COUNTS,
  PRACTICE_DIFFICULTIES,
  type PracticeCount,
  type PracticeDifficulty,
} from '@/lib/practice/types';
import { cn } from '@/lib/utils';

export type PracticeBuilderCopy = {
  topicLabel: string;
  topicPlaceholder: string;
  count: string;
  difficulty: string;
  difficulties: Record<PracticeDifficulty, string>;
  questions: (count: number) => string;
  start: string;
};

export type PracticeStartOptions = {
  topic?: string;
  units?: string[];
  count: PracticeCount;
  difficulty: PracticeDifficulty;
};

function Segmented<T extends string | number>({
  label,
  value,
  options,
  format,
  onChange,
}: {
  label: string;
  value: T;
  options: readonly T[];
  format: (option: T) => string;
  onChange: (option: T) => void;
}) {
  return (
    <fieldset className="min-w-0">
      <legend className="text-muted-foreground mb-1.5 text-xs font-medium">
        {label}
      </legend>
      <div className="bg-muted inline-flex flex-wrap gap-1 rounded-full p-1">
        {options.map((option) => (
          <button
            key={option}
            type="button"
            aria-pressed={option === value}
            onClick={() => onChange(option)}
            className={cn(
              'h-8 rounded-full px-3 text-[13px] font-medium transition-colors',
              option === value
                ? 'bg-background text-foreground shadow-sm'
                : 'text-muted-foreground hover:text-foreground'
            )}
          >
            {format(option)}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

/**
 * Settings for a new practice test: an optional topic box, question count
 * and difficulty, with the defaults picked (10, mixed). `onStart` hands the
 * choice to the page, which opens the solver with it.
 */
export function PracticeBuilder({
  copy,
  withTopic = false,
  units,
  busy = false,
  onStart,
  className,
}: {
  copy: PracticeBuilderCopy;
  withTopic?: boolean;
  /** Exam units: the test is limited to them (empty means all). */
  units?: string[];
  busy?: boolean;
  onStart: (options: PracticeStartOptions) => void;
  className?: string;
}) {
  const [topic, setTopic] = useState('');
  const [count, setCount] = useState<PracticeCount>(10);
  const [difficulty, setDifficulty] = useState<PracticeDifficulty>('mixed');
  const ready = !withTopic || topic.trim().length > 0;

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!ready || busy) return;
    onStart({
      ...(withTopic ? { topic: topic.trim() } : {}),
      ...(units?.length ? { units } : {}),
      count,
      difficulty,
    });
  }

  return (
    <form onSubmit={submit} className={cn('grid gap-4', className)}>
      {withTopic ? (
        <label className="grid gap-1.5">
          <span className="text-sm font-medium">{copy.topicLabel}</span>
          <input
            value={topic}
            onChange={(event) => setTopic(event.target.value)}
            maxLength={300}
            placeholder={copy.topicPlaceholder}
            className="bg-background focus-visible:ring-ring/40 h-11 rounded-xl border px-3.5 text-[15px] outline-none focus-visible:ring-2"
          />
        </label>
      ) : null}
      <div className="flex flex-wrap gap-x-5 gap-y-3">
        <Segmented
          label={copy.count}
          value={count}
          options={PRACTICE_COUNTS}
          format={(n) => copy.questions(n)}
          onChange={setCount}
        />
        <Segmented
          label={copy.difficulty}
          value={difficulty}
          options={PRACTICE_DIFFICULTIES}
          format={(d) => copy.difficulties[d]}
          onChange={setDifficulty}
        />
      </div>
      <div>
        <button
          type="submit"
          disabled={!ready || busy}
          className="bg-foreground text-background inline-flex h-10 items-center gap-2 rounded-full px-5 text-sm font-medium transition-opacity disabled:opacity-40"
        >
          {busy ? <Loader2 className="size-4 animate-spin" /> : null}
          {copy.start}
          {busy ? null : <ArrowRight className="size-4" />}
        </button>
      </div>
    </form>
  );
}
