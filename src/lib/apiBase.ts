const RAW_API_BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.trim().replace(/\/+$/, '') || '';

export function resolveApiUrl(pathOrUrl: string): string {
  if (!RAW_API_BASE) return pathOrUrl;
  if (pathOrUrl.startsWith('/api/') || pathOrUrl.startsWith('/media/')) {
    return `${RAW_API_BASE}${pathOrUrl}`;
  }
  return pathOrUrl;
}

let installed = false;

export function installRemoteApiBridge(): void {
  if (installed || typeof window === 'undefined' || !RAW_API_BASE) return;
  installed = true;

  const originalFetch = window.fetch.bind(window);
  window.fetch = (input: RequestInfo | URL, init?: RequestInit) => {
    if (typeof input === 'string') {
      return originalFetch(resolveApiUrl(input), init);
    }
    if (input instanceof Request) {
      const url = new URL(input.url, window.location.origin);
      if (url.origin === window.location.origin && (url.pathname.startsWith('/api/') || url.pathname.startsWith('/media/'))) {
        const target = `${RAW_API_BASE}${url.pathname}${url.search}`;
        return originalFetch(new Request(target, input), init);
      }
    }
    return originalFetch(input, init);
  };

  const NativeEventSource = window.EventSource;
  if (NativeEventSource) {
    const PatchedEventSource = function (url: string | URL, eventSourceInitDict?: EventSourceInit) {
      const resolved = typeof url === 'string' ? resolveApiUrl(url) : url;
      return new NativeEventSource(resolved, eventSourceInitDict);
    } as unknown as typeof EventSource;
    PatchedEventSource.prototype = NativeEventSource.prototype;
    window.EventSource = PatchedEventSource;
  }
}
