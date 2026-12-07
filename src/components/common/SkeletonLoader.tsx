import React from 'react';

export const CardSkeleton: React.FC = () => {
  return (
    <div className="bg-white dark:bg-zinc-900 rounded-2xl p-4 border border-zinc-200 dark:border-zinc-800 shadow-sm animate-pulse space-y-3">
      <div className="w-full h-48 bg-zinc-200 dark:bg-zinc-800 rounded-xl" />
      <div className="space-y-2">
        <div className="h-4 bg-zinc-200 dark:bg-zinc-800 rounded-md w-3/4" />
        <div className="h-3 bg-zinc-200 dark:bg-zinc-800 rounded-md w-full" />
        <div className="h-3 bg-zinc-200 dark:bg-zinc-800 rounded-md w-2/3" />
      </div>
      <div className="pt-2 flex items-center justify-between">
        <div className="h-5 bg-zinc-200 dark:bg-zinc-800 rounded-md w-20" />
        <div className="h-8 bg-zinc-200 dark:bg-zinc-800 rounded-full w-24" />
      </div>
    </div>
  );
};

export const TableSkeleton: React.FC<{ rows?: number }> = ({ rows = 5 }) => {
  return (
    <div className="space-y-3 animate-pulse">
      {Array.from({ length: rows }).map((_, i) => (
        <div
          key={i}
          className="h-14 bg-zinc-100 dark:bg-zinc-800/60 rounded-xl border border-zinc-200 dark:border-zinc-700/50"
        />
      ))}
    </div>
  );
};
