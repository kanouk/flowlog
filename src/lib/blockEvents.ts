/** Lets parts of the app that do not share state (the navigation counts) hear that a block was saved, changed or deleted. */
const BLOCKS_CHANGED = 'flowlog:blocks-changed';

export function notifyBlocksChanged() {
  window.dispatchEvent(new Event(BLOCKS_CHANGED));
}

export function onBlocksChanged(listener: () => void) {
  window.addEventListener(BLOCKS_CHANGED, listener);
  return () => window.removeEventListener(BLOCKS_CHANGED, listener);
}
