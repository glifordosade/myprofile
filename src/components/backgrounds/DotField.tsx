import React, { useEffect, useRef } from 'react';
import { observeBackgroundActivity } from '@/lib/backgroundActivity';

interface DotFieldProps {
  className?: string;
  dotColor?: string;
  dotSize?: number;
  gap?: number;
  glowRadius?: number;
}

const IDLE_FRAME_MS = 1000 / 24;
const ACTIVE_POINTER_FRAME_MS = 1000 / 45;

export const DotField: React.FC<DotFieldProps> = ({
  className = '',
  dotColor = 'rgba(52, 211, 153, 0.24)',
  dotSize = 1.6,
  gap = 34,
  glowRadius = 140
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId = 0;
    let isActive = false;
    let lastDraw = 0;
    let w = 800;
    let h = 600;
    let rectLeft = 0;
    let rectTop = 0;
    let mouseX = -9999;
    let mouseY = -9999;
    let pointerActive = false;
    let t = 0;

    const glowRadiusSq = glowRadius * glowRadius;
    const halfGap = gap / 2;

    const updateRect = () => {
      const rect = canvas.getBoundingClientRect();
      rectLeft = rect.left;
      rectTop = rect.top;
      return rect;
    };

    const drawFrame = () => {
      ctx.clearRect(0, 0, w, h);

      // Pass 1: Single batched draw call for all base grid dots
      ctx.fillStyle = dotColor;
      ctx.beginPath();
      const baseAlphaPulse = 0.2 + Math.sin(t * 0.04) * 0.04;
      ctx.globalAlpha = baseAlphaPulse / 0.24;

      for (let x = halfGap; x < w; x += gap) {
        for (let y = halfGap; y < h; y += gap) {
          ctx.moveTo(x + dotSize, y);
          ctx.arc(x, y, dotSize, 0, Math.PI * 2);
        }
      }
      ctx.fill();
      ctx.globalAlpha = 1;

      // Pass 2: Highlight only the few dots inside cursor glowRadius
      if (pointerActive && mouseX > -glowRadius && mouseY > -glowRadius) {
        const minX = Math.max(halfGap, Math.floor((mouseX - glowRadius) / gap) * gap + halfGap);
        const maxX = Math.min(w, mouseX + glowRadius);
        const minY = Math.max(halfGap, Math.floor((mouseY - glowRadius) / gap) * gap + halfGap);
        const maxY = Math.min(h, mouseY + glowRadius);

        for (let x = minX; x <= maxX; x += gap) {
          const dx = mouseX - x;
          const dxSq = dx * dx;
          for (let y = minY; y <= maxY; y += gap) {
            const dy = mouseY - y;
            const distSq = dxSq + dy * dy;
            if (distSq < glowRadiusSq) {
              const factor = 1 - Math.sqrt(distSq) / glowRadius;
              const currentSize = dotSize + factor * 2.6;
              const alpha = Math.min(0.95, 0.28 + factor * 0.67);
              ctx.fillStyle = `rgba(52, 211, 153, ${alpha.toFixed(2)})`;
              ctx.beginPath();
              ctx.arc(x, y, currentSize, 0, Math.PI * 2);
              ctx.fill();
            }
          }
        }
      }
    };

    const resize = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      const rect = parent.getBoundingClientRect();
      w = Math.max(1, Math.floor(rect.width));
      h = Math.max(1, Math.floor(rect.height));
      rectLeft = rect.left;
      rectTop = rect.top;
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      drawFrame();
    };

    const ro = new ResizeObserver(resize);
    if (canvas.parentElement) ro.observe(canvas.parentElement);
    resize();

    const handlePointerMove = (e: MouseEvent) => {
      if (!isActive) return;
      mouseX = e.clientX - rectLeft;
      mouseY = e.clientY - rectTop;
      pointerActive = mouseX >= -glowRadius && mouseX <= w + glowRadius && mouseY >= -glowRadius && mouseY <= h + glowRadius;
    };

    const handlePointerLeave = () => {
      pointerActive = false;
      mouseX = -9999;
      mouseY = -9999;
    };

    const handleScroll = () => {
      if (isActive) updateRect();
    };

    window.addEventListener('mousemove', handlePointerMove, { passive: true });
    window.addEventListener('mouseleave', handlePointerLeave);
    window.addEventListener('scroll', handleScroll, { passive: true });

    const loop = (now: number) => {
      if (!isActive) {
        animId = 0;
        return;
      }
      const interval = pointerActive ? ACTIVE_POINTER_FRAME_MS : IDLE_FRAME_MS;
      if (now - lastDraw >= interval) {
        lastDraw = now;
        t++;
        drawFrame();
      }
      animId = requestAnimationFrame(loop);
    };

    const stopObserving = observeBackgroundActivity(canvas, (active) => {
      isActive = active;
      if (active) {
        updateRect();
        if (animId === 0) {
          lastDraw = 0;
          animId = requestAnimationFrame(loop);
        }
      } else {
        pointerActive = false;
        if (animId !== 0) {
          cancelAnimationFrame(animId);
          animId = 0;
        }
      }
    });

    return () => {
      isActive = false;
      if (animId) cancelAnimationFrame(animId);
      stopObserving();
      ro.disconnect();
      window.removeEventListener('mousemove', handlePointerMove);
      window.removeEventListener('mouseleave', handlePointerLeave);
      window.removeEventListener('scroll', handleScroll);
    };
  }, [dotColor, dotSize, gap, glowRadius]);

  return (
    <div className={`absolute inset-0 overflow-hidden pointer-events-none ${className}`} aria-hidden="true">
      <canvas ref={canvasRef} className="w-full h-full block" />
    </div>
  );
};
