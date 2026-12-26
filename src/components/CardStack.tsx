"use client";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import { cn } from "@/lib/utils";
import { HeroSection } from "@/components/sections/HeroSection";
import { AboutSection } from "@/components/sections/AboutSection";
import { ProjectsSection } from "@/components/sections/ProjectsSection";
import { ExperienceSection } from "@/components/sections/ExperienceSection";
import { TechSkillsSection } from "@/components/sections/TechSkillsSection";
import { AchievementsSection } from "@/components/sections/AchievementsSection";
import { ContactSection } from "@/components/sections/ContactSection";

interface SectionDef {
  id: string;
  label: string;
  Component: React.ComponentType<{ className?: string }>;
  zIndex: number;
}

interface PanelMetric {
  id: string;
  startY: number;
  bottomRead: number;
  endY: number;
  height: number;
  stickyTop: number;
}

const SECTIONS: SectionDef[] = [
  { id: "hero", label: "Intro", Component: HeroSection, zIndex: 10 },
  { id: "about", label: "About", Component: AboutSection, zIndex: 11 },
  { id: "projects", label: "Projects", Component: ProjectsSection, zIndex: 12 },
  { id: "experience", label: "Experience", Component: ExperienceSection, zIndex: 13 },
  { id: "skills", label: "Skills", Component: TechSkillsSection, zIndex: 14 },
  { id: "achievements", label: "Achievements", Component: AchievementsSection, zIndex: 15 },
  { id: "contact", label: "Contact", Component: ContactSection, zIndex: 16 },
];

const SNAP_DELAY_MS = 110;
const SNAP_THRESHOLD_DOWN = 0.16;
const SNAP_THRESHOLD_UP = 0.84;
const MAX_CORNER_RADIUS = 24;

function clamp(val: number, min: number, max: number) {
  return Math.min(max, Math.max(min, val));
}

export interface CardStackProps {
  className?: string;
}

