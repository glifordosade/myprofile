import React, { useEffect, useRef } from 'react';
import { observeBackgroundActivity } from '@/lib/backgroundActivity';

interface LightRaysProps {
  className?: string;
  rayCount?: number;
  rayColor?: string;
}

const TARGET_FRAME_MS = 1000 / 24;

export const LightRays: React.FC<LightRaysProps> = ({
  className = '',
  rayCount = 6,
  rayColor = 'rgba(52, 211, 153, 0.08)'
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
    let t = 0;
    let w = 600;
    let h = 450;

    const drawFrame = () => {
      ctx.clearRect(0, 0, w, h);

      const originX = w * 0.5;
      const originY = -36;
      const grad = ctx.createLinearGradient(originX, originY, originX, h + 70);
      grad.addColorStop(0, 'rgba(52, 211, 153, 0.24)');
      grad.addColorStop(0.55, rayColor);
      grad.addColorStop(1, 'rgba(52, 211, 153, 0)');

      ctx.fillStyle = grad;
      ctx.beginPath();

      for (let i = 0; i < rayCount; i++) {
        const angle =
          -Math.PI * 0.25 +
          (i / Math.max(1, rayCount - 1)) * (Math.PI * 0.5) +
          Math.sin(t * 0.03 + i) * 0.05;
        const widthSpread = 30 + Math.sin(t * 0.04 + i * 2) * 12;

        const endX1 = originX + Math.sin(angle - 0.08) * (h + 150);
        const endX2 = originX + Math.sin(angle + 0.08) * (h + 150) + widthSpread;
        const endY = h + 80;

        ctx.moveTo(originX, originY);
        ctx.lineTo(endX1, endY);
        ctx.lineTo(endX2, endY);
        ctx.closePath();
      }
      ctx.fill();
    };

    const resize = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      const rect = parent.getBoundingClientRect();
      // Soft ambient light rays upscale cleanly from 0.7x resolution
      w = Math.max(1, Math.floor(rect.width * 0.7));
      h = Math.max(1, Math.floor(rect.height * 0.7));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      drawFrame();
    };

    const ro = new ResizeObserver(resize);
    if (canvas.parentElement) ro.observe(canvas.parentElement);
    resize();

    const loop = (now: number) => {
      if (!isActive) {
        animId = 0;
        return;
      }
      if (now - lastDraw >= TARGET_FRAME_MS) {
        lastDraw = now;
        t++;
        drawFrame();
      }
      animId = requestAnimationFrame(loop);
    };

    const stopObserving = observeBackgroundActivity(canvas, (active) => {
      isActive = active;
      if (active && animId === 0) {
        lastDraw = 0;
        animId = requestAnimationFrame(loop);
      } else if (!active && animId !== 0) {
        cancelAnimationFrame(animId);
        animId = 0;
      }
    });

    return () => {
      isActive = false;
      if (animId) cancelAnimationFrame(animId);
      stopObserving();
      ro.disconnect();
    };
  }, [rayCount, rayColor]);

  return (
    <div className={`absolute inset-0 overflow-hidden pointer-events-none ${className}`} aria-hidden="true">
      <canvas ref={canvasRef} className="w-full h-full block" />
    </div>
  );
};
