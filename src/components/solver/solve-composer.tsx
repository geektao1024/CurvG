import { useEffect, useRef, useState } from 'react';
import { ArrowRight, ArrowUp, Camera } from 'lucide-react';

import { cn } from '@/lib/utils';

/**
 * The question box shared by the home hero and the /solve workspace. Enter
 * sends, Shift+Enter adds a line, the box grows with the text. `submitText`
 * turns the round arrow into a labelled "Solve →" button (home hero).
 * `overlay` draws something in the empty box (the home hero's typed example
 * requests) until the box is focused; `onSendEmpty` lets the button send
 * whatever that overlay shows. `onPhoto` adds the camera button (on phones
 * it offers the camera) and accepts pasted or dropped images.
 */

function imageFrom(list: DataTransferItemList | FileList | null | undefined) {
  if (!list) return undefined;
  for (let i = 0; i < list.length; i += 1) {
    const item = list[i];
    const file = item instanceof File ? item : item.getAsFile();
    if (file && file.type.startsWith('image/')) return file;
  }
  return undefined;
}
export function Composer({
  value,
  onChange,
  onSend,
  placeholder,
  sendLabel,
  submitText,
  busy,
  autoFocus,
  large,
  footer,
  overlay,
  onOverlayChange,
  onSendEmpty,
  onPhoto,
  photoLabel,
}: {
  value: string;
  onChange: (value: string) => void;
  onSend: (question: string) => void;
  placeholder: string;
  sendLabel: string;
  submitText?: string;
  busy?: boolean;
  autoFocus?: boolean;
  large?: boolean;
  footer?: React.ReactNode;
  /** Drawn while the box is empty and not focused; gets whether it shows. */
  overlay?: (shown: boolean) => React.ReactNode;
  /** Told whenever the overlay shows or hides. */
  onOverlayChange?: (shown: boolean) => void;
  /** The button with an empty box (only while the overlay shows). */
  onSendEmpty?: () => void;
  /** A photo was picked, pasted or dropped. */
  onPhoto?: (file: File) => void;
  photoLabel?: string;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [focused, setFocused] = useState(false);
  const empty = value.trim().length === 0;
  const overlayShown = Boolean(overlay) && empty && !focused;
  useEffect(() => {
    onOverlayChange?.(overlayShown);
  }, [overlayShown, onOverlayChange]);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 220)}px`;
  }, [value]);
  const canSend = !empty && !busy;
  const canSendEmpty = Boolean(onSendEmpty) && overlayShown && !busy;
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (canSend) onSend(value);
        else if (canSendEmpty) onSendEmpty?.();
      }}
      onDragOver={
        onPhoto
          ? (event) => {
              if (!Array.from(event.dataTransfer.types).includes('Files'))
                return;
              event.preventDefault();
              setDragging(true);
            }
          : undefined
      }
      onDragLeave={onPhoto ? () => setDragging(false) : undefined}
      onDrop={
        onPhoto
          ? (event) => {
              const file = imageFrom(event.dataTransfer.files);
              setDragging(false);
              if (!file) return;
              event.preventDefault();
              onPhoto(file);
            }
          : undefined
      }
      className={cn(
        'bg-card focus-within:border-primary/50 rounded-2xl border shadow-[0_1px_2px_rgba(29,35,33,0.04),0_8px_24px_-16px_rgba(29,35,33,0.18)] transition-colors',
        dragging && 'border-primary ring-primary/20 ring-4'
      )}
    >
      <div className="grid">
        <textarea
          ref={ref}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          onPaste={
            onPhoto
              ? (event) => {
                  const file = imageFrom(event.clipboardData?.items);
                  if (!file) return;
                  event.preventDefault();
                  onPhoto(file);
                }
              : undefined
          }
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onKeyDown={(event) => {
            if (
              event.key === 'Enter' &&
              !event.shiftKey &&
              !event.nativeEvent.isComposing
            ) {
              event.preventDefault();
              if (canSend) onSend(value);
            }
          }}
          rows={large ? 2 : 1}
          maxLength={2000}
          autoFocus={autoFocus}
          placeholder={overlayShown ? '' : placeholder}
          aria-label={placeholder}
          className={cn(
            'placeholder:text-muted-foreground/70 block w-full resize-none bg-transparent px-4 pt-3.5 outline-none [grid-area:1/1]',
            large
              ? 'min-h-[80px] text-base leading-7 sm:text-[17px]'
              : 'min-h-[44px] text-[15px]'
          )}
        />
        {overlay ? (
          <div
            className={cn(
              'text-foreground/85 pointer-events-none px-4 pt-3.5 pb-1 font-medium [grid-area:1/1]',
              large ? 'text-base leading-7 sm:text-[17px]' : 'text-[15px]',
              !overlayShown && 'hidden'
            )}
          >
            {overlay(overlayShown)}
          </div>
        ) : null}
      </div>
      <div className="flex items-center justify-between gap-3 px-2.5 pb-2.5">
        <div className="text-muted-foreground flex min-w-0 items-center gap-2 pl-1.5 text-xs">
          {onPhoto ? (
            <>
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                disabled={busy}
                aria-label={photoLabel}
                title={photoLabel}
                className="hover:bg-muted hover:text-foreground -ml-1 inline-flex size-9 shrink-0 items-center justify-center rounded-full border transition-colors disabled:opacity-40"
              >
                <Camera className="size-4" />
              </button>
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                className="hidden"
                tabIndex={-1}
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  event.target.value = '';
                  if (file) onPhoto(file);
                }}
              />
            </>
          ) : null}
          {footer ? <span className="min-w-0">{footer}</span> : null}
        </div>
        {submitText ? (
          <button
            type="submit"
            disabled={!canSend && !canSendEmpty}
            className="bg-primary text-primary-foreground group inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full px-5 text-sm font-medium transition-[opacity,box-shadow] hover:shadow-[0_6px_18px_-8px_var(--primary)] disabled:opacity-40"
          >
            {submitText}
            {/* Phones get the arrow; a keyboard gets the key that sends. */}
            <ArrowRight
              className="size-4 transition-transform group-hover:translate-x-0.5 sm:hidden"
              aria-hidden
            />
            <kbd
              aria-hidden
              className="border-primary-foreground/30 bg-primary-foreground/10 -mr-1 hidden h-5 min-w-5 items-center justify-center rounded-[5px] border px-1 font-mono text-[11px] leading-none sm:inline-flex"
            >
              ↵
            </kbd>
          </button>
        ) : (
          <button
            type="submit"
            disabled={!canSend}
            className="bg-primary text-primary-foreground inline-flex size-9 shrink-0 items-center justify-center rounded-full transition-opacity disabled:opacity-35"
            aria-label={sendLabel}
            title={sendLabel}
          >
            <ArrowUp className="size-4" />
          </button>
        )}
      </div>
    </form>
  );
}