export function CardStack({ className }: CardStackProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const panelRefs = useRef<(HTMLDivElement | null)[]>([]);
  const surfaceRefs = useRef<(HTMLDivElement | null)[]>([]);
  const scrimRefs = useRef<(HTMLDivElement | null)[]>([]);

  const metricsRef = useRef<PanelMetric[]>([]);
  const maxScrollRef = useRef<number>(0);
  const revealedRef = useRef<boolean[]>(SECTIONS.map((_, i) => i === 0));
  const gsapRef = useRef<typeof import("gsap").default | null>(null);
  const snapTweenRef = useRef<{ kill: () => void } | null>(null);
  const isSnappingRef = useRef(false);

  const [activeIndex, setActiveIndex] = useState(0);
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);

  const killActiveSnap = useCallback(() => {
    if (snapTweenRef.current) {
      snapTweenRef.current.kill();
      snapTweenRef.current = null;
    }
    isSnappingRef.current = false;
  }, []);

  const scrollToY = useCallback(
    (targetY: number, customDuration?: number) => {
      if (typeof window === "undefined") return;

      const clampedTarget = clamp(Math.round(targetY), 0, maxScrollRef.current);
      const startY = window.scrollY;
      const distance = Math.abs(clampedTarget - startY);

      if (distance <= 2) return;

      const prefersReducedMotion = window.matchMedia(
        "(prefers-reduced-motion: reduce)"
      ).matches;

      killActiveSnap();

      if (prefersReducedMotion || !gsapRef.current) {
        window.scrollTo({
          top: clampedTarget,
          behavior: prefersReducedMotion ? "auto" : "smooth",
        });
        return;
      }

      const vh = Math.max(window.innerHeight, 1);
      const duration =
        customDuration ?? clamp(0.38 + (distance / vh) * 0.18, 0.38, 0.68);
      const proxy = { y: startY };
      isSnappingRef.current = true;

      const tween = gsapRef.current.to(proxy, {
        y: clampedTarget,
        duration,
        ease: "power3.out",
        overwrite: true,
        onUpdate: () => {
          window.scrollTo(0, proxy.y);
        },
        onComplete: () => {
          window.scrollTo(0, clampedTarget);
          isSnappingRef.current = false;
          snapTweenRef.current = null;
        },
        onInterrupt: () => {
          isSnappingRef.current = false;
          snapTweenRef.current = null;
        },
      });

      snapTweenRef.current = tween;
    },
    [killActiveSnap]
  );

  const scrollToSectionByIndex = useCallback(
    (index: number) => {
      const clampedIdx = clamp(index, 0, SECTIONS.length - 1);
      const metric = metricsRef.current[clampedIdx];
      if (!metric) return;
      scrollToY(metric.startY, 0.62);
    },
    [scrollToY]
  );

  useEffect(() => {
    if (typeof window === "undefined") return;

    let isMounted = true;
    let rafId = 0;
    let snapTimer: number | null = null;
    let lastScrollY = window.scrollY;
    let scrollDirection = 1; // 1 = down, -1 = up
    let isPointerDown = false;
    let isTouching = false;

    const prefersReducedMotionQuery = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    );

    const revealPanelContent = (index: number, instant = false) => {
      if (revealedRef.current[index]) return;
      revealedRef.current[index] = true;

      const panelEl = panelRefs.current[index];
      if (!panelEl) return;

      const targets = panelEl.querySelectorAll<HTMLElement>("[data-animate]");
      if (targets.length === 0) return;

      const gsap = gsapRef.current;
      if (instant || prefersReducedMotionQuery.matches || !gsap) {
        targets.forEach((el) => {
          el.style.opacity = "1";
          el.style.transform = "none";
        });
        return;
      }

      gsap.to(targets, {
        opacity: 1,
        y: 0,
        duration: 0.55,
        stagger: 0.08,
        ease: "power3.out",
        clearProps: "transform",
      });
    };

    const measureMetrics = () => {
      const container = containerRef.current;
      if (!container) return;

      const vh = window.innerHeight || document.documentElement.clientHeight;
      const containerTop =
        container.getBoundingClientRect().top + window.scrollY;

      let runningY = containerTop;
      const nextMetrics: PanelMetric[] = [];

      SECTIONS.forEach((sec, index) => {
        const panelEl = panelRefs.current[index];
        const height = panelEl ? Math.max(panelEl.offsetHeight, vh) : vh;
        const startY = runningY;
        const bottomRead = startY + Math.max(0, height - vh);
        const endY = startY + height;
        const stickyTop = Math.min(0, Math.round(vh - height));

        if (panelEl) {
          panelEl.style.top = `${stickyTop}px`;
        }

        nextMetrics.push({
          id: sec.id,
          startY,
          bottomRead,
          endY,
          height,
          stickyTop,
        });

        runningY = endY;
      });

      metricsRef.current = nextMetrics;
      maxScrollRef.current = Math.max(
        0,
        document.documentElement.scrollHeight - vh
      );
    };

    const updateVisuals = () => {
      rafId = 0;
      const metrics = metricsRef.current;
      if (metrics.length === 0) return;

      const scrollY = window.scrollY;
      const vh = window.innerHeight || 1;
      const reduced = prefersReducedMotionQuery.matches;

      // Determine active section (the topmost panel covering at least half the viewport)
      let currentIdx = 0;
      for (let i = 0; i < metrics.length; i++) {
        if (scrollY >= metrics[i].startY - vh * 0.45) {
          currentIdx = i;
        }
      }
      setActiveIndex((prev) => (prev === currentIdx ? prev : currentIdx));

      // Apply layered depth recession on covered panels and corner flattening on incoming panels
      for (let i = 0; i < metrics.length; i++) {
        const panelEl = panelRefs.current[i];
        const surfaceEl = surfaceRefs.current[i];
        const scrimEl = scrimRefs.current[i];
        const current = metrics[i];
        const next = metrics[i + 1];

        // Reveal content once the panel enters the viewport
        if (!revealedRef.current[i] && scrollY + vh * 0.82 >= current.startY) {
          revealPanelContent(i);
        }

        // Depth recession for panel i when panel i+1 (or footer) slides over it
        let coverProgress = 0;
        if (next) {
          const span = Math.max(1, next.startY - current.bottomRead);
          coverProgress = clamp((scrollY - current.bottomRead) / span, 0, 1);
        } else {
          // Last panel (Contact) covered by Footer
          const footerSpan = Math.max(1, maxScrollRef.current - current.bottomRead);
          if (maxScrollRef.current > current.bottomRead + 20) {
            coverProgress =
              clamp((scrollY - current.bottomRead) / footerSpan, 0, 1) * 0.65;
          }
        }

        if (surfaceEl) {
          if (reduced || coverProgress <= 0.001) {
            surfaceEl.style.transform = "translate3d(0, 0, 0) scale(1)";
          } else {
            const scale = 1 - coverProgress * 0.04;
            const shiftY = -coverProgress * 18;
            surfaceEl.style.transform = `translate3d(0, ${shiftY.toFixed(1)}px, 0) scale(${scale.toFixed(4)})`;
          }
        }

        if (scrimEl) {
          if (reduced || coverProgress <= 0.001) {
            scrimEl.style.opacity = "0";
          } else {
            scrimEl.style.opacity = (coverProgress * 0.38).toFixed(3);
          }
        }

        // Smooth top border-radius on incoming layered panels (i > 0):
        // Rounded while rising as an overlay card, flush 0px once snapped to top
        if (i > 0 && panelEl) {
          const prev = metrics[i - 1];
          const enterSpan = Math.max(1, current.startY - prev.bottomRead);
          const enterProgress = clamp(
            (scrollY - prev.bottomRead) / enterSpan,
            0,
            1
          );

          if (reduced) {
            panelEl.style.borderTopLeftRadius = "0px";
            panelEl.style.borderTopRightRadius = "0px";
          } else if (enterProgress >= 0.82) {
            const flatten = clamp((enterProgress - 0.82) / 0.18, 0, 1);
            const radius = Math.round(MAX_CORNER_RADIUS * (1 - flatten));
            panelEl.style.borderTopLeftRadius = `${radius}px`;
            panelEl.style.borderTopRightRadius = `${radius}px`;
          } else {
            panelEl.style.borderTopLeftRadius = `${MAX_CORNER_RADIUS}px`;
            panelEl.style.borderTopRightRadius = `${MAX_CORNER_RADIUS}px`;
          }
        }
      }
    };

    const scheduleVisualUpdate = () => {
      if (!rafId) {
        rafId = window.requestAnimationFrame(updateVisuals);
      }
    };

    const evaluateSnap = () => {
      if (
        !isMounted ||
        prefersReducedMotionQuery.matches ||
        isSnappingRef.current ||
        isPointerDown ||
        isTouching
      ) {
        return;
      }

      const metrics = metricsRef.current;
      if (metrics.length === 0) return;

      const scrollY = window.scrollY;

      // 1. Check overlay transition zones between adjacent panels
      for (let i = 0; i < metrics.length - 1; i++) {
        const current = metrics[i];
        const next = metrics[i + 1];

        // Inside the active overlay transition zone (current is pinned at bottom, next is sliding over it)
        if (scrollY > current.bottomRead + 4 && scrollY < next.startY - 4) {
          const span = Math.max(1, next.startY - current.bottomRead);
          const progress = (scrollY - current.bottomRead) / span;

          const shouldSnapForward =
            scrollDirection >= 0
              ? progress >= SNAP_THRESHOLD_DOWN
              : progress > SNAP_THRESHOLD_UP;

          const target = shouldSnapForward ? next.startY : current.bottomRead;
          scrollToY(target);
          return;
        }
      }

      // 2. Check transition zone between last panel (Contact) and Footer
      const last = metrics[metrics.length - 1];
      const maxScroll = maxScrollRef.current;
      if (
        maxScroll > last.bottomRead + 40 &&
        scrollY > last.bottomRead + 4 &&
        scrollY < maxScroll - 4
      ) {
        const footerProgress =
          (scrollY - last.bottomRead) / Math.max(1, maxScroll - last.bottomRead);
        const snapToFooter =
          scrollDirection >= 0 ? footerProgress >= 0.25 : footerProgress > 0.75;
        scrollToY(snapToFooter ? maxScroll : last.bottomRead);
      }
    };

    const scheduleSnapEvaluation = () => {
      if (snapTimer !== null) {
        window.clearTimeout(snapTimer);
      }
      snapTimer = window.setTimeout(() => {
        snapTimer = null;
        evaluateSnap();
      }, SNAP_DELAY_MS);
    };

    const handleScroll = () => {
      const currentY = window.scrollY;
      const delta = currentY - lastScrollY;
      if (Math.abs(delta) > 0.5 && !isSnappingRef.current) {
        scrollDirection = delta > 0 ? 1 : -1;
      }
      lastScrollY = currentY;

      scheduleVisualUpdate();

      if (!isSnappingRef.current) {
        scheduleSnapEvaluation();
      }
    };

    const handleScrollEnd = () => {
      if (snapTimer !== null) {
        window.clearTimeout(snapTimer);
        snapTimer = null;
      }
      evaluateSnap();
    };

    const handleUserInterrupt = () => {
      if (isSnappingRef.current) {
        killActiveSnap();
      }
    };

    const handlePointerDown = () => {
      isPointerDown = true;
      handleUserInterrupt();
    };

    const handlePointerUp = () => {
      if (!isPointerDown) return;
      isPointerDown = false;
      scheduleSnapEvaluation();
    };

    const handleTouchStart = () => {
      isTouching = true;
      handleUserInterrupt();
    };

    const handleTouchEnd = () => {
      if (!isTouching) return;
      isTouching = false;
      scheduleSnapEvaluation();
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isEditable =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable);

      if (isEditable) return;

      if (
        e.key === "ArrowDown" ||
        e.key === "ArrowUp" ||
        e.key === "Space" ||
        e.key === "Home" ||
        e.key === "End"
      ) {
        handleUserInterrupt();
        return;
      }

      if (e.key === "PageDown" || e.key === "PageUp") {
        const metrics = metricsRef.current;
        if (metrics.length === 0) return;

        e.preventDefault();
        const scrollY = window.scrollY;
        let currentIdx = 0;
        for (let i = 0; i < metrics.length; i++) {
          if (scrollY >= metrics[i].startY - 60) {
            currentIdx = i;
          }
        }
        const nextIdx =
          e.key === "PageDown"
            ? clamp(currentIdx + 1, 0, metrics.length - 1)
            : clamp(currentIdx - 1, 0, metrics.length - 1);
        scrollToY(metrics[nextIdx].startY, 0.58);
      }
    };

    const handleAnchorClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      const anchor = target?.closest<HTMLAnchorElement>('a[href^="#"]');
      if (!anchor) return;

      const hash = anchor.getAttribute("href");
      if (!hash || hash === "#") return;
      const targetId = hash.slice(1);
      const sectionIdx = SECTIONS.findIndex((s) => s.id === targetId);
      if (sectionIdx === -1) return;

      e.preventDefault();
      measureMetrics();
      const metric = metricsRef.current[sectionIdx];
      if (metric) {
        scrollToY(metric.startY, 0.65);
        window.history.replaceState(null, "", `#${targetId}`);
      }
    };

    const handleCustomSnapEvent = (e: Event) => {
      const custom = e as CustomEvent<{ id?: string; index?: number }>;
      measureMetrics();
      if (typeof custom.detail?.index === "number") {
        scrollToSectionByIndex(custom.detail.index);
        return;
      }
      if (custom.detail?.id) {
        const idx = SECTIONS.findIndex((s) => s.id === custom.detail.id);
        if (idx !== -1) {
          scrollToSectionByIndex(idx);
        }
      }
    };

    const handleResize = () => {
      measureMetrics();
      scheduleVisualUpdate();
    };

    // Observe size changes in panels and footer so sticky offsets & snap points always stay exact
    const resizeObserver = new ResizeObserver(() => {
      measureMetrics();
      scheduleVisualUpdate();
    });

    panelRefs.current.forEach((panel) => {
      if (panel) resizeObserver.observe(panel);
    });
    const footerEl = document.getElementById("footer");
    if (footerEl) resizeObserver.observe(footerEl);

    // Load GSAP and initialize initial entrance states cleanly (never hide Hero!)
    const init = async () => {
      try {
        const gsapModule = await import("gsap");
        if (!isMounted) return;
        gsapRef.current = gsapModule.default;
      } catch {
        // Fallback smoothly without GSAP
      }

      measureMetrics();

      const vh = window.innerHeight || 800;
      const initialScrollY = window.scrollY;
      const reduced = prefersReducedMotionQuery.matches;

      // Prepare off-screen panels (index > 0) for crisp staggered reveal
      SECTIONS.forEach((_, index) => {
        if (index === 0) return;
        const metric = metricsRef.current[index];
        const panelEl = panelRefs.current[index];
        if (!panelEl || !metric) return;

        const alreadyVisible = initialScrollY + vh * 0.85 >= metric.startY;
        if (reduced || alreadyVisible) {
          revealedRef.current[index] = true;
        } else if (gsapRef.current) {
          const targets = panelEl.querySelectorAll<HTMLElement>("[data-animate]");
          if (targets.length > 0) {
            gsapRef.current.set(targets, { opacity: 0, y: 28 });
          }
        }
      });

      // Handle initial URL hash navigation accurately
      if (window.location.hash) {
        const hashId = window.location.hash.slice(1);
        const idx = SECTIONS.findIndex((s) => s.id === hashId);
        if (idx > 0 && metricsRef.current[idx]) {
          revealPanelContent(idx, true);
          window.scrollTo(0, metricsRef.current[idx].startY);
        }
      }

      updateVisuals();
    };

    init();

    window.addEventListener("scroll", handleScroll, { passive: true });
    window.addEventListener("scrollend", handleScrollEnd as EventListener, {
      passive: true,
    });
    window.addEventListener("wheel", handleUserInterrupt, { passive: true });
    window.addEventListener("pointerdown", handlePointerDown, { passive: true });
    window.addEventListener("pointerup", handlePointerUp, { passive: true });
    window.addEventListener("touchstart", handleTouchStart, { passive: true });
    window.addEventListener("touchend", handleTouchEnd, { passive: true });
    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("resize", handleResize, { passive: true });
    window.addEventListener("overlay-snap-to", handleCustomSnapEvent);
    document.addEventListener("click", handleAnchorClick);

    return () => {
      isMounted = false;
      killActiveSnap();
      if (rafId) window.cancelAnimationFrame(rafId);
      if (snapTimer !== null) window.clearTimeout(snapTimer);
      resizeObserver.disconnect();
      window.removeEventListener("scroll", handleScroll);
      window.removeEventListener("scrollend", handleScrollEnd as EventListener);
      window.removeEventListener("wheel", handleUserInterrupt);
      window.removeEventListener("pointerdown", handlePointerDown);
      window.removeEventListener("pointerup", handlePointerUp);
      window.removeEventListener("touchstart", handleTouchStart);
      window.removeEventListener("touchend", handleTouchEnd);
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("resize", handleResize);
      window.removeEventListener("overlay-snap-to", handleCustomSnapEvent);
      document.removeEventListener("click", handleAnchorClick);
    };
  }, [killActiveSnap, scrollToSectionByIndex, scrollToY]);

  return (
    <div ref={containerRef} className={cn("overlay-stack", className)}>
      {SECTIONS.map((section, index) => {
        const { id, Component, zIndex, label } = section;
        const isFirstCard = index === 0;

        return (
          <div
            key={id}
            id={id}
            ref={(el) => {
              panelRefs.current[index] = el;
            }}
            data-overlay-panel={id}
            data-panel-index={index}
            aria-label={label}
            style={{ zIndex }}
            className={cn(
              "overlay-panel",
              !isFirstCard && [
                "overlay-panel--layered",
                "border-t border-border/60",
              ]
            )}
          >
            {/* Inner surface that subtly recedes as the next overlay rises over it */}
            <div
              ref={(el) => {
                surfaceRefs.current[index] = el;
              }}
              className="overlay-surface"
            >
              <Component className="w-full" />
            </div>

            {/* Subtle depth scrim when covered by the next panel */}
            <div
              ref={(el) => {
                scrimRefs.current[index] = el;
              }}
              className="overlay-scrim"
              aria-hidden="true"
            />
          </div>
        );
      })}

      {/* Floating Section Overlay Snap Rail (Wide Desktop — guaranteed gutter clearance) */}
      <nav
        aria-label="Section overlay navigation"
        className="hidden min-[1380px]:flex fixed right-4 2xl:right-6 top-1/2 -translate-y-1/2 z-[60] flex-col items-center gap-2 rounded-full border border-border/60 bg-card/75 dark:bg-neutral-950/75 px-2 py-3 backdrop-blur-md shadow-lg shadow-black/25"
      >
        <button
          type="button"
          onClick={() => scrollToSectionByIndex(activeIndex - 1)}
          disabled={activeIndex === 0}
          aria-label="Previous section"
          title="Previous section"
          className="flex h-6 w-6 items-center justify-center rounded-full text-muted-foreground hover:text-primary hover:bg-primary/10 disabled:opacity-30 disabled:pointer-events-none transition-colors duration-200 cursor-pointer"
        >
          <ChevronUp strokeWidth={1.75} className="h-3.5 w-3.5" />
        </button>

        <span
          className="text-[10px] font-mono font-semibold text-primary tabular-nums select-none py-0.5"
          aria-live="polite"
        >
          {String(activeIndex + 1).padStart(2, "0")}
        </span>

        <div className="flex flex-col items-center gap-2 py-1">
          {SECTIONS.map((sec, idx) => {
            const isActive = idx === activeIndex;
            const isHovered = idx === hoveredIndex;

            return (
              <div key={sec.id} className="relative flex items-center">
                {/* Hover tooltip label */}
                <span
                  className={cn(
                    "pointer-events-none absolute right-8 whitespace-nowrap rounded-md border border-border/70 bg-card/95 dark:bg-neutral-950/95 px-2.5 py-1 text-[11px] font-mono font-medium text-foreground shadow-md backdrop-blur-md transition-all duration-150",
                    isHovered
                      ? "opacity-100 translate-x-0"
                      : "opacity-0 translate-x-1.5"
                  )}
                >
                  <span className="text-primary mr-1.5">
                    {String(idx + 1).padStart(2, "0")}
                  </span>
                  {sec.label}
                </span>

                <button
                  type="button"
                  onClick={() => scrollToSectionByIndex(idx)}
                  onMouseEnter={() => setHoveredIndex(idx)}
                  onMouseLeave={() => setHoveredIndex(null)}
                  onFocus={() => setHoveredIndex(idx)}
                  onBlur={() => setHoveredIndex(null)}
                  aria-label={`Jump to ${sec.label}`}
                  aria-current={isActive ? "location" : undefined}
                  className="group flex h-5 w-5 items-center justify-center cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-full"
                >
                  <span
                    className={cn(
                      "block rounded-full transition-all duration-200",
                      isActive
                        ? "h-5 w-2 bg-primary shadow-xs shadow-primary/50"
                        : "h-2 w-2 bg-muted-foreground/45 group-hover:bg-foreground/85 group-hover:scale-125"
                    )}
                  />
                </button>
              </div>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => scrollToSectionByIndex(activeIndex + 1)}
          disabled={activeIndex === SECTIONS.length - 1}
          aria-label="Next section"
          title="Next section"
          className="flex h-6 w-6 items-center justify-center rounded-full text-muted-foreground hover:text-primary hover:bg-primary/10 disabled:opacity-30 disabled:pointer-events-none transition-colors duration-200 cursor-pointer"
        >
          <ChevronDown strokeWidth={1.75} className="h-3.5 w-3.5" />
        </button>
      </nav>
    </div>
  );
}

export default CardStack;
