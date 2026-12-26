import React, { useEffect, useRef } from 'react';
import { observeBackgroundActivity } from '@/lib/backgroundActivity';

interface PatternWavesProps {
  className?: string;
  lineColor?: string;
  speed?: number;
  waveCount?: number;
  waveHeight?: number;
  opacity?: number;
}

const TARGET_FRAME_MS = 1000 / 30;

export const PatternWaves: React.FC<PatternWavesProps> = ({
  className = '',
  lineColor = 'rgba(52, 211, 153, 0.18)',
  speed = 0.016,
  waveCount = 7,
  waveHeight = 35,
  opacity = 0.7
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
    let w = 800;
    let h = 600;

    const drawFrame = () => {
      ctx.clearRect(0, 0, w, h);
      ctx.globalAlpha = opacity;
      ctx.strokeStyle = lineColor;
      ctx.lineWidth = 1.2;

      ctx.beginPath();
      for (let i = 0; i < waveCount; i++) {
        const offset = (i / waveCount) * Math.PI * 2;
        const yBase = h * 0.25 + i * ((h * 0.55) / waveCount);

        for (let x = 0; x <= w + 24; x += 24) {
          const y =
            yBase +
            Math.sin(x * 0.006 + t + offset) * waveHeight +
            Math.cos(x * 0.003 - t * 0.7) * (waveHeight * 0.5);
          if (x === 0) {
            ctx.moveTo(x, y);
          } else {
            ctx.lineTo(x, y);
          }
        }
      }
      ctx.stroke();
    };

    const resize = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      const rect = parent.getBoundingClientRect();
      w = Math.max(1, Math.floor(rect.width));
      h = Math.max(1, Math.floor(rect.height));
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
        t += speed;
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
  }, [lineColor, speed, waveCount, waveHeight, opacity]);

  return (
    <div className={`absolute inset-0 overflow-hidden pointer-events-none ${className}`} aria-hidden="true">
      <canvas ref={canvasRef} className="w-full h-full block" />
    </div>
  );
};
