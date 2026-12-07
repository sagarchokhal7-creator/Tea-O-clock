import React from 'react';

interface Props {
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

export const TeaSteamAnimation: React.FC<Props> = ({ size = 'md', className = '' }) => {
  const sizeMap = {
    sm: 'w-8 h-8',
    md: 'w-12 h-12',
    lg: 'w-16 h-16',
  };

  return (
    <div className={`relative inline-flex items-center justify-center ${sizeMap[size]} ${className}`}>
      {/* Floating steam lines */}
      <div className="absolute -top-3 left-1/2 -translate-x-1/2 flex gap-1 pointer-events-none">
        <svg
          className="w-2 h-4 text-red-600/80 animate-steam-1"
          viewBox="0 0 10 20"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
        >
          <path d="M 5 20 Q 0 12 5 8 Q 10 4 5 0" />
        </svg>
        <svg
          className="w-2.5 h-5 text-red-500/90 animate-steam-2 -mt-1"
          viewBox="0 0 10 20"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
        >
          <path d="M 5 20 Q 10 12 5 8 Q 0 4 5 0" />
        </svg>
        <svg
          className="w-2 h-4 text-red-600/70 animate-steam-3"
          viewBox="0 0 10 20"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
        >
          <path d="M 5 20 Q 2 12 5 8 Q 8 4 5 0" />
        </svg>
      </div>

      {/* Modern teacup SVG */}
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="w-full h-full text-zinc-950 dark:text-red-500 drop-shadow-sm"
      >
        <path d="M17 8h1a4 4 0 1 1 0 8h-1" />
        <path d="M3 8h14v7a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4Z" />
        <line x1="6" y1="2" x2="6" y2="4" strokeOpacity="0.7" />
        <line x1="10" y1="2" x2="10" y2="4" strokeOpacity="0.7" />
        <line x1="14" y1="2" x2="14" y2="4" strokeOpacity="0.7" />
        <path d="M2 21h18" strokeWidth="2" strokeLinecap="round" />
      </svg>
    </div>
  );
};
