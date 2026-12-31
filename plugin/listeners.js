const free = [];
const newSlot = () => { const slot = { run: null }; slot.fn = event => slot.run?.(event); return slot; };

export async function listen(element, type, run) {
  const slot = free.pop() ?? newSlot();
  slot.run = run;
  let id;
  try { id = await element.addEventListener(type, slot.fn); }
  catch (error) { slot.run = null; free.push(slot); throw error; }
  let on = true;
  return async () => {
    if (!on) return;
    on = false;
    if (id === undefined || typeof element.removeEventListener !== 'function') return;
    try { await element.removeEventListener(type, id); } catch { return; }

    slot.run = null;
    free.push(slot);
  };
}

/** Listeners that go together: add(element, type, run), clear() */
export function listenerGroup() {
  let offs = [];
  return {
    async add(element, type, run) { offs.push(await listen(element, type, run)); },
    clear() { const gone = offs; offs = []; return Promise.all(gone.map(off => off())); },
  };
}
