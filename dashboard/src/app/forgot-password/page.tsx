'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { ChiyaLogo } from '@/components/ChiyaLogo';
import { api } from '@/services/api';

export default function ForgotPasswordPage() {
  const [step, setStep] = useState<'request' | 'reset'>('request');
  const [email, setEmail] = useState('');
  const [token, setToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setMessage(null);
    setLoading(true);
    try {
      await api.post('/auth/forgot-password', { email: email.trim() });
      setMessage('If an account exists, reset instructions have been sent. Enter your token below.');
      setStep('reset');
    } catch {
      setErrorMsg('Could not send reset instructions. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setMessage(null);
    setLoading(true);
    try {
      await api.post('/auth/reset-password', {
        token: token.trim(),
        newPassword,
        email: email.trim() || undefined,
      });
      setMessage('Password reset successful. You can now sign in.');
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error
          ?.message || 'Invalid or expired reset token.';
      setErrorMsg(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="w-full max-w-md rounded-xl border border-border bg-surface p-8">
        <div className="mb-6">
          <div className="inline-flex items-center gap-3">
            <ChiyaLogo size={48} />
            <span className="font-display text-2xl font-semibold text-dark">Chiya Puff</span>
          </div>
          <p className="mt-2 text-sm text-secondary">
            {step === 'request'
              ? 'Reset your account password.'
              : 'Enter the reset token and your new password.'}
          </p>
        </div>

        {message && (
          <div className="mb-4 rounded-lg border border-success/30 bg-success/10 px-4 py-3 text-sm text-success">
            {message}
          </div>
        )}
        {errorMsg && (
          <div className="mb-4 rounded-lg border border-error/30 bg-error/10 px-4 py-3 text-sm text-error">
            {errorMsg}
          </div>
        )}

        {step === 'request' ? (
          <form onSubmit={handleRequest} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-sm font-medium text-dark">Email</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@chiyaguff.com"
                className="w-full rounded-lg border border-border bg-background px-3.5 py-2.5 text-sm text-dark outline-none focus:border-dark"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-white hover:opacity-95 disabled:opacity-50"
            >
              {loading ? 'Sending...' : 'Send reset instructions'}
            </button>
          </form>
        ) : (
          <form onSubmit={handleReset} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-sm font-medium text-dark">Reset Token</label>
              <input
                type="text"
                required
                value={token}
                onChange={(e) => setToken(e.target.value)}
                placeholder="Paste reset token"
                className="w-full rounded-lg border border-border bg-background px-3.5 py-2.5 text-sm text-dark outline-none focus:border-dark"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-medium text-dark">
                New Password (8+ chars)
              </label>
              <input
                type="password"
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full rounded-lg border border-border bg-background px-3.5 py-2.5 text-sm text-dark outline-none focus:border-dark"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-white hover:opacity-95 disabled:opacity-50"
            >
              {loading ? 'Updating...' : 'Reset password'}
            </button>
          </form>
        )}

        <div className="mt-5 flex items-center justify-between text-xs">
          <Link href="/login" className="font-medium text-secondary hover:text-dark">
            Back to Sign in
          </Link>
          {step === 'request' ? (
            <button
              type="button"
              onClick={() => setStep('reset')}
              className="font-medium text-primary hover:underline"
            >
              Already have a token?
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setStep('request')}
              className="font-medium text-primary hover:underline"
            >
              Resend token
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
