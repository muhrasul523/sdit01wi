import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Circle, Palette, RotateCcw, Save, Check, Square } from 'lucide-react';
import { DEFAULT_RAPOR_COLORS, sanitizeHexColor } from '../../data/seedData';
import { RaporLayoutSettings } from '../../types/bthq';

export type RaporColorKey =
  | 'tableHeaderBgColor'
  | 'tableHeaderTextColor'
  | 'tableBorderColor'
  | 'sectionTitleColor'
  | 'summaryRowBgColor';

interface RaporColorPanelProps {
  layout: RaporLayoutSettings;
  onChangeColors: (patch: Partial<RaporLayoutSettings>) => void;
  onSaveColors?: () => void;
  savedNotice?: boolean;
  compact?: boolean;
}

const COLOR_TARGETS: Array<{
  key: RaporColorKey;
  label: string;
  hint: string;
}> = [
  { key: 'tableHeaderBgColor', label: 'Header Tabel', hint: 'Warna latar judul kolom tabel' },
  { key: 'tableHeaderTextColor', label: 'Teks Header', hint: 'Warna tulisan pada header tabel' },
  { key: 'tableBorderColor', label: 'Garis Tabel', hint: 'Warna garis bingkai & kotak tabel' },
  { key: 'sectionTitleColor', label: 'Judul Bagian', hint: 'Warna tulisan 1. Tilawah, 2. Tahfidz, dst.' },
  { key: 'summaryRowBgColor', label: 'Baris Rata-rata', hint: 'Warna latar baris Jumlah & Rata-rata' },
];

const PALETTE_PRESETS: Array<{ name: string; hex: string }> = [
  // Pastel & Print-Friendly Header Colors
  { name: 'Biru Toska Bawaan', hex: '#A5F3FC' },
  { name: 'Cyan Lembut', hex: '#CFFAFE' },
  { name: 'Biru Langit', hex: '#DBEAFE' },
  { name: 'Biru Cerah', hex: '#BAE6FD' },
  { name: 'Hijau Mint', hex: '#D1FAE5' },
  { name: 'Hijau Toska', hex: '#CCFBF1' },
  { name: 'Hijau Muda', hex: '#DCFCE7' },
  { name: 'Kuning Lembut', hex: '#FEF3C7' },
  { name: 'Persik Lembut', hex: '#FFEDD5' },
  { name: 'Merah Muda', hex: '#FCE7F3' },
  { name: 'Ungu Pastel', hex: '#EDE9FE' },
  { name: 'Abu Lembut', hex: '#E2E8F0' },
  { name: 'Putih Bersih', hex: '#FFFFFF' },
  // Crisp Text & Border Accent Colors
  { name: 'Hitam Pekat', hex: '#000000' },
  { name: 'Slate Gelap', hex: '#1E293B' },
  { name: 'Biru Tua', hex: '#0C4A6E' },
  { name: 'Hijau Zamrud', hex: '#065F46' },
  { name: 'Marun Elegan', hex: '#881337' },
];

/* ---- HSV <-> HEX Conversion Helpers ---- */
function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = sanitizeHexColor(hex, '#A5F3FC').slice(1);
  return {
    r: parseInt(clean.slice(0, 2), 16),
    g: parseInt(clean.slice(2, 4), 16),
    b: parseInt(clean.slice(4, 6), 16),
  };
}

