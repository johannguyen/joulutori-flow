type Backend = 'rust' | 'dotnet';
const storageKey = 'joulutori.backend.v1';
let selected: Backend | undefined;

export function chooseBackend(compare: boolean, storage?: Pick<Storage, 'getItem' | 'setItem'>, random = Math.random): Backend | null {
  if (!compare) return null;
  try {
    const saved = storage?.getItem(storageKey);
    if (saved === 'rust' || saved === 'dotnet') return saved;
  } catch { /* Storage can be disabled. The in-memory choice still applies on this page. */ }
  const picked = random() < 0.5 ? 'rust' : 'dotnet';
  try { storage?.setItem(storageKey, picked); } catch { /* Keep the in-memory choice. */ }
  return picked;
}

function compareEnabled() {
  return typeof document !== 'undefined' && !!document.querySelector('meta[name="joulutori-compare"]');
}

function tabStorage() {
  try { return window.sessionStorage; } catch { return undefined; }
}

export function backendPath(path: string) {
  if (!compareEnabled()) return path;
  selected ??= chooseBackend(true, tabStorage()) ?? undefined;
  return selected ? `/backend/${selected}${path}` : path;
}

export function failoverBackend() {
  if (!compareEnabled() || !selected) return false;
  selected = selected === 'rust' ? 'dotnet' : 'rust';
  try { tabStorage()?.setItem(storageKey, selected); } catch { /* Storage is optional. */ }
  return true;
}
