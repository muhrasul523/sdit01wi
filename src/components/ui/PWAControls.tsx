import React, { useState } from 'react';
import { Download, Share, Smartphone, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../../hooks/usePWA';

export const PWAInstallButton: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className={`inline-flex items-center justify-center gap-2 rounded-xl border border-sky-300/80 dark:border-cyan-700/60 bg-sky-50/90 dark:bg-sky-950/60 text-sky-800 dark:text-cyan-200 hover:bg-sky-100 dark:hover:bg-sky-900/70 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
          compact ? 'px-3 py-2 text-xs font-semibold' : 'w-full px-4 py-2.5 text-sm font-semibold'
        }`}
      >
        <Download className="h-4 w-4 shrink-0" />
        <span>Pasang Aplikasi</span>
      </button>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setShowGuide(true)}
        className={`inline-flex items-center justify-center gap-2 rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-white/70 dark:bg-slate-900/60 text-slate-700 dark:text-sky-200 hover:bg-sky-50 dark:hover:bg-slate-800/80 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
          compact ? 'px-3 py-2 text-xs font-medium' : 'w-full px-4 py-2.5 text-xs font-semibold'
        }`}
      >
        <Smartphone className="h-4 w-4 shrink-0 text-sky-600 dark:text-cyan-400" />
        <span>{isIOS ? 'Pasang di iPhone' : 'Pasang di Layar Utama'}</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Panduan Pemasangan Aplikasi"
        >
          <div className="prism-glass w-full max-w-sm rounded-2xl p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-sky-50">
                  Pasang BTHQ Smart Grade
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                  Akses cepat langsung dari layar utama HP atau laptop Anda.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-200/60 dark:hover:bg-slate-800 cursor-pointer"
                aria-label="Tutup panduan"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {isIOS ? (
              <ol className="space-y-2.5 text-sm text-slate-700 dark:text-sky-100 list-decimal pl-5">
                <li>
                  Ketuk tombol{' '}
                  <strong className="inline-flex items-center gap-1">
                    <Share className="h-3.5 w-3.5" /> Bagikan
                  </strong>{' '}
                  di bagian bawah layar Safari.
                </li>
                <li>
                  Pilih <strong>Tambahkan ke Layar Utama</strong>.
                </li>
                <li>
                  Ketuk <strong>Tambah</strong> di pojok kanan atas.
                </li>
              </ol>
            ) : (
              <ol className="space-y-2.5 text-sm text-slate-700 dark:text-sky-100 list-decimal pl-5">
                <li>Buka menu titik tiga di pojok kanan atas browser HP/laptop Anda.</li>
                <li>
                  Pilih <strong>Tambahkan ke Layar Utama</strong> atau <strong>Pasang Aplikasi</strong>.
                </li>
                <li>Ikon BTHQ Smart Grade akan muncul di layar utama Anda.</li>
              </ol>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="prism-cta w-full rounded-xl py-2.5 text-sm font-semibold text-white cursor-pointer"
            >
              Mengerti
            </button>
          </div>
        </div>
      )}
    </>
  );
};

export const OfflineBanner: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      className="no-print fixed bottom-20 md:bottom-5 left-4 z-50 inline-flex items-center gap-2 rounded-xl bg-amber-600 px-3.5 py-2 text-xs font-semibold text-white shadow-lg"
    >
      <WifiOff className="h-3.5 w-3.5 shrink-0" />
      <span>Tidak ada koneksi internet — data sementara tetap tersimpan di perangkat</span>
    </div>
  );
};
