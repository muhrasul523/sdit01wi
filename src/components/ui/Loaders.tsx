import React from 'react';

interface StripedProgressBarProps {
  progress: number;
  label?: string;
  sublabel?: string;
}

export const StripedProgressBar: React.FC<StripedProgressBarProps> = ({
  progress,
  label = 'Memproses data',
  sublabel,
}) => {
  const clamped = Math.max(0, Math.min(100, Math.round(progress)));
  return (
    <div className="w-full space-y-1.5" role="progressbar" aria-valuenow={clamped} aria-valuemin={0} aria-valuemax={100}>
      <div className="flex items-center justify-between gap-3 text-xs font-medium text-slate-700 dark:text-sky-100">
        <span className="truncate">{label}</span>
        <span className="font-score font-semibold text-sky-700 dark:text-cyan-300 shrink-0">{clamped}%</span>
      </div>
      <div className="h-2.5 w-full overflow-hidden rounded-full bg-sky-100/90 dark:bg-slate-800/90 border border-sky-200/70 dark:border-cyan-800/40">
        <div
          className="h-full rounded-full bg-gradient-to-r from-sky-600 via-cyan-500 to-teal-500 animate-prism-stripes transition-transform duration-200 origin-left"
          style={{ width: `${clamped}%` }}
        />
      </div>
      {sublabel && <p className="text-xs text-slate-500 dark:text-slate-400">{sublabel}</p>}
    </div>
  );
};

interface DotsElasticLoaderProps {
  label?: string;
  size?: 'sm' | 'md';
}

export const DotsElasticLoader: React.FC<DotsElasticLoaderProps> = ({ label, size = 'md' }) => {
  const dotCls = size === 'sm' ? 'h-1.5 w-1.5' : 'h-2 w-2';
  return (
    <div className="inline-flex items-center gap-2.5" role="status" aria-live="polite">
      <div className="inline-flex items-center gap-1.5">
        <span className={`${dotCls} rounded-full bg-sky-600 dark:bg-sky-400 dot-elastic-1`} />
        <span className={`${dotCls} rounded-full bg-cyan-500 dark:bg-cyan-300 dot-elastic-2`} />
        <span className={`${dotCls} rounded-full bg-teal-500 dark:bg-teal-300 dot-elastic-3`} />
      </div>
      {label && <span className="text-xs font-medium text-slate-600 dark:text-sky-200">{label}</span>}
    </div>
  );
};

interface SlidingPuzzleLoaderProps {
  title?: string;
  subtitle?: string;
}

export const SlidingPuzzleLoader: React.FC<SlidingPuzzleLoaderProps> = ({
  title = 'Memuat modul BTHQ',
  subtitle = 'Menyiapkan data penilaian dan konfigurasi rapor…',
}) => {
  return (
    <div className="flex flex-col items-center justify-center gap-4 py-14 text-center" role="status" aria-live="polite">
      <div className="relative h-12 w-12">
        <span className="puzzle-tile-a absolute top-0 left-0 h-5 w-5 rounded-md bg-gradient-to-br from-sky-600 to-sky-400 shadow-sm shadow-sky-500/30" />
        <span className="puzzle-tile-b absolute top-0 left-0 h-5 w-5 rounded-md bg-gradient-to-br from-cyan-500 to-teal-400 shadow-sm shadow-cyan-500/30" />
        <span className="puzzle-tile-c absolute top-0 left-0 h-5 w-5 rounded-md bg-gradient-to-br from-teal-600 to-sky-500 shadow-sm shadow-teal-500/30" />
      </div>
      <div className="space-y-1">
        <p className="text-sm font-semibold text-slate-800 dark:text-sky-100">{title}</p>
        <p className="text-xs text-slate-500 dark:text-slate-400">{subtitle}</p>
      </div>
    </div>
  );
};
