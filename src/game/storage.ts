/**
 * localStorage that never throws. It can be missing or throw a SecurityError in
 * sandboxed iframes and some private-browsing modes; the game must still boot
 * (it just won't remember anything between visits).
 */
function probe(): Storage | null {
  try {
    const s = globalThis.localStorage;
    if (!s) return null;
    s.getItem('infotech.probe');
    return s;
  } catch {
    return null;
  }
}

const raw = probe();

/** A Storage-shaped wrapper whose methods swallow quota and security errors. */
export const store: Storage | null = raw && {
  get length() {
    try {
      return raw.length;
    } catch {
      return 0;
    }
  },
  key: (i: number) => {
    try {
      return raw.key(i);
    } catch {
      return null;
    }
  },
  getItem: (k: string) => {
    try {
      return raw.getItem(k);
    } catch {
      return null;
    }
  },
  setItem: (k: string, v: string) => {
    try {
      raw.setItem(k, v);
    } catch {
      /* full or blocked: keep playing */
    }
  },
  removeItem: (k: string) => {
    try {
      raw.removeItem(k);
    } catch {
      /* ignore */
    }
  },
  clear: () => {
    try {
      raw.clear();
    } catch {
      /* ignore */
    }
  },
};

export function storedNumber(key: string, fallback: number, min: number, max: number): number {
  const s = store?.getItem(key);
  const v = Number(s);
  return s != null && s !== '' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback;
}
