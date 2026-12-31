import { WHAT, failureText } from './failure.mjs';

export const unreadableLine = lang => failureText(WHAT.record, 'unreadable', lang);
/** Non-ok states (the original text must be preserved) */
export const isUnreadable = status => status === 'corrupt' || status === 'unsupported';

export function readStored(raw, { v = 1, shape = () => true } = {}) {
  if (raw === undefined || raw === null || raw === '') return { status: 'none', value: null };
  if (typeof raw !== 'string') return { status: 'corrupt', value: null };
  let value;
  try { value = JSON.parse(raw); } catch { return { status: 'corrupt', value: null }; }
  if (!value || typeof value !== 'object' || Array.isArray(value)) return { status: 'corrupt', value: null };
  if (value.v !== v) return { status: 'unsupported', value: null };
  return shape(value) ? { status: 'ok', value } : { status: 'corrupt', value: null };
}

export function readKept(read, size) {
  const kept = [];
  const take = raw => { const at = kept.findIndex(row => row.raw === raw); return at < 0 ? null : kept.splice(at, 1)[0]; };
  const put = (raw, result) => { take(raw); kept.unshift({ raw, result }); kept.length = Math.min(kept.length, size); return result; };
  const get = raw => {
    if (typeof raw !== 'string') return read(raw);
    const row = take(raw);
    if (row) kept.unshift(row);
    return row ? row.result : put(raw, read(raw));
  };
  return Object.assign(get, { put });
}

/** Whether the value is a plain object (for shape checks) */
export const isRecord = value => !!value && typeof value === 'object' && !Array.isArray(value);
