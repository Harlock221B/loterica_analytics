'use client';

import { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import {
  Check,
  Copy,
  Download,
  Link2,
  Printer,
  QrCode,
  Upload,
  X,
} from 'lucide-react';
import { encodeBolaoToHash, type BackupPayload } from '@/lib/shareCodec';
import { formatWhatsAppShareText } from '@/lib/storage';
import type { GeneratedBolao, Participant, PixConfig } from '@/lib/types';

interface ShareAndPrintBarProps {
  activeBolao: GeneratedBolao | null;
  participants: Participant[];
  pixConfig?: PixConfig;
  compact?: boolean;
  onExportBackup?: () => string;
  onImportBackup?: (rawJson: string) => { ok: boolean; message: string };
}

export function ShareAndPrintBar({
  activeBolao,
  participants,
  pixConfig,
  compact = false,
  onExportBackup,
  onImportBackup,
}: ShareAndPrintBarProps) {
  const [copiedWa, setCopiedWa] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [shareUrl, setShareUrl] = useState<string>('');
  const [backupFeedback, setBackupFeedback] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!modalOpen || !activeBolao || typeof window === 'undefined') {
      setQrDataUrl(null);
      setShareUrl('');
      return;
    }

    const hash = encodeBolaoToHash(activeBolao, pixConfig?.key);
    const fullUrl = `${window.location.origin}${window.location.pathname}${hash}`;
    setShareUrl(fullUrl);

    let active = true;
    QRCode.toDataURL(fullUrl, {
      width: 240,
      margin: 1,
      errorCorrectionLevel: 'M',
      color: { dark: '#0f172a', light: '#ffffff' },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl(null);
      });

    return () => {
      active = false;
    };
  }, [modalOpen, activeBolao, pixConfig?.key]);

  const copyText = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
    }
  };

  const handleCopyWhatsApp = async () => {
    if (!activeBolao) return;
    const text = formatWhatsAppShareText(activeBolao, participants, pixConfig);
    await copyText(text);
    setCopiedWa(true);
    setTimeout(() => setCopiedWa(false), 2600);
  };

  const handleCopyLink = async () => {
    if (!shareUrl) return;
    await copyText(shareUrl);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2600);
  };

  const handlePrint = () => {
    if (!activeBolao) return;
    window.print();
  };

  const handleExport = () => {
    if (!onExportBackup) return;
    const json = onExportBackup();
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const dateSlug = new Date().toISOString().slice(0, 10);
    a.href = url;
    a.download = `megabolao-backup-${dateSlug}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setBackupFeedback({ ok: true, message: 'Backup exportado com sucesso!' });
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !onImportBackup) return;
    try {
      const text = await file.text();
      const result = onImportBackup(text);
      setBackupFeedback(result);
    } catch {
      setBackupFeedback({ ok: false, message: 'Erro ao ler o arquivo selecionado.' });
    } finally {
      e.target.value = '';
    }
  };

  const disabled = !activeBolao;
  void (null as unknown as BackupPayload);

  return (
    <>
      <div className="no-print flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={disabled}
          onClick={handleCopyWhatsApp}
          className={`inline-flex items-center gap-1.5 rounded-xl border font-semibold transition-all ${
            compact ? 'px-3 py-1.5 text-xs' : 'px-3.5 py-2 text-xs sm:text-sm'
          } ${
            disabled
              ? 'cursor-not-allowed border-slate-200 bg-slate-100 text-slate-400 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-500'
              : copiedWa
              ? 'border-emerald-500 bg-emerald-600 text-white shadow-sm'
              : 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:border-emerald-400 hover:bg-emerald-100 dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-200 dark:hover:bg-emerald-500/25'
          }`}
        >
          {copiedWa ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
          {copiedWa ? 'Copiado!' : 'WhatsApp'}
        </button>

        <button
          type="button"
          onClick={() => {
            setBackupFeedback(null);
            setModalOpen(true);
          }}
          className={`inline-flex items-center gap-1.5 rounded-xl border font-semibold transition-all ${
            compact ? 'px-3 py-1.5 text-xs' : 'px-3.5 py-2 text-xs sm:text-sm'
          } border-sky-200 bg-sky-50 text-sky-800 hover:border-sky-400 hover:bg-sky-100 dark:border-sky-500/40 dark:bg-sky-500/15 dark:text-sky-200 dark:hover:bg-sky-500/25`}
          title="Abrir QR Code, link compartilhável ou backup JSON"
        >
          <QrCode className="h-3.5 w-3.5" />
          Link / QR
        </button>

        <button
          type="button"
          disabled={disabled}
          onClick={handlePrint}
          className={`inline-flex items-center gap-1.5 rounded-xl border font-semibold transition-all ${
            compact ? 'px-3 py-1.5 text-xs' : 'px-3.5 py-2 text-xs sm:text-sm'
          } ${
            disabled
              ? 'cursor-not-allowed border-slate-200 bg-slate-100 text-slate-400 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-500'
              : 'border-amber-300 bg-amber-50 text-amber-900 hover:border-amber-400 hover:bg-amber-100 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-200 dark:hover:bg-amber-500/25'
          }`}
        >
          <Printer className="h-3.5 w-3.5" />
          Imprimir / PDF
        </button>
      </div>

      {modalOpen && (
        <div
          className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm"
          onClick={() => setModalOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-700 dark:bg-slate-800"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <QrCode className="h-5 w-5 text-sky-600 dark:text-sky-400" />
                <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                  Levar para o Celular &amp; Backup
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-700 dark:hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {activeBolao ? (
              <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4 text-center dark:border-slate-700 dark:bg-slate-900">
                <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Escaneie com o celular para abrir{' '}
                  <strong className="text-slate-900 dark:text-amber-300">
                    {activeBolao.name}
                  </strong>{' '}
                  na fila da lotérica (sem login):
                </p>

                {qrDataUrl ? (
                  <div className="mx-auto inline-flex rounded-xl border border-slate-200 bg-white p-2 shadow-sm">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={qrDataUrl}
                      alt="QR Code do Bolão"
                      className="h-44 w-44"
                    />
                  </div>
                ) : (
                  <div className="mx-auto flex h-44 w-44 items-center justify-center rounded-xl border border-dashed border-slate-300 text-xs text-slate-400">
                    Gerando QR Code...
                  </div>
                )}

                <div className="flex gap-2">
                  <input
                    type="text"
                    readOnly
                    value={shareUrl}
                    className="flex-1 truncate rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-[10px] text-slate-600 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-300"
                  />
                  <button
                    type="button"
                    onClick={handleCopyLink}
                    className={`inline-flex shrink-0 items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                      copiedLink
                        ? 'bg-emerald-600 text-white'
                        : 'bg-sky-600 text-white hover:bg-sky-500'
                    }`}
                  >
                    {copiedLink ? <Check className="h-3.5 w-3.5" /> : <Link2 className="h-3.5 w-3.5" />}
                    {copiedLink ? 'Copiado!' : 'Copiar Link'}
                  </button>
                </div>
                <p className="text-[10px] text-slate-500 dark:text-slate-400">
                  Os jogos ficam codificados no próprio link (`#bolao=...`). Funciona 100%
                  privado no navegador.
                </p>
              </div>
            ) : (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-center text-xs text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400">
                Gere ou selecione um bolão para gerar um QR Code / Link compartilhável.
              </div>
            )}

            {(onExportBackup || onImportBackup) && (
              <div className="mt-4 space-y-2.5 border-t border-slate-200 pt-4 dark:border-slate-700">
                <div className="text-xs font-bold text-slate-800 dark:text-slate-100">
                  Backup Completo (.json)
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Salva ou restaura todos os bolões, participantes, pagamentos, marcações
                  e chave Pix.
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {onExportBackup && (
                    <button
                      type="button"
                      onClick={handleExport}
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-800 transition hover:bg-emerald-100 dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-200"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Exportar JSON
                    </button>
                  )}
                  {onImportBackup && (
                    <>
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-700 transition hover:bg-slate-50 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200"
                      >
                        <Upload className="h-3.5 w-3.5" />
                        Importar JSON
                      </button>
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept=".json,application/json"
                        onChange={handleImportFile}
                        className="hidden"
                      />
                    </>
                  )}
                </div>
                {backupFeedback && (
                  <div
                    className={`rounded-lg px-3 py-2 text-xs font-medium ${
                      backupFeedback.ok
                        ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-200'
                        : 'bg-red-50 text-red-800 dark:bg-red-500/15 dark:text-red-200'
                    }`}
                  >
                    {backupFeedback.message}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
