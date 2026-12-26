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

// Wait until wheel/trackpad momentum settles cleanly before snapping
const SNAP_DELAY_MS = 180;
// Low directional threshold (~6%) so even a single wheel notch advances smoothly instead of bouncing back
const SNAP_THRESHOLD_DOWN = 0.06;
const SNAP_THRESHOLD_UP = 0.94;
const SNAP_EDGE_EPSILON_PX = 8;

function clamp(val: number, min: number, max: number) {
  return Math.min(max, Math.max(min, val));
}

export interface CardStackProps {
  className?: string;
  portraitSrc?: string;
}

export function CardStack({ className, portraitSrc }: CardStackProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const panelRefs = useRef<(HTMLDivElement | null)[]>([]);
  const surfaceRefs = useRef<(HTMLDivElement | null)[]>([]);
  const scrimRefs = useRef<(HTMLDivElement | null)[]>([]);

  const metricsRef = useRef<PanelMetric[]>([]);
  const maxScrollRef = useRef<number>(0);
  const revealedRef = useRef<boolean[]>(SECTIONS.map((_, i) => i === 0));
  const visibleStateRef = useRef<boolean[]>(SECTIONS.map((_, i) => i === 0));
  const buriedStateRef = useRef<boolean[]>(SECTIONS.map(() => false));
  const dockedStateRef = useRef<boolean[]>(SECTIONS.map((_, i) => i === 0));
  const lastStickyTopRef = useRef<number[]>(SECTIONS.map(() => Number.NaN));
  const lastScrimRef = useRef<number[]>(SECTIONS.map(() => -1));
  const gsapRef = useRef<typeof import("gsap").default | null>(null);
  const snapTweenRef = useRef<{ kill: () => void } | null>(null);
  const isSnappingRef = useRef(false);
  const snapCooldownUntilRef = useRef(0);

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

      if (distance <= 3) return;

      const prefersReducedMotion = window.matchMedia(
        "(prefers-reduced-motion: reduce)"
      ).matches;

      killActiveSnap();

      if (prefersReducedMotion || !gsapRef.current) {
        snapCooldownUntilRef.current = performance.now() + 260;
        window.scrollTo({
          top: clampedTarget,
          behavior: prefersReducedMotion ? "auto" : "smooth",
        });
        return;
      }

      const vh = Math.max(window.innerHeight, 1);
      const duration =
        customDuration ?? clamp(0.36 + (distance / vh) * 0.16, 0.36, 0.62);
      const proxy = { y: startY };
      isSnappingRef.current = true;

      const tween = gsapRef.current.to(proxy, {
        y: clampedTarget,
        duration,
        ease: "power3.out",
        overwrite: true,
        onUpdate: () => {
          window.scrollTo(0, Math.round(proxy.y));
        },
        onComplete: () => {
          window.scrollTo(0, clampedTarget);
          isSnappingRef.current = false;
          snapTweenRef.current = null;
          // Ignore trailing browser scroll/scrollend events fired by our own scrollTo
          snapCooldownUntilRef.current = performance.now() + 220;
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
      // Ensure target and its neighbors are visible before jumping across distant sections
      for (let j = Math.max(0, clampedIdx - 1); j <= Math.min(SECTIONS.length - 1, clampedIdx + 1); j++) {
        const surfaceEl = surfaceRefs.current[j];
        if (surfaceEl && buriedStateRef.current[j]) {
          buriedStateRef.current[j] = false;
          surfaceEl.style.visibility = "visible";
        }
      }
      scrollToY(metric.startY, 0.58);
    },
    [scrollToY]
  );

  useEffect(() => {
    if (typeof window === "undefined") return;

    let isMounted = true;
    let rafId = 0;
    let snapTimer: number | null = null;
    let lastScrollY = window.scrollY;
    let lastWheelAt = 0;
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
        duration: 0.45,
        stagger: 0.06,
        ease: "power2.out",
        clearProps: "transform",
      });
    };

    const measureMetrics = () => {
      const container = containerRef.current;
      if (!container) return;

      const vh = window.innerHeight || document.documentElement.clientHeight;
      const containerTop = Math.round(
        container.getBoundingClientRect().top + window.scrollY
      );

      let runningY = containerTop;
      const nextMetrics: PanelMetric[] = [];

      SECTIONS.forEach((sec, index) => {
        const panelEl = panelRefs.current[index];
        const height = panelEl ? Math.max(panelEl.offsetHeight, vh) : vh;
        const startY = runningY;
        const bottomRead = startY + Math.max(0, height - vh);
        const endY = startY + height;
        const stickyTop = Math.min(0, Math.round(vh - height));

        if (panelEl && lastStickyTopRef.current[index] !== stickyTop) {
          lastStickyTopRef.current[index] = stickyTop;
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

      // Determine active section for the navigation rail
      let currentIdx = 0;
      for (let i = 0; i < metrics.length; i++) {
        if (scrollY >= metrics[i].startY - vh * 0.45) {
          currentIdx = i;
        }
      }
      setActiveIndex((prev) => (prev === currentIdx ? prev : currentIdx));

      // Pause/resume background canvases based on strict occlusion,
      // and only cull paint on deeply buried panels (>= 2 sections away) so scroll up/down NEVER flashes blank!
      for (let i = 0; i < metrics.length; i++) {
        const panelEl = panelRefs.current[i];
        const surfaceEl = surfaceRefs.current[i];
        const scrimEl = scrimRefs.current[i];
        const current = metrics[i];
        const next = metrics[i + 1];

        const hasEntered = scrollY + vh > current.startY + 2;
        const isFullyCovered = Boolean(next && scrollY >= next.startY - 1);
        const isVisibleOnScreen = hasEntered && !isFullyCovered;
        const isDeeplyBuried = !isVisibleOnScreen && Math.abs(i - currentIdx) > 1;

        if (surfaceEl && buriedStateRef.current[i] !== isDeeplyBuried) {
          buriedStateRef.current[i] = isDeeplyBuried;
          surfaceEl.style.visibility = isDeeplyBuried ? "hidden" : "visible";
        }

        // Single boolean toggle when docked flush at top (hidden behind 60px navbar) -> opaque full-bleed GPU fast-path
        if (i > 0 && panelEl) {
          const isDocked = scrollY >= current.startY;
          if (dockedStateRef.current[i] !== isDocked) {
            dockedStateRef.current[i] = isDocked;
            panelEl.classList.toggle("overlay-panel--docked", isDocked);
          }
        }

        if (panelEl && visibleStateRef.current[i] !== isVisibleOnScreen) {
          visibleStateRef.current[i] = isVisibleOnScreen;
          panelEl.setAttribute(
            "data-panel-visible",
            isVisibleOnScreen ? "true" : "false"
          );
          panelEl.dispatchEvent(
            new CustomEvent("panel-visibility", {
              detail: { visible: isVisibleOnScreen },
            })
          );
        }

        // Trigger content reveal early so incoming overlays are crisp while rising
        if (!revealedRef.current[i] && scrollY + vh * 0.95 >= current.startY) {
          revealPanelContent(i);
        }

        // Smooth pure-opacity scrim on covered panel (no transform/scale text shimmer!)
        let scrimOpacity = 0;
        if (!reduced && isVisibleOnScreen) {
          if (next) {
            const span = Math.max(1, next.startY - current.bottomRead);
            const cover = clamp((scrollY - current.bottomRead) / span, 0, 1);
            scrimOpacity = Math.round(cover * 36) / 100; // 0.00 .. 0.36
          } else if (maxScrollRef.current > current.bottomRead + 20) {
            const footerSpan = Math.max(
              1,
              maxScrollRef.current - current.bottomRead
            );
            const cover = clamp(
              (scrollY - current.bottomRead) / footerSpan,
              0,
              1
            );
            scrimOpacity = Math.round(cover * 22) / 100;
          }
        }

        if (scrimEl && lastScrimRef.current[i] !== scrimOpacity) {
          lastScrimRef.current[i] = scrimOpacity;
          scrimEl.style.opacity = scrimOpacity === 0 ? "0" : String(scrimOpacity);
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
        isTouching ||
        performance.now() < snapCooldownUntilRef.current
      ) {
        return;
      }

      // If wheel input just occurred, wait for it to finish
      if (performance.now() - lastWheelAt < 140) {
        scheduleSnapEvaluation();
        return;
      }

      const metrics = metricsRef.current;
      if (metrics.length === 0) return;

      const scrollY = window.scrollY;

      // 1. Check overlay transition zones between adjacent panels
      for (let i = 0; i < metrics.length - 1; i++) {
        const current = metrics[i];
        const next = metrics[i + 1];

        if (
          scrollY > current.bottomRead + SNAP_EDGE_EPSILON_PX &&
          scrollY < next.startY - SNAP_EDGE_EPSILON_PX
        ) {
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
        scrollY > last.bottomRead + SNAP_EDGE_EPSILON_PX &&
        scrollY < maxScroll - SNAP_EDGE_EPSILON_PX
      ) {
        const footerProgress =
          (scrollY - last.bottomRead) / Math.max(1, maxScroll - last.bottomRead);
        const snapToFooter =
          scrollDirection >= 0 ? footerProgress >= 0.2 : footerProgress > 0.8;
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
      const inCooldown = performance.now() < snapCooldownUntilRef.current;

      if (!isSnappingRef.current && !inCooldown && Math.abs(delta) > 0.5) {
        scrollDirection = delta > 0 ? 1 : -1;
      }
      lastScrollY = currentY;

      scheduleVisualUpdate();

      if (!isSnappingRef.current && !inCooldown) {
        scheduleSnapEvaluation();
      }
    };

    const handleWheel = (e: WheelEvent) => {
      lastWheelAt = performance.now();
      if (Math.abs(e.deltaY) > 0.5) {
        scrollDirection = e.deltaY > 0 ? 1 : -1;
      }
      if (isSnappingRef.current) {
        killActiveSnap();
      }
    };

    const handlePointerDown = () => {
      isPointerDown = true;
      if (isSnappingRef.current) killActiveSnap();
    };

    const handlePointerUp = () => {
      if (!isPointerDown) return;
      isPointerDown = false;
      scheduleSnapEvaluation();
    };

    const handleTouchStart = () => {
      isTouching = true;
      if (isSnappingRef.current) killActiveSnap();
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
        e.key === " " ||
        e.key === "Home" ||
        e.key === "End"
      ) {
        if (isSnappingRef.current) killActiveSnap();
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
        scrollToY(metrics[nextIdx].startY, 0.54);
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
      scrollToSectionByIndex(sectionIdx);
      window.history.replaceState(null, "", `#${targetId}`);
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

    const resizeObserver = new ResizeObserver(() => {
      measureMetrics();
      scheduleVisualUpdate();
    });

    panelRefs.current.forEach((panel) => {
      if (panel) resizeObserver.observe(panel);
    });
    const footerEl = document.getElementById("footer");
    if (footerEl) resizeObserver.observe(footerEl);

    const init = async () => {
      try {
        const gsapModule = await import("gsap");
        if (!isMounted) return;
        gsapRef.current = gsapModule.default;
      } catch {
        // Graceful fallback without GSAP
      }

      measureMetrics();

      const vh = window.innerHeight || 800;
      const initialScrollY = window.scrollY;
      const reduced = prefersReducedMotionQuery.matches;

      // Only prime panels strictly below the initial viewport
      SECTIONS.forEach((_, index) => {
        if (index === 0) return;
        const metric = metricsRef.current[index];
        const panelEl = panelRefs.current[index];
        if (!panelEl || !metric) return;

        const alreadyNearView = initialScrollY + vh >= metric.startY;
        if (reduced || alreadyNearView) {
          revealedRef.current[index] = true;
        } else if (gsapRef.current) {
          const targets = panelEl.querySelectorAll<HTMLElement>("[data-animate]");
          if (targets.length > 0) {
            gsapRef.current.set(targets, { opacity: 0.15, y: 18 });
          }
        }
      });

      if (window.location.hash) {
        const hashId = window.location.hash.slice(1);
        const idx = SECTIONS.findIndex((s) => s.id === hashId);
        if (idx > 0 && metricsRef.current[idx]) {
          revealPanelContent(idx, true);
          snapCooldownUntilRef.current = performance.now() + 260;
          window.scrollTo(0, metricsRef.current[idx].startY);
        }
      }

      updateVisuals();
    };

    init();

    window.addEventListener("scroll", handleScroll, { passive: true });
    window.addEventListener("wheel", handleWheel, { passive: true });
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
      window.removeEventListener("wheel", handleWheel);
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
            data-panel-visible={isFirstCard ? "true" : "false"}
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
            <div
              ref={(el) => {
                surfaceRefs.current[index] = el;
              }}
              className="overlay-surface"
            >
              {isFirstCard ? (
                <HeroSection className="w-full" portraitSrc={portraitSrc} />
              ) : (
                <Component className="w-full" />
              )}
            </div>

            {/* Pure-opacity depth scrim while the next panel slides over */}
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
        className="hidden min-[1380px]:flex fixed right-4 2xl:right-6 top-1/2 -translate-y-1/2 z-[60] flex-col items-center gap-2 rounded-full border border-border/60 bg-card/85 dark:bg-neutral-950/85 px-2 py-3 backdrop-blur-md shadow-lg shadow-black/25"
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
