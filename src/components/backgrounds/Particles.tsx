import React, { useEffect, useRef } from 'react';
import { observeBackgroundActivity } from '@/lib/backgroundActivity';

interface ParticlesProps {
  className?: string;
  particleCount?: number;
  particleColor?: string;
  lineColor?: string;
  maxDistance?: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
}

const TARGET_FRAME_MS = 1000 / 30;
const LINE_BUCKETS = [
  'rgba(52, 211, 153, 0.05)',
  'rgba(52, 211, 153, 0.11)',
  'rgba(52, 211, 153, 0.17)'
];

export const Particles: React.FC<ParticlesProps> = ({
  className = '',
  particleCount = 32,
  particleColor = 'rgba(52, 211, 153, 0.42)',
  lineColor = 'rgba(52, 211, 153, 0.12)',
  maxDistance = 115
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
    const particles: Particle[] = [];
    const maxDistSq = maxDistance * maxDistance;

    const initParticles = () => {
      particles.length = 0;
      for (let i = 0; i < particleCount; i++) {
        particles.push({
          x: Math.random() * w,
          y: Math.random() * h,
          vx: (Math.random() - 0.5) * 0.75,
          vy: (Math.random() - 0.5) * 0.75,
          radius: Math.random() * 1.4 + 1
        });
      }
    };

    const drawFrame = (advance: boolean) => {
      ctx.clearRect(0, 0, w, h);

      // Update positions and batch all particle circles into one fill call
      ctx.fillStyle = particleColor;
      ctx.beginPath();
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        if (advance) {
          p.x += p.vx;
          p.y += p.vy;
          if (p.x < 0) p.x = w;
          else if (p.x > w) p.x = 0;
          if (p.y < 0) p.y = h;
          else if (p.y > h) p.y = 0;
        }
        ctx.moveTo(p.x + p.radius, p.y);
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
      }
      ctx.fill();

      // Bucket nearby edges into 3 fixed opacity levels (3 stroke calls total)
      const buckets: [number[], number[], number[]] = [[], [], []];
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        for (let j = i + 1; j < particles.length; j++) {
          const p2 = particles[j];
          const dx = p.x - p2.x;
          const dy = p.y - p2.y;
          const distSq = dx * dx + dy * dy;
          if (distSq < maxDistSq) {
            const ratio = 1 - Math.sqrt(distSq) / maxDistance;
            const bucketIdx = ratio > 0.66 ? 2 : ratio > 0.33 ? 1 : 0;
            buckets[bucketIdx].push(p.x, p.y, p2.x, p2.y);
          }
        }
      }

      ctx.lineWidth = 1;
      for (let b = 0; b < 3; b++) {
        const segs = buckets[b];
        if (segs.length === 0) continue;
        ctx.strokeStyle = LINE_BUCKETS[b];
        ctx.beginPath();
        for (let k = 0; k < segs.length; k += 4) {
          ctx.moveTo(segs[k], segs[k + 1]);
          ctx.lineTo(segs[k + 2], segs[k + 3]);
        }
        ctx.stroke();
      }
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
      if (particles.length === 0) initParticles();
      drawFrame(false);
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
        drawFrame(true);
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
  }, [particleCount, particleColor, lineColor, maxDistance]);

  return (
    <div className={`absolute inset-0 overflow-hidden pointer-events-none ${className}`} aria-hidden="true">
      <canvas ref={canvasRef} className="w-full h-full block" />
    </div>
  );
};
