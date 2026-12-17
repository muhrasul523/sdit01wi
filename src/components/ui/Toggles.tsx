import React from 'react';
import { Check, Moon, Sun, X } from 'lucide-react';

interface LiquidMorphToggleProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  ariaLabel: string;
}

/** 1. Motion Spring Liquid Morph Toggle */
export const LiquidMorphToggle: React.FC<LiquidMorphToggleProps> = ({
  checked,
  onChange,
  ariaLabel,
}) => {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      onClick={() => onChange(!checked)}
      className={`liquid-spring-btn relative inline-flex h-9 w-16 shrink-0 items-center rounded-full p-1 transition-colors duration-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500 cursor-pointer ${
        checked
          ? 'bg-gradient-to-r from-sky-700 via-cyan-600 to-teal-600 shadow-inner'
          : 'bg-sky-100 dark:bg-slate-800 border border-sky-200/80 dark:border-cyan-800/40'
      }`}
    >
      <span
        className={`liquid-spring-knob flex h-7 w-7 items-center justify-center rounded-full shadow-md ${
          checked
            ? 'translate-x-7 bg-slate-950 text-cyan-300'
            : 'translate-x-0 bg-white text-sky-600'
        }`}
      >
        {checked ? (
          <Moon className="h-3.5 w-3.5" aria-hidden="true" />
        ) : (
          <Sun className="h-3.5 w-3.5" aria-hidden="true" />
        )}
      </span>
    </button>
  );
};

interface OnOffLabelToggleProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  onText?: string;
  offText?: string;
  ariaLabel: string;
  disabled?: boolean;
}

/** 2. ON / OFF Label Toggle */
export const OnOffLabelToggle: React.FC<OnOffLabelToggleProps> = ({
  checked,
  onChange,
  onText = 'ON',
  offText = 'OFF',
  ariaLabel,
  disabled = false,
}) => {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-8 w-[68px] shrink-0 items-center rounded-full px-1 transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500 ${
        disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'
      } ${
        checked
          ? 'bg-gradient-to-r from-sky-600 to-teal-500 text-white'
          : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border border-slate-300/70 dark:border-slate-700'
      }`}
    >
      <span
        className={`font-score text-[10px] font-bold tracking-wider transition-opacity ${
          checked ? 'ml-1.5 opacity-100' : 'ml-auto mr-1.5 opacity-100'
        }`}
      >
        {checked ? onText : offText}
      </span>
      <span
        className={`absolute top-1 h-6 w-6 rounded-full bg-white shadow-sm transition-transform duration-200 ${
          checked ? 'left-1 translate-x-9' : 'left-1 translate-x-0'
        }`}
      />
    </button>
  );
};

interface NeonToggleProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label?: string;
  ariaLabel: string;
}

/** 3. Neon Toggle */
export const NeonToggle: React.FC<NeonToggleProps> = ({
  checked,
  onChange,
  label,
  ariaLabel,
}) => {
  return (
    <label className="inline-flex items-center gap-2.5 cursor-pointer select-none">
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={ariaLabel}
        onClick={() => onChange(!checked)}
        className={`relative inline-flex h-7 w-13 shrink-0 items-center rounded-full p-0.5 transition-all duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400 cursor-pointer ${
          checked
            ? 'bg-cyan-500/20 border border-cyan-400 shadow-[0_0_14px_rgba(34,211,238,0.55)]'
            : 'bg-slate-200/80 dark:bg-slate-800 border border-slate-300 dark:border-slate-700'
        }`}
      >
        <span
          className={`h-5 w-5 rounded-full transition-all duration-200 ${
            checked
              ? 'translate-x-6 bg-cyan-400 shadow-[0_0_10px_rgba(34,211,238,0.9)]'
              : 'translate-x-0 bg-slate-400 dark:bg-slate-500'
          }`}
        />
      </button>
      {label && (
        <span className="text-xs font-medium text-slate-700 dark:text-sky-100 whitespace-nowrap">
          {label}
        </span>
      )}
    </label>
  );
};

interface CheckCrossToggleProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  ariaLabel: string;
  size?: 'sm' | 'md';
}

/** 4. Check & Cross Toggle */
export const CheckCrossToggle: React.FC<CheckCrossToggleProps> = ({
  checked,
  onChange,
  ariaLabel,
  size = 'md',
}) => {
  const trackCls = size === 'sm' ? 'h-7 w-12' : 'h-8 w-14';
  const knobCls = size === 'sm' ? 'h-5 w-5' : 'h-6 w-6';
  const shiftCls = size === 'sm' ? 'translate-x-5' : 'translate-x-6';

  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex ${trackCls} shrink-0 items-center rounded-full p-1 transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-500 cursor-pointer ${
        checked
          ? 'bg-teal-600 dark:bg-teal-500'
          : 'bg-rose-500/85 dark:bg-rose-600/80'
      }`}
    >
      <span
        className={`flex ${knobCls} items-center justify-center rounded-full bg-white shadow-sm transition-transform duration-200 ${
          checked ? `${shiftCls} text-teal-700` : 'translate-x-0 text-rose-600'
        }`}
      >
        {checked ? (
          <Check className="h-3.5 w-3.5 stroke-[2.8]" aria-hidden="true" />
        ) : (
          <X className="h-3.5 w-3.5 stroke-[2.8]" aria-hidden="true" />
        )}
      </span>
    </button>
  );
};

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
}

interface SegmentedRadioProps<T extends string> {
  value: T;
  onChange: (value: T) => void;
  options: Array<SegmentedOption<T>>;
  ariaLabel: string;
  className?: string;
}

/** 5. One-Click Segmented Radio (replaces dropdowns for 2–3 choices) */
export function SegmentedRadio<T extends string>({
  value,
  onChange,
  options,
  ariaLabel,
  className = '',
}: SegmentedRadioProps<T>) {
  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      className={`prism-control inline-grid w-full items-center gap-1 rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-sky-50/80 dark:bg-slate-950/75 p-1 ${
        options.length === 3 ? 'grid-cols-3' : 'grid-cols-2'
      } ${className}`}
    >
      {options.map((opt) => {
        const selected = value === opt.value;
        return (
          <button
            key={opt.value}
            type="button"
            role="radio"
            aria-checked={selected}
            onClick={() => onChange(opt.value)}
            className={`h-full rounded-lg px-2.5 text-xs font-semibold transition-all cursor-pointer whitespace-nowrap flex items-center justify-center ${
              selected
                ? 'prism-cta text-white shadow-xs'
                : 'text-slate-600 dark:text-sky-200/75 hover:bg-white/70 dark:hover:bg-sky-900/40'
            }`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