function rgbToHex(r: number, g: number, b: number): string {
  const toHex = (n: number) =>
    Math.max(0, Math.min(255, Math.round(n)))
      .toString(16)
      .padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`.toUpperCase();
}

function rgbToHsv(r: number, g: number, b: number): { h: number; s: number; v: number } {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const d = max - min;
  let h = 0;
  if (d !== 0) {
    if (max === rn) h = ((gn - bn) / d) % 6;
    else if (max === gn) h = (bn - rn) / d + 2;
    else h = (rn - gn) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  const s = max === 0 ? 0 : d / max;
  const v = max;
  return { h, s, v };
}

function hsvToRgb(h: number, s: number, v: number): { r: number; g: number; b: number } {
  const hh = ((h % 360) + 360) % 360;
  const c = v * s;
  const x = c * (1 - Math.abs(((hh / 60) % 2) - 1));
  const m = v - c;
  let r1 = 0;
  let g1 = 0;
  let b1 = 0;
  if (hh < 60) [r1, g1, b1] = [c, x, 0];
  else if (hh < 120) [r1, g1, b1] = [x, c, 0];
  else if (hh < 180) [r1, g1, b1] = [0, c, x];
  else if (hh < 240) [r1, g1, b1] = [0, x, c];
  else if (hh < 300) [r1, g1, b1] = [x, 0, c];
  else [r1, g1, b1] = [c, 0, x];
  return {
    r: Math.round((r1 + m) * 255),
    g: Math.round((g1 + m) * 255),
    b: Math.round((b1 + m) * 255),
  };
}

function hexToHsv(hex: string): { h: number; s: number; v: number } {
  const { r, g, b } = hexToRgb(hex);
  return rgbToHsv(r, g, b);
}

function hsvToHex(h: number, s: number, v: number): string {
  const { r, g, b } = hsvToRgb(h, s, v);
  return rgbToHex(r, g, b);
}

export const ColorPickerPanel: React.FC<RaporColorPanelProps> = ({
  layout,
  onChangeColors,
  onSaveColors,
  savedNotice = false,
  compact = false,
}) => {
  const [activeKey, setActiveKey] = useState<RaporColorKey>('tableHeaderBgColor');
  const [pickerShape, setPickerShape] = useState<'wheel' | 'square'>('wheel');

  const currentHex = sanitizeHexColor(
    layout[activeKey],
    DEFAULT_RAPOR_COLORS[activeKey]
  );

  const [hsv, setHsv] = useState<{ h: number; s: number; v: number }>(() => hexToHsv(currentHex));
  const [hexDraft, setHexDraft] = useState<string>(currentHex);

  const wheelCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const squareBoxRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef<'wheel' | 'square' | null>(null);

  // Keep HSV and HEX input synced when switching target or external reset
  useEffect(() => {
    const clean = sanitizeHexColor(layout[activeKey], DEFAULT_RAPOR_COLORS[activeKey]);
    setHexDraft(clean);
    const currentFromHsv = hsvToHex(hsv.h, hsv.s, hsv.v);
    if (currentFromHsv !== clean) {
      setHsv(hexToHsv(clean));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeKey, layout[activeKey]]);

  const commitColor = useCallback(
    (nextH: number, nextS: number, nextV: number) => {
      const clampedH = ((nextH % 360) + 360) % 360;
      const clampedS = Math.max(0, Math.min(1, nextS));
      const clampedV = Math.max(0, Math.min(1, nextV));
      setHsv({ h: clampedH, s: clampedS, v: clampedV });
      const hex = hsvToHex(clampedH, clampedS, clampedV);
      setHexDraft(hex);
      onChangeColors({ [activeKey]: hex });
    },
    [activeKey, onChangeColors]
  );

  const applyDirectHex = useCallback(
    (hex: string) => {
      const clean = sanitizeHexColor(hex, currentHex);
      setHexDraft(clean);
      setHsv(hexToHsv(clean));
      onChangeColors({ [activeKey]: clean });
    },
    [activeKey, currentHex, onChangeColors]
  );

  // Render smooth HSV Color Wheel on canvas
  useEffect(() => {
    if (pickerShape !== 'wheel') return;
    const canvas = wheelCanvasRef.current;
    if (!canvas) return;
    const size = 184;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const img = ctx.createImageData(canvas.width, canvas.height);
    const radius = canvas.width / 2;
    const cx = radius;
    const cy = radius;
    const val = Math.max(0.15, hsv.v);

    for (let y = 0; y < canvas.height; y++) {
      for (let x = 0; x < canvas.width; x++) {
        const dx = x - cx;
        const dy = y - cy;
        const dist = Math.sqrt(dx * dx + dy * dy);
        const idx = (y * canvas.width + x) * 4;
        if (dist <= radius) {
          let angle = (Math.atan2(dy, dx) * 180) / Math.PI;
          if (angle < 0) angle += 360;
          const sat = Math.min(1, dist / radius);
          const { r, g, b } = hsvToRgb(angle, sat, val);
          // Soft anti-aliased edge
          const alpha = dist > radius - 1.5 ? Math.max(0, (radius - dist) / 1.5) * 255 : 255;
          img.data[idx] = r;
          img.data[idx + 1] = g;
          img.data[idx + 2] = b;
          img.data[idx + 3] = Math.round(alpha);
        } else {
          img.data[idx + 3] = 0;
        }
      }
    }
    ctx.putImageData(img, 0, 0);
  }, [pickerShape, hsv.v]);

  const updateFromWheelPointer = useCallback(
    (clientX: number, clientY: number) => {
      const canvas = wheelCanvasRef.current;
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const radius = rect.width / 2;
      const dx = clientX - cx;
      const dy = clientY - cy;
      let angle = (Math.atan2(dy, dx) * 180) / Math.PI;
      if (angle < 0) angle += 360;
      const sat = Math.min(1, Math.sqrt(dx * dx + dy * dy) / radius);
      commitColor(angle, sat, hsv.v);
    },
    [commitColor, hsv.v]
  );

  const updateFromSquarePointer = useCallback(
    (clientX: number, clientY: number) => {
      const box = squareBoxRef.current;
      if (!box) return;
      const rect = box.getBoundingClientRect();
      const s = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
      const v = Math.max(0, Math.min(1, 1 - (clientY - rect.top) / rect.height));
      commitColor(hsv.h, s, v);
    },
    [commitColor, hsv.h]
  );

  useEffect(() => {
    const handleMove = (e: PointerEvent) => {
      if (draggingRef.current === 'wheel') {
        updateFromWheelPointer(e.clientX, e.clientY);
      } else if (draggingRef.current === 'square') {
        updateFromSquarePointer(e.clientX, e.clientY);
      }
    };
    const handleUp = () => {
      draggingRef.current = null;
    };
    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
    return () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
    };
  }, [updateFromWheelPointer, updateFromSquarePointer]);

  const wheelRad = (hsv.h * Math.PI) / 180;
  const wheelPointerX = 50 + Math.cos(wheelRad) * hsv.s * 50;
  const wheelPointerY = 50 + Math.sin(wheelRad) * hsv.s * 50;

  const pureHueHex = hsvToHex(hsv.h, 1, 1);
  const activeMeta = COLOR_TARGETS.find((t) => t.key === activeKey) || COLOR_TARGETS[0];

  return (
    <div className="space-y-4 animate-tab-enter">
      {/* Row 1: Target Bagian Rapor yang Diwarnai */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {COLOR_TARGETS.map((item) => {
            const swatch = sanitizeHexColor(layout[item.key], DEFAULT_RAPOR_COLORS[item.key]);
            const isActive = activeKey === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setActiveKey(item.key)}
                className={`inline-flex items-center gap-2 h-9 px-3 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
                  isActive
                    ? 'border-sky-500 bg-sky-50 dark:bg-sky-900/60 text-sky-900 dark:text-cyan-100 shadow-xs ring-2 ring-sky-500/20'
                    : 'border-sky-200/75 dark:border-cyan-900/50 bg-white/80 dark:bg-slate-950/60 text-slate-700 dark:text-sky-200 hover:bg-sky-50/70 dark:hover:bg-slate-900'
                }`}
              >
                <span
                  className="h-3.5 w-3.5 rounded-full border border-slate-400/70 shrink-0 shadow-inner"
                  style={{ backgroundColor: swatch }}
                />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onChangeColors({ ...DEFAULT_RAPOR_COLORS })}
            className="inline-flex items-center gap-1.5 h-9 rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-white/85 dark:bg-slate-900/75 px-3 text-xs font-semibold text-slate-700 dark:text-sky-200 hover:bg-sky-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reset Warna</span>
          </button>

          {onSaveColors && (
            <button
              type="button"
              onClick={onSaveColors}
              className="prism-cta inline-flex items-center gap-1.5 h-9 rounded-xl px-3.5 text-xs font-bold text-white cursor-pointer whitespace-nowrap"
            >
              {savedNotice ? <Check className="h-3.5 w-3.5" /> : <Save className="h-3.5 w-3.5" />}
              <span>{savedNotice ? 'Tersimpan' : 'Simpan Warna'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Row 2: Palette Swatches + Interactive Wheel / Square Color Point Picker */}
      <div
        className={`grid grid-cols-1 ${compact ? 'md:grid-cols-12' : 'lg:grid-cols-12'} gap-4 items-start`}
      >
        {/* Left: Palette Warna Cepat */}
        <div
          className={`${
            compact ? 'md:col-span-6' : 'lg:col-span-6'
          } rounded-2xl border border-sky-200/70 dark:border-cyan-900/50 bg-white/70 dark:bg-slate-950/55 p-3.5 sm:p-4 space-y-3`}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="inline-flex items-center gap-1.5">
              <Palette className="h-4 w-4 text-sky-600 dark:text-cyan-400" />
              <p className="text-xs font-bold text-slate-900 dark:text-sky-50">
                Palette Warna Cepat — {activeMeta.label}
              </p>
            </div>
            <span className="font-score text-[11px] font-bold text-sky-700 dark:text-cyan-300">
              {currentHex}
            </span>
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">{activeMeta.hint}</p>

          <div className="grid grid-cols-6 sm:grid-cols-9 gap-2">
            {PALETTE_PRESETS.map((preset) => {
              const selected = currentHex === preset.hex.toUpperCase();
              return (
                <button
                  key={preset.hex}
                  type="button"
                  title={`${preset.name} (${preset.hex})`}
                  aria-label={`Pilih warna ${preset.name}`}
                  onClick={() => applyDirectHex(preset.hex)}
                  className={`relative h-8 w-full rounded-lg border transition-transform cursor-pointer hover:scale-105 ${
                    selected
                      ? 'border-sky-600 ring-2 ring-sky-500/45 scale-105'
                      : 'border-slate-300 dark:border-slate-700'
                  }`}
                  style={{ backgroundColor: preset.hex }}
                >
                  {selected && (
                    <span
                      className="absolute inset-0 flex items-center justify-center"
                      style={{
                        color: hsv.v > 0.65 && hsv.s < 0.5 ? '#0F172A' : '#FFFFFF',
                      }}
                    >
                      <Check className="h-3.5 w-3.5 drop-shadow-xs" />
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Direct HEX Input + Preview */}
          <div className="flex items-center gap-2.5 pt-2 border-t border-sky-200/60 dark:border-cyan-900/40">
            <div
              className="h-9 w-12 rounded-xl border border-slate-300 dark:border-slate-600 shrink-0 shadow-inner"
              style={{ backgroundColor: currentHex }}
            />
            <div className="flex-1 min-w-0">
              <label
                htmlFor="rapor-hex-input"
                className="block text-[10px] font-semibold text-slate-500 dark:text-sky-300/80 mb-0.5"
              >
                Kode Warna (HEX)
              </label>
              <input
                id="rapor-hex-input"
                type="text"
                value={hexDraft}
                onChange={(e) => {
                  const raw = e.target.value.toUpperCase();
                  setHexDraft(raw);
                  if (/^#[0-9A-F]{6}$/.test(raw)) {
                    setHsv(hexToHsv(raw));
                    onChangeColors({ [activeKey]: raw });
                  }
                }}
                onBlur={() => setHexDraft(currentHex)}
                placeholder="#A5F3FC"
                className="font-score h-8 w-full rounded-lg border border-sky-200/80 dark:border-cyan-800/50 bg-white/95 dark:bg-slate-900 px-2.5 text-xs font-bold text-slate-900 dark:text-sky-50 focus:border-sky-500 focus:outline-none"
              />
            </div>
          </div>
        </div>

        {/* Right: Interactive Point Picker (Lingkaran Warna / Kotak Spektrum) */}
        <div
          className={`${
            compact ? 'md:col-span-6' : 'lg:col-span-6'
          } rounded-2xl border border-sky-200/70 dark:border-cyan-900/50 bg-white/70 dark:bg-slate-950/55 p-3.5 sm:p-4 space-y-3`}
        >
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-bold text-slate-900 dark:text-sky-50">
              Titik Warna Bebas
            </p>
            {/* 1-Click Switch: Lingkaran vs Kotak */}
            <div
              role="radiogroup"
              aria-label="Mode pemilih titik warna"
              className="inline-flex items-center p-0.5 rounded-xl bg-sky-100/85 dark:bg-slate-900 border border-sky-200/70 dark:border-cyan-800/50"
            >
              <button
                type="button"
                role="radio"
                aria-checked={pickerShape === 'wheel'}
                onClick={() => setPickerShape('wheel')}
                className={`inline-flex items-center gap-1 h-7 px-2.5 rounded-lg text-[11px] font-bold cursor-pointer transition-all ${
                  pickerShape === 'wheel'
                    ? 'bg-white dark:bg-sky-900 text-sky-800 dark:text-cyan-200 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-sky-100'
                }`}
              >
                <Circle className="h-3 w-3" />
                <span>Lingkaran</span>
              </button>
              <button
                type="button"
                role="radio"
                aria-checked={pickerShape === 'square'}
                onClick={() => setPickerShape('square')}
                className={`inline-flex items-center gap-1 h-7 px-2.5 rounded-lg text-[11px] font-bold cursor-pointer transition-all ${
                  pickerShape === 'square'
                    ? 'bg-white dark:bg-sky-900 text-sky-800 dark:text-cyan-200 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-sky-100'
                }`}
              >
                <Square className="h-3 w-3" />
                <span>Kotak</span>
              </button>
            </div>
          </div>

          {pickerShape === 'wheel' ? (
            <div className="flex flex-col sm:flex-row items-center gap-4 animate-tab-enter" key="wheel-mode">
              {/* Interactive Color Wheel Canvas */}
              <div className="relative h-[168px] w-[168px] shrink-0 select-none touch-none">
                <canvas
                  ref={wheelCanvasRef}
                  onPointerDown={(e) => {
                    e.currentTarget.setPointerCapture(e.pointerId);
                    draggingRef.current = 'wheel';
                    updateFromWheelPointer(e.clientX, e.clientY);
                  }}
                  className="h-full w-full rounded-full cursor-crosshair shadow-md ring-2 ring-white/80 dark:ring-slate-800"
                />
                {/* Crosshair Point Indicator */}
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_0_0_1.5px_rgba(15,23,42,0.85)]"
                  style={{
                    left: `${wheelPointerX}%`,
                    top: `${wheelPointerY}%`,
                    backgroundColor: currentHex,
                  }}
                />
              </div>

              {/* Brightness / Value Slider */}
              <div className="flex-1 w-full space-y-3">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] font-semibold text-slate-600 dark:text-sky-200">
                    <span>Kecerahan Warna</span>
                    <span className="font-score">{Math.round(hsv.v * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={Math.round(hsv.v * 100)}
                    onChange={(e) => commitColor(hsv.h, hsv.s, Number(e.target.value) / 100)}
                    aria-label="Atur kecerahan warna"
                    className="w-full h-3 rounded-full appearance-none cursor-pointer border border-slate-300/70 dark:border-slate-700"
                    style={{
                      background: `linear-gradient(to right, #000000, ${hsvToHex(hsv.h, hsv.s, 1)})`,
                    }}
                  />
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                  Sentuh atau geser titik di dalam lingkaran untuk memilih warna, lalu atur kecerahannya.
                </p>
              </div>
            </div>
          ) : (
            <div className="space-y-3 animate-tab-enter" key="square-mode">
              {/* Interactive 2D Saturation-Brightness Square */}
              <div
                ref={squareBoxRef}
                onPointerDown={(e) => {
                  e.currentTarget.setPointerCapture(e.pointerId);
                  draggingRef.current = 'square';
                  updateFromSquarePointer(e.clientX, e.clientY);
                }}
                className="relative h-36 w-full rounded-xl cursor-crosshair select-none touch-none overflow-hidden border border-slate-300/80 dark:border-slate-700 shadow-inner"
                style={{
                  backgroundColor: pureHueHex,
                  backgroundImage:
                    'linear-gradient(to top, #000000, transparent), linear-gradient(to right, #FFFFFF, transparent)',
                }}
              >
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_0_0_1.5px_rgba(15,23,42,0.85)]"
                  style={{
                    left: `${hsv.s * 100}%`,
                    top: `${(1 - hsv.v) * 100}%`,
                    backgroundColor: currentHex,
                  }}
                />
              </div>

              {/* Rainbow Hue Slider */}
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px] font-semibold text-slate-600 dark:text-sky-200">
                  <span>Spektrum Warna (Hue)</span>
                  <span className="font-score">{Math.round(hsv.h)}°</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={360}
                  value={Math.round(hsv.h)}
                  onChange={(e) => commitColor(Number(e.target.value), hsv.s, hsv.v)}
                  aria-label="Atur spektrum warna"
                  className="w-full h-3 rounded-full appearance-none cursor-pointer border border-slate-300/70 dark:border-slate-700"
                  style={{
                    background:
                      'linear-gradient(to right, #FF0000, #FFFF00, #00FF00, #00FFFF, #0000FF, #FF00FF, #FF0000)',
                  }}
                />
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
