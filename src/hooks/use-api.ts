"use client";

import { useCallback, useEffect, useState } from "react";
import { fetchApi } from "@/lib/api-client";

interface Result<T> {
  key: string;
  data?: T;
  error?: string;
  updatedAt?: Date;
}

export interface ApiState<T> {
  /** Last successful data; kept on screen while a new request is in flight. */
  data: T | undefined;
  error: string | undefined;
  isLoading: boolean;
  /** When `data` was received. */
  updatedAt: Date | undefined;
  retry: () => void;
}

export function useApi<T>(url: string): ApiState<T> {
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<Result<T>>({ key: "" });
  const key = `${url}#${attempt}`;

  useEffect(() => {
    const controller = new AbortController();
    fetchApi<T>(url, controller.signal).then(
      (data) => setResult({ key, data, updatedAt: new Date() }),
      (error: unknown) => {
        if (controller.signal.aborted) return;
        const message = error instanceof Error ? error.message : "Request failed.";
        setResult({ key, error: message });
      },
    );
    return () => controller.abort();
  }, [url, key]);

  const retry = useCallback(() => setAttempt((value) => value + 1), []);
  const isLoading = result.key !== key;

  return {
    data: result.data,
    error: isLoading ? undefined : result.error,
    isLoading,
    updatedAt: result.updatedAt,
    retry,
  };
}
