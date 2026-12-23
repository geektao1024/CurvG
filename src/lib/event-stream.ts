/**
 * A server-sent-events response for long model calls (/api/solve,
 * /api/practice): `run` gets `send` and an abort signal that fires when the
 * client goes away; a 10-second heartbeat keeps proxies from closing an idle
 * stream. A thrown error becomes one `onError` event; `afterError` then runs
 * while the stream is still open (Workers may stop work once it closes).
 */
export function eventStreamResponse<E>(
  run: (send: (event: E) => void, signal: AbortSignal) => Promise<void>,
  options: {
    onError: (error: unknown) => E;
    afterError?: (error: unknown) => Promise<unknown>;
    setCookie?: string;
  }
): Response {
  const encoder = new TextEncoder();
  const abort = new AbortController();
  let open = true;
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const send = (event: E) => {
        if (!open) return;
        try {
          controller.enqueue(
            encoder.encode(`data: ${JSON.stringify(event)}\n\n`)
          );
        } catch {
          open = false;
        }
      };
      const heartbeat = setInterval(() => {
        if (!open) return;
        try {
          controller.enqueue(encoder.encode(': heartbeat\n\n'));
        } catch {
          open = false;
          abort.abort();
        }
      }, 10_000);
      void run(send, abort.signal)
        .catch(async (error) => {
          send(options.onError(error));
          await options.afterError?.(error)?.catch(() => undefined);
        })
        .finally(() => {
          clearInterval(heartbeat);
          if (!open) return;
          open = false;
          try {
            controller.close();
          } catch {}
        });
    },
    cancel() {
      open = false;
      abort.abort();
    },
  });
  const headers = new Headers({
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Accel-Buffering': 'no',
  });
  if (options.setCookie) headers.append('Set-Cookie', options.setCookie);
  return new Response(stream, { headers });
}
