// Wrap the app in <ApiProvider> in server mode. In static mode it renders children as-is.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { apiEnabled } from './config';
import { ApiError } from './client';

function makeClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        // Don't retry client errors (401, 404, 409…).
        retry: (n, e) => !(e instanceof ApiError && e.status < 500) && n < 2,
      },
    },
  });
}

export function ApiProvider({ children }: { children: ReactNode }) {
  const [client] = useState(makeClient);
  if (!apiEnabled) return <>{children}</>;
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
