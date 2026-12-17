export const ANCHOR_EARLIER = 3;

export function anchorAtEnd(messages) {
  const index = messages.length - 1;
  const earlier = messages.slice(Math.max(0, index - ANCHOR_EARLIER), Math.max(0, index)).map(m => m?.chatId).filter(isChatId).reverse();
  return { chatId: messages[index]?.chatId ?? null, index, ...(earlier.length ? { earlier } : {}) };
}
const isChatId = id => id !== null && id !== undefined;

const witnessOf = (messages, record) => {
  const { chatId, earlier } = record.at ?? {};
  const where = id => (isChatId(id) ? messages.findIndex(m => m?.chatId === id) : -1);
  for (const id of [chatId, ...(Array.isArray(earlier) ? earlier : [])]) {
    const place = where(id);
    if (place >= 0) return place;
  }
  return null;
};

export function markPlace(messages, record) {
  const seen = witnessOf(messages, record);
  if (seen !== null) return seen;

  const cut = isChatId(record.at?.chatId) || (Number.isInteger(record.at?.index) && record.at.index > messages.length - 1);
  if (!Number.isFinite(record.time) || !cut || !messages.some(m => Number.isFinite(m?.time))) return importPlace(messages, record);
  const after = messages.findIndex(m => Number.isFinite(m?.time) && m.time >= record.time);
  return (after < 0 ? messages.length : after) - 1;
}

export function importPlace(messages, record) {
  const { chatId, index, earlier } = record.at ?? {};
  const where = id => (isChatId(id) ? messages.findIndex(m => m?.chatId === id) : -1);
  const found = where(chatId);
  if (found >= 0) return found;

  if (record.anchored && isChatId(chatId)) {
    const next = messages.findIndex(m => m?.pkbSlotLoad?.id === record.id
      && m.pkbSlotLoad.at === chatId && m.pkbSlotLoad.on === m.chatId);
    return next < 0 ? Infinity : next - 1;
  }
  for (const id of Array.isArray(earlier) ? earlier : []) {
    const place = where(id);
    if (place >= 0) return place;
  }
  return Math.max(-1, Math.min(Number.isInteger(index) ? index : -1, messages.length - 1));
}
