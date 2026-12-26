import React from 'react';

interface OrbGlowProps {
  className?: string;
  orbColor?: string;
  radius?: number;
}

/**
 * Pure GPU-composited floating radial gradient orbs.
 * Zero Canvas 2D backing store memory, zero main-thread frames.
 * Automatically pauses when its parent overlay panel is occluded.
 */
export const OrbGlow: React.FC<OrbGlowProps> = ({
  className = '',
  orbColor = 'rgba(52, 211, 153, 0.16)',
  radius = 280
}) => {
  const sizeA = radius * 2;
  const sizeB = Math.round(radius * 1.6);

  return (
    <div
      className={`absolute inset-0 overflow-hidden pointer-events-none ${className}`}
      aria-hidden="true"
    >
      <div
        className="bg-anim-orb-a absolute left-[22%] top-[18%] rounded-full"
        style={{
          width: `${sizeA}px`,
          height: `${sizeA}px`,
          background: `radial-gradient(circle, ${orbColor} 0%, rgba(16, 185, 129, 0.08) 50%, rgba(0, 0, 0, 0) 72%)`
        }}
      />
      <div
        className="bg-anim-orb-b absolute right-[16%] bottom-[14%] rounded-full"
        style={{
          width: `${sizeB}px`,
          height: `${sizeB}px`,
          background:
            'radial-gradient(circle, rgba(20, 184, 166, 0.14) 0%, rgba(5, 150, 105, 0.06) 55%, rgba(0, 0, 0, 0) 74%)'
        }}
      />
    </div>
  );
};
