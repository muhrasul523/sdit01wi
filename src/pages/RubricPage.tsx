import React, { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Award,
  Check,
  ListChecks,
  Plus,
  RotateCcw,
  Save,
  Trash2,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { DEFAULT_PREDICATE_RULES } from '../data/seedData';
import { AssessmentCategory, PredicateRule, RubricItem } from '../types/bthq';
import { clampScore, hasArabicChars } from '../utils/formatters';
import { OnOffLabelToggle } from '../components/ui/Toggles';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';

type RubricMainTab = 'items' | 'predicates';

const CATEGORY_LABELS: Record<AssessmentCategory, string> = {
  tilawah: '1. Tilawah',
  tahfidz: '2. Tahfidz',
  aspek: "3. Aspek Al-Qur'an",
};

export const RubricPage: React.FC = () => {
  const { db, saveRubricConfig, saveSchoolSettings, showToast } = useApp();
  const [mainTab, setMainTab] = useState<RubricMainTab>('items');
  const [items, setItems] = useState<RubricItem[]>(() => [...db.rubricItems]);
  const [rules, setRules] = useState<PredicateRule[]>(() => [...db.predicateRules]);
  const [maxScoreDraft, setMaxScoreDraft] = useState<number>(() => db.settings.tilawahBenchmark || 95);
  const [kkmDraft, setKkmDraft] = useState<number>(() => db.settings.kkm || 75);
  const [activeCat, setActiveCat] = useState<AssessmentCategory>('aspek');
  const [justSaved, setJustSaved] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<
    | { type: 'item'; id: string; label: string }
    | { type: 'rule'; id: string; label: string }
    | null
  >(null);

  const filteredItems = items
    .filter((r) => r.category === activeCat)
    .sort((a, b) => a.order - b.order);

  const updateItem = (id: string, patch: Partial<RubricItem>) => {
    setItems((prev) => prev.map((it) => (it.id === id ? { ...it, ...patch } : it)));
  };

  const moveItem = (id: string, dir: -1 | 1) => {
    const list = [...filteredItems];
    const idx = list.findIndex((i) => i.id === id);
    const target = idx + dir;
    if (idx < 0 || target < 0 || target >= list.length) return;
    [list[idx], list[target]] = [list[target], list[idx]];
    const reordered = list.map((it, i) => ({ ...it, order: i + 1 }));
    setItems((prev) => prev.map((it) => reordered.find((r) => r.id === it.id) || it));
  };

  const addItem = () => {
    const nextOrder = filteredItems.length + 1;
    const created: RubricItem = {
      id: `rub-${activeCat}-${Date.now()}`,
      category: activeCat,
      code: `${activeCat.toUpperCase()}_${nextOrder}`,
      name: `Item Baru ${nextOrder}`,
      arabicName: '',
      weight: 0,
      order: nextOrder,
      active: true,
      defaultNote: 'Keterangan penilaian baru.',
    };
    setItems((prev) => [...prev, created]);
  };

  const removeItem = (id: string) => {
    setItems((prev) => prev.filter((it) => it.id !== id));
  };

  const updateRule = (id: string, patch: Partial<PredicateRule>) => {
    setRules((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  };

  const addRule = () => {
    setRules((prev) => [
      ...prev,
      {
        id: `pred-${Date.now()}`,
        letter: 'E',
        minScore: 0,
        maxScore: 50,
        label: 'Sangat Perlu Bimbingan',
        arabicLabel: 'Belum Tuntas',
        description: 'Memerlukan pendampingan khusus.',
      },
    ]);
  };

  const removeRule = (id: string) => {
    if (rules.length <= 2) return;
    setRules((prev) => prev.filter((r) => r.id !== id));
  };

  const applyStandard95Preset = () => {
    setMaxScoreDraft(95);
    setKkmDraft(75);
    setRules(DEFAULT_PREDICATE_RULES.map((r) => ({ ...r })));
    showToast('info', 'Standar nilai maksimal 95, KKM 75 & predikat resmi diterapkan. Klik Simpan untuk menyimpan permanen.');
  };

  const handleSave = () => {
    const safeMax = Math.max(50, Math.min(100, Math.round(maxScoreDraft) || 95));
    const safeKkm = Math.max(0, Math.min(safeMax, Math.round(kkmDraft) || 75));
    setMaxScoreDraft(safeMax);
    setKkmDraft(safeKkm);
    void saveRubricConfig(items, rules);
    if (safeMax !== db.settings.tilawahBenchmark || safeKkm !== db.settings.kkm) {
      void saveSchoolSettings({ ...db.settings, tilawahBenchmark: safeMax, kkm: safeKkm });
    }
    setJustSaved(true);
    window.setTimeout(() => setJustSaved(false), 1600);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-0.5">
          <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900 dark:text-sky-50">
            Rubrik &amp; Skala Nilai BTHQ
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-sky-200/80">
            Atur item penilaian, KKM ({kkmDraft}), batas nilai maksimal ({maxScoreDraft}), serta rentang huruf &amp; keterangan rapor. Nilai angka dihitung langsung dari rata-rata tanpa bobot.
          </p>
        </div>

        <button
          type="button"
          onClick={handleSave}
          className="prism-cta inline-flex items-center justify-center gap-2 h-10 rounded-xl px-5 text-xs font-bold text-white cursor-pointer whitespace-nowrap"
        >
          {justSaved ? <Check className="h-4 w-4" /> : <Save className="h-4 w-4" />}
          <span>{justSaved ? 'Tersimpan' : 'Simpan Rubrik & Predikat'}</span>
        </button>
      </div>

      {/* Main 2-Tab Bar */}
      <div className="prism-glass rounded-2xl p-1.5 grid grid-cols-2 gap-1.5 max-w-lg">
        <button
          type="button"
          onClick={() => setMainTab('items')}
          className={`flex items-center justify-center gap-2 h-10 rounded-xl px-3 text-xs font-semibold cursor-pointer whitespace-nowrap ${
            mainTab === 'items'
              ? 'prism-cta text-white shadow-sm'
              : 'text-slate-600 dark:text-sky-200/80 hover:bg-sky-100/70 dark:hover:bg-sky-900/40'
          }`}
        >
          <ListChecks className="h-4 w-4" />
          <span>1. Item Penilaian</span>
        </button>
        <button
          type="button"
          onClick={() => setMainTab('predicates')}
          className={`flex items-center justify-center gap-2 h-10 rounded-xl px-3 text-xs font-semibold cursor-pointer whitespace-nowrap ${
            mainTab === 'predicates'
              ? 'prism-cta text-white shadow-sm'
              : 'text-slate-600 dark:text-sky-200/80 hover:bg-sky-100/70 dark:hover:bg-sky-900/40'
          }`}
        >
          <Award className="h-4 w-4" />
          <span>2. Skala Predikat &amp; KKM</span>
        </button>
      </div>

      {/* TAB 1: DYNAMIC RUBRIC ITEMS */}
      {mainTab === 'items' && (
        <section key="rubric-items" className="prism-glass rounded-2xl p-4 sm:p-6 space-y-4 animate-tab-enter">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-sky-100/80 dark:bg-slate-900/80 border border-sky-200/60 dark:border-cyan-900/50 overflow-x-auto">
              {(['tilawah', 'tahfidz', 'aspek'] as AssessmentCategory[]).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setActiveCat(cat)}
                  className={`px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer ${
                    activeCat === cat
                      ? 'bg-white dark:bg-sky-900/80 text-sky-800 dark:text-cyan-200 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {CATEGORY_LABELS[cat]}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-3">
              <span className="text-xs font-medium text-slate-500 dark:text-sky-300/80">
                Perhitungan: Rata-rata langsung (tanpa bobot)
              </span>
              <button
                type="button"
                onClick={addItem}
                className="inline-flex items-center gap-1.5 h-9 rounded-xl bg-sky-600/15 dark:bg-cyan-500/20 px-3.5 text-xs font-semibold text-sky-800 dark:text-cyan-200 hover:bg-sky-600/25 cursor-pointer whitespace-nowrap"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Tambah Item</span>
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-sky-200/70 dark:border-cyan-900/50 text-xs font-semibold text-slate-500 dark:text-sky-300/80">
                  <th className="py-2.5 pr-3 w-20">Urutan</th>
                  <th className="py-2.5 px-3">Nama Item</th>
                  <th className="py-2.5 px-3 w-36">Teks Arab Rapor</th>
                  <th className="py-2.5 px-3">Keterangan Standar</th>
                  <th className="py-2.5 px-3">Aktif</th>
                  <th className="py-2.5 pl-2 text-right">Hapus</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-sky-100/80 dark:divide-cyan-950/60 text-sm">
                {filteredItems.map((item, idx) => (
                  <tr key={item.id}>
                    <td className="py-3 pr-3 whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <span className="font-score w-5 text-xs font-bold text-slate-500">
                          {idx + 1}
                        </span>
                        <button
                          type="button"
                          onClick={() => moveItem(item.id, -1)}
                          disabled={idx === 0}
                          className="p-1.5 rounded-lg hover:bg-sky-100 dark:hover:bg-slate-800 disabled:opacity-30 cursor-pointer"
                          aria-label="Naikkan urutan"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveItem(item.id, 1)}
                          disabled={idx === filteredItems.length - 1}
                          className="p-1.5 rounded-lg hover:bg-sky-100 dark:hover:bg-slate-800 disabled:opacity-30 cursor-pointer"
                          aria-label="Turunkan urutan"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                    <td className="py-3 px-3">
                      <input
                        type="text"
                        value={item.name}
                        onChange={(e) => updateItem(item.id, { name: e.target.value })}
                        className="w-full min-w-[160px] h-9 rounded-lg border border-sky-200/80 dark:border-cyan-800/50 bg-white/90 dark:bg-slate-950/75 px-3 text-sm font-semibold text-slate-900 dark:text-sky-50"
                      />
                    </td>
                    <td className="py-3 px-3">
                      <input
                        type="text"
                        dir="rtl"
                        value={item.arabicName || ''}
                        onChange={(e) => updateItem(item.id, { arabicName: e.target.value })}
                        placeholder="القراءة"
                        className="font-arabic w-32 h-9 rounded-lg border border-sky-200/80 dark:border-cyan-800/50 bg-white/90 dark:bg-slate-950/75 px-2.5 text-sm font-bold text-slate-900 dark:text-sky-50"
                      />
                    </td>
                    <td className="py-3 px-3">
                      <input
                        type="text"
                        value={item.defaultNote}
                        onChange={(e) => updateItem(item.id, { defaultNote: e.target.value })}
                        className="w-full min-w-[180px] h-9 rounded-lg border border-sky-200/70 dark:border-cyan-900/50 bg-white/80 dark:bg-slate-950/60 px-3 text-xs text-slate-700 dark:text-sky-100"
                      />
                    </td>
                    <td className="py-3 px-3">
                      <OnOffLabelToggle
                        checked={item.active}
                        onChange={(val) => updateItem(item.id, { active: val })}
                        ariaLabel={`Aktifkan item ${item.name}`}
                      />
                    </td>
                    <td className="py-3 pl-2 text-right">
                      <button
                        type="button"
                        onClick={() =>
                          setPendingDelete({ type: 'item', id: item.id, label: item.name })
                        }
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-rose-600 dark:text-rose-400 hover:bg-rose-500/15 cursor-pointer"
                        aria-label={`Hapus ${item.name}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* TAB 2: PREDICATE SCALE & MAX SCORE */}
      {mainTab === 'predicates' && (
        <section key="rubric-predicates" className="prism-glass rounded-2xl p-4 sm:p-6 space-y-4 animate-tab-enter">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-3 border-b border-sky-200/60 dark:border-cyan-900/50 pb-4">
            <div className="space-y-1">
              <h2 className="text-base font-bold text-slate-900 dark:text-sky-50">
                Skala Predikat Huruf &amp; Keterangan Rapor (0–{maxScoreDraft})
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Menentukan batas nilai tertinggi yang boleh diinput guru serta konversi otomatis ke huruf dan keterangan rapor.
              </p>
            </div>

            <div className="flex flex-wrap items-end gap-2.5">
              <div>
                <label
                  htmlFor="rubric-kkm-score"
                  className="block text-[11px] font-semibold text-slate-600 dark:text-sky-200 mb-1"
                >
                  KKM (Ketuntasan)
                </label>
                <input
                  id="rubric-kkm-score"
                  type="number"
                  min={0}
                  max={maxScoreDraft}
                  value={kkmDraft}
                  onChange={(e) => setKkmDraft(clampScore(e.target.value, maxScoreDraft))}
                  className="font-score w-24 h-9 rounded-xl border border-amber-300/80 dark:border-amber-700/60 bg-white/95 dark:bg-slate-950/80 px-3 text-right text-sm font-bold text-amber-700 dark:text-amber-300"
                />
              </div>

              <div>
                <label
                  htmlFor="rubric-max-score"
                  className="block text-[11px] font-semibold text-slate-600 dark:text-sky-200 mb-1"
                >
                  Nilai Tertinggi (Maks)
                </label>
                <input
                  id="rubric-max-score"
                  type="number"
                  min={50}
                  max={100}
                  value={maxScoreDraft}
                  onChange={(e) => setMaxScoreDraft(clampScore(e.target.value, 100))}
                  className="font-score w-24 h-9 rounded-xl border border-sky-300/80 dark:border-cyan-700/60 bg-white/95 dark:bg-slate-950/80 px-3 text-right text-sm font-bold text-sky-800 dark:text-cyan-300"
                />
              </div>

              <button
                type="button"
                onClick={applyStandard95Preset}
                className="inline-flex items-center gap-1.5 h-9 rounded-xl border border-teal-300/80 dark:border-teal-700/60 bg-teal-50/90 dark:bg-teal-950/50 px-3 text-xs font-semibold text-teal-800 dark:text-teal-200 hover:bg-teal-100 cursor-pointer whitespace-nowrap"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Terapkan Standar Maks 95</span>
              </button>

              <button
                type="button"
                onClick={addRule}
                className="inline-flex items-center gap-1.5 h-9 rounded-xl bg-sky-600/15 dark:bg-cyan-500/20 px-3.5 text-xs font-semibold text-sky-800 dark:text-cyan-200 hover:bg-sky-600/25 cursor-pointer whitespace-nowrap"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Tambah Predikat</span>
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-sky-200/70 dark:border-cyan-900/50 text-xs font-semibold text-slate-500 dark:text-sky-300/80">
                  <th className="py-2.5 pr-3 w-20">Huruf</th>
                  <th className="py-2.5 px-2 w-24">Min</th>
                  <th className="py-2.5 px-2 w-24">Maks</th>
                  <th className="py-2.5 px-3 w-40">Keterangan Rapor (Arab/Teks)</th>
                  <th className="py-2.5 px-3">Label Indonesia</th>
                  <th className="py-2.5 pl-2 text-right">Hapus</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-sky-100/80 dark:divide-cyan-950/60 text-sm">
                {rules.map((rule) => {
                  const isArabic = hasArabicChars(rule.arabicLabel);
                  return (
                    <tr key={rule.id}>
                      <td className="py-3 pr-3">
                        <input
                          type="text"
                          maxLength={3}
                          value={rule.letter}
                          onChange={(e) =>
                            updateRule(rule.id, { letter: e.target.value.toUpperCase() })
                          }
                          className="font-score w-16 h-9 rounded-lg border border-sky-200/80 dark:border-cyan-800/50 bg-white/90 dark:bg-slate-950/75 px-2.5 text-center font-bold text-sky-800 dark:text-cyan-300"
                        />
                      </td>
                      <td className="py-3 px-2">
                        <input
                          type="number"
                          min={0}
                          max={100}
                          value={rule.minScore}
                          onChange={(e) =>
                            updateRule(rule.id, { minScore: clampScore(e.target.value, 100) })
                          }
                          className="font-score w-20 h-9 rounded-lg border border-sky-200/80 dark:border-cyan-800/50 bg-white/90 dark:bg-slate-950/75 px-2.5 text-right font-semibold text-slate-900 dark:text-sky-50"
                        />
                      </td>
                      <td className="py-3 px-2">
                        <input
                          type="number"
                          min={0}
                          max={100}
                          value={rule.maxScore}
                          onChange={(e) =>
                            updateRule(rule.id, { maxScore: clampScore(e.target.value, 100) })
                          }
                          className="font-score w-20 h-9 rounded-lg border border-sky-200/80 dark:border-cyan-800/50 bg-white/90 dark:bg-slate-950/75 px-2.5 text-right font-semibold text-slate-900 dark:text-sky-50"
                        />
                      </td>
                      <td className="py-3 px-3">
                        <input
                          type="text"
                          dir={isArabic ? 'rtl' : 'ltr'}
                          value={rule.arabicLabel || ''}
                          onChange={(e) => updateRule(rule.id, { arabicLabel: e.target.value })}
                          placeholder="ممتاز / Belum Tuntas"
                          className={`w-36 h-9 rounded-lg border border-sky-200/80 dark:border-cyan-800/50 bg-white/90 dark:bg-slate-950/75 px-2.5 font-bold text-slate-900 dark:text-sky-50 ${
                            isArabic ? 'font-arabic text-sm' : 'text-xs'
                          }`}
                        />
                      </td>
                      <td className="py-3 px-3">
                        <input
                          type="text"
                          value={rule.label}
                          onChange={(e) => updateRule(rule.id, { label: e.target.value })}
                          className="w-full min-w-[180px] h-9 rounded-lg border border-sky-200/80 dark:border-cyan-800/50 bg-white/90 dark:bg-slate-950/75 px-3 text-xs font-semibold text-slate-900 dark:text-sky-50"
                        />
                      </td>
                      <td className="py-3 pl-2 text-right">
                        <button
                          type="button"
                          onClick={() =>
                            setPendingDelete({
                              type: 'rule',
                              id: rule.id,
                              label: `Predikat ${rule.letter} (${rule.minScore}–${rule.maxScore})`,
                            })
                          }
                          disabled={rules.length <= 2}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-rose-600 dark:text-rose-400 hover:bg-rose-500/15 disabled:opacity-30 cursor-pointer"
                          aria-label={`Hapus predikat ${rule.letter}`}
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <ConfirmDialog
        open={pendingDelete !== null}
        title={
          pendingDelete?.type === 'item'
            ? `Hapus item penilaian "${pendingDelete.label}"?`
            : `Hapus ${pendingDelete?.label || 'predikat'}?`
        }
        message="Item ini akan dihapus dari daftar rubrik. Jangan lupa klik Simpan Rubrik & Predikat agar perubahan tersimpan."
        confirmLabel="Ya, Hapus"
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => {
          if (!pendingDelete) return;
          if (pendingDelete.type === 'item') {
            removeItem(pendingDelete.id);
          } else {
            removeRule(pendingDelete.id);
          }
          setPendingDelete(null);
        }}
      />
    </div>
  );
};
