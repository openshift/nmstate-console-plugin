/** jsdom cannot satisfy focus-trap's tabbable-node checks used by PF4 Modal. */
export const createFocusTrap = () => ({
  activate: () => undefined,
  deactivate: () => undefined,
  pause: () => undefined,
  unpause: () => undefined,
  updateContainerElements: () => undefined,
});
