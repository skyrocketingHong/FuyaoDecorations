/** The effect is exclusive for its active interval, regardless of which schedule triggered it. */
export const memorialEffect = "memorial-day";

// Direct mountDecoration callers can use separate foreground and background containers.
// Grayscale applies to the entire document, so pause the other handles in that same scope.
const documents = new WeakMap<Document, {
  active: Set<HTMLElement>;
  listeners: Set<() => void>;
}>();

export function registerMemorialState(layer: HTMLElement, refresh: () => void) {
  const doc = layer.ownerDocument;
  const state = documents.get(doc) ?? { active: new Set<HTMLElement>(), listeners: new Set<() => void>() };
  documents.set(doc, state);
  const memorial = layer.dataset.fuyaoEffect === memorialEffect;
  if (!memorial) state.listeners.add(refresh);

  function setActive(active: boolean) {
    const before = state.active.size > 0;
    if (active) state.active.add(layer);
    else state.active.delete(layer);
    if (before !== (state.active.size > 0)) {
      for (const listener of state.listeners) listener();
    }
  }

  return {
    update(inactive: boolean) {
      if (memorial) setActive(!inactive);
      return inactive || (!memorial && state.active.size > 0);
    },
    release() {
      if (memorial) setActive(false);
      else state.listeners.delete(refresh);
    },
  };
}
