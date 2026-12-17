'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { consumeNdjsonStream, isAbortError } from './stream-ndjson';

interface StartEvalStreamOptions<TEvent extends { type: string }> {
  url: string;
  body: unknown;
  onEvent: (event: TEvent) => void;
  cancelMessage: string;
  defaultErrorMessage: string;
  onBeforeStart?: () => void;
  onError?: (err: unknown) => void;
  onFinally?: () => void;
}

export function useEvalStream() {
  const [isRunning, setIsRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => () => abortRef.current?.abort(), []);

  const stopStream = useCallback(() => {
    abortRef.current?.abort();
  }, []);

  const startStream = useCallback(
    async <TEvent extends { type: string }>({
      url,
      body,
      onEvent,
      cancelMessage,
      defaultErrorMessage,
      onBeforeStart,
      onError,
      onFinally,
    }: StartEvalStreamOptions<TEvent>): Promise<boolean> => {
      if (abortRef.current) return false;

      setError(null);
      onBeforeStart?.();
      setIsRunning(true);

      const controller = new AbortController();
      abortRef.current = controller;

      try {
        await consumeNdjsonStream<TEvent>(url, body, onEvent, controller.signal);
        return true;
      } catch (err) {
        if (isAbortError(err)) {
          setError(cancelMessage);
        } else {
          setError(err instanceof Error ? err.message : defaultErrorMessage);
        }
        onError?.(err);
        return false;
      } finally {
        abortRef.current = null;
        setIsRunning(false);
        onFinally?.();
      }
    },
    []
  );

  return { isRunning, error, setError, startStream, stopStream };
}
