import React from 'react';

interface GridScanProps {
  className?: string;
  gridSize?: number;
  lineColor?: string;
  scanColor?: string;
}

/**
 * Pure GPU-composited Grid + Scanner Beam.
 * Eliminates full-screen Canvas 2D memory and main-thread redraw loops.
 * Animation automatically pauses when its parent overlay panel is occluded.
 */
export const GridScan: React.FC<GridScanProps> = ({
  className = '',
  gridSize = 40,
  lineColor = 'rgba(52, 211, 153, 0.08)',
  scanColor = 'rgba(52, 211, 153, 0.28)'
}) => {
  return (
    <div
      className={`absolute inset-0 overflow-hidden pointer-events-none ${className}`}
      aria-hidden="true"
    >
      {/* Static CSS Grid */}
      <div
        className="absolute inset-0"
        style={{
          backgroundImage: `linear-gradient(to right, ${lineColor} 1px, transparent 1px), linear-gradient(to bottom, ${lineColor} 1px, transparent 1px)`,
          backgroundSize: `${gridSize}px ${gridSize}px`
        }}
      />

      {/* GPU-Composited Scanner Bar */}
      <div className="bg-anim-scan absolute inset-x-0 top-0 h-full">
        <div
          className="w-full h-16"
          style={{
            background: `linear-gradient(to bottom, rgba(52, 211, 153, 0) 0%, ${scanColor} 96%, rgba(52, 211, 153, 0.8) 100%)`
          }}
        />
      </div>
    </div>
  );
};
