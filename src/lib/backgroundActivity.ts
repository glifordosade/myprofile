/**
 * Observes whether a background effect should actively animate.
 * Automatically pauses when:
 * - Its parent [data-overlay-panel] is occluded or off-screen (data-panel-visible="false")
 * - The browser tab is hidden (document.hidden)
 * - The user prefers reduced motion (renders static frame only)
 * Falls back to IntersectionObserver when mounted outside CardStack.
 */
export function observeBackgroundActivity(
  element: HTMLElement,
  onChange: (active: boolean) => void
): () => void {
  const reducedMotionQuery = window.matchMedia(
    "(prefers-reduced-motion: reduce)"
  );
  const panel = element.closest<HTMLElement>("[data-overlay-panel]");

  let inView = panel
    ? panel.getAttribute("data-panel-visible") !== "false"
    : true;
  let lastActive: boolean | null = null;

  const notify = () => {
    const active =
      inView && !document.hidden && !reducedMotionQuery.matches;
    if (active !== lastActive) {
      lastActive = active;
      onChange(active);
    }
  };

  const handlePanelVisibility = (e: Event) => {
    const custom = e as CustomEvent<{ visible?: boolean }>;
    if (typeof custom.detail?.visible === "boolean") {
      inView = custom.detail.visible;
    } else if (panel) {
      inView = panel.getAttribute("data-panel-visible") !== "false";
    }
    notify();
  };

  const handleDocVisibility = () => {
    notify();
  };

  const handleReducedMotion = () => {
    notify();
  };

  let io: IntersectionObserver | null = null;
  if (panel) {
    panel.addEventListener("panel-visibility", handlePanelVisibility);
  } else {
    io = new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting;
      notify();
    });
    io.observe(element);
  }

  document.addEventListener("visibilitychange", handleDocVisibility);
  reducedMotionQuery.addEventListener("change", handleReducedMotion);

  // Initial sync
  notify();

  return () => {
    if (panel) {
      panel.removeEventListener("panel-visibility", handlePanelVisibility);
    }
    if (io) {
      io.disconnect();
    }
    document.removeEventListener("visibilitychange", handleDocVisibility);
    reducedMotionQuery.removeEventListener("change", handleReducedMotion);
  };
}
