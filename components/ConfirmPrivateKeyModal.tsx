'use client';

import React, { useState, useEffect, useRef } from 'react';
import { Lock, X, Eye, EyeOff, AlertTriangle, ShieldCheck } from 'lucide-react';
import { verifyPrivateKeyApi } from '@/lib/api';
import { soundManager } from '@/lib/audio';

interface ConfirmPrivateKeyModalProps {
  isOpen: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  isDanger?: boolean;
  onClose: () => void;
  onConfirm: (privateKey: string) => Promise<void> | void;
}

export function ConfirmPrivateKeyModal({
  isOpen,
  title,
  description,
  confirmLabel = 'Xác nhận thực hiện',
  isDanger = true,
  onClose,
  onConfirm,
}: ConfirmPrivateKeyModalProps) {
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      setPassword('');
      setShowPassword(false);
      setError(null);
      setIsSubmitting(false);
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!password || isSubmitting) return;

    setError(null);
    setIsSubmitting(true);
    try {
      await verifyPrivateKeyApi(password);
      await onConfirm(password);
      onClose();
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : 'Mật khẩu xác nhận không khớp với PRIVATE_KEY.';
      setError(message);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-pop-in"
      onClick={() => {
        if (!isSubmitting) onClose();
      }}
    >
      <div
        className="relative w-full max-w-md bg-[var(--color-surface)] border border-[var(--color-border)] rounded-3xl shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-[var(--color-border)] flex items-center justify-between bg-[var(--color-surface-subtle)]">
          <div className="flex items-center gap-2.5">
            <div
              className={`w-9 h-9 rounded-2xl flex items-center justify-center text-white shrink-0 ${
                isDanger ? 'bg-rose-500' : 'bg-[var(--color-primary)]'
              }`}
            >
              {isDanger ? <AlertTriangle className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
            </div>
            <div>
              <h3 className="text-sm font-black text-[var(--color-text-primary)]">{title}</h3>
              <p className="text-[11px] text-[var(--color-text-muted)]">
                Yêu cầu xác thực PRIVATE_KEY
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={isSubmitting}
            onClick={() => {
              soundManager.playClick();
              onClose();
            }}
            className="w-8 h-8 rounded-full bg-[var(--color-surface)] border border-[var(--color-border)] text-stone-400 hover:text-[var(--color-text-primary)] flex items-center justify-center disabled:opacity-50"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <p className="text-xs text-[var(--color-text-secondary)] leading-relaxed">
            {description}
          </p>

          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-[var(--color-text-primary)]">
              Nhập mật khẩu xác nhận (PRIVATE_KEY)
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                ref={inputRef}
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (error) setError(null);
                }}
                placeholder="Nhập PRIVATE_KEY để tiếp tục..."
                autoComplete="off"
                className="w-full pl-10 pr-10 py-2.5 rounded-xl bg-[var(--color-surface)] border border-[var(--color-border)] text-xs font-semibold text-[var(--color-text-primary)] focus:outline-none focus:border-[var(--color-primary)] focus:ring-2 focus:ring-[var(--color-primary-light)]"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-stone-400 hover:text-[var(--color-text-primary)]"
                tabIndex={-1}
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>

            {error && (
              <p className="text-xs font-bold text-rose-500 bg-rose-500/10 border border-rose-500/20 rounded-xl px-3 py-2">
                {error}
              </p>
            )}
          </div>

          <div className="pt-2 flex items-center justify-end gap-2">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={() => {
                soundManager.playClick();
                onClose();
              }}
              className="px-4 py-2 rounded-xl border border-[var(--color-border)] text-xs font-bold text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-subtle)] disabled:opacity-50"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={!password || isSubmitting}
              className={`px-4 py-2 rounded-xl text-xs font-black text-white flex items-center gap-1.5 shadow-md transition-all disabled:opacity-40 disabled:cursor-not-allowed ${
                isDanger
                  ? 'bg-rose-500 hover:bg-rose-600 shadow-rose-500/25'
                  : 'btn-primary'
              }`}
            >
              <ShieldCheck className="w-4 h-4" />
              <span>{isSubmitting ? 'Đang xác thực...' : confirmLabel}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
