import React, { useState, useEffect } from 'react';
import { AlertTriangle, X } from 'lucide-react';

export interface ConfirmModalProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  destructive?: boolean;
  inputLabel?: string;
  inputPlaceholder?: string;
  inputType?: 'text' | 'number';
  defaultInputValue?: string;
  requireInput?: boolean;
  requireKeyword?: string;
  onConfirm: (inputValue: string) => void;
  onCancel: () => void;
}

export const ConfirmModal: React.FC<ConfirmModalProps> = ({
  open,
  title,
  description,
  confirmLabel = 'Confirm',
  destructive = true,
  inputLabel,
  inputPlaceholder,
  inputType = 'text',
  defaultInputValue = '',
  requireInput = false,
  requireKeyword,
  onConfirm,
  onCancel,
}) => {
  const [val, setVal] = useState(defaultInputValue);
  const [keywordVal, setKeywordVal] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      setVal(defaultInputValue);
      setKeywordVal('');
      setError('');
    }
  }, [open, defaultInputValue]);

  if (!open) return null;

  const handleConfirm = (e: React.FormEvent) => {
    e.preventDefault();
    if (requireKeyword && keywordVal.trim() !== requireKeyword) {
      setError(`Please type ${requireKeyword} to confirm.`);
      return;
    }
    if (requireInput && !val.trim()) {
      setError('Please enter a value before confirming.');
      return;
    }
    if (inputType === 'number' && requireInput) {
      const n = Number(val);
      if (!Number.isFinite(n) || n <= 0) {
        setError('Please enter a valid positive number.');
        return;
      }
    }
    onConfirm(val.trim());
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-xs p-3"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-modal-title"
    >
      <div className="w-full max-w-md rounded-2xl bg-[#1F2126] border border-zinc-800 p-5 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <AlertTriangle className="w-5 h-5 text-[#E5173F] shrink-0" />
            <h3 id="confirm-modal-title" className="text-base font-semibold text-zinc-100">
              {title}
            </h3>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Close modal"
            className="min-h-[44px] min-w-[44px] -mr-2 -mt-2 flex items-center justify-center text-zinc-400 hover:text-zinc-100 rounded-xl"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <p className="mt-2 text-sm text-zinc-300 leading-relaxed">{description}</p>

        <form onSubmit={handleConfirm} className="mt-4 space-y-4">
          {inputLabel && (
            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                {inputLabel}
              </label>
              <input
                type={inputType}
                value={val}
                onChange={(e) => {
                  setVal(e.target.value);
                  setError('');
                }}
                placeholder={inputPlaceholder}
                autoFocus
                className="w-full min-h-[48px] px-3.5 rounded-xl bg-[#0B0B0B] border border-zinc-800 text-zinc-100 text-sm focus:outline-none focus:border-[#E5173F]"
              />
            </div>
          )}

          {requireKeyword && (
            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                Type <span className="font-mono font-bold text-[#E5173F]">{requireKeyword}</span> to
                confirm
              </label>
              <input
                type="text"
                value={keywordVal}
                onChange={(e) => {
                  setKeywordVal(e.target.value);
                  setError('');
                }}
                placeholder={requireKeyword}
                aria-label={`Type ${requireKeyword} to confirm`}
                autoFocus={!inputLabel}
                className="w-full min-h-[48px] px-3.5 rounded-xl bg-[#0B0B0B] border border-zinc-800 text-zinc-100 text-sm font-mono focus:outline-none focus:border-[#E5173F]"
              />
            </div>
          )}

          {error && <p className="text-xs text-[#E5173F]">{error}</p>}

          <div className="grid grid-cols-2 gap-3 pt-1">
            <button
              type="button"
              onClick={onCancel}
              className="min-h-[48px] px-4 rounded-xl bg-zinc-800/80 hover:bg-zinc-800 text-zinc-200 font-medium text-sm transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={Boolean(requireKeyword && keywordVal.trim() !== requireKeyword)}
              className={`min-h-[48px] px-4 rounded-xl font-semibold text-sm text-white disabled:opacity-40 transition-colors ${
                destructive
                  ? 'bg-[#E5173F] hover:bg-[#c81235]'
                  : 'bg-emerald-600 hover:bg-emerald-500'
              }`}
            >
              {confirmLabel}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
