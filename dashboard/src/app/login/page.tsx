'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { yupResolver } from '@hookform/resolvers/yup';
import * as yup from 'yup';
import { Eye, EyeOff } from 'lucide-react';
import { api } from '@/services/api';
import { ChiyaLogo } from '@/components/ChiyaLogo';

const schema = yup.object({
  email: yup.string().email('Enter a valid email').required('Email is required'),
  password: yup.string().required('Password is required'),
});

type FormData = yup.InferType<typeof schema>;

export default function AdminLoginPage() {
  const router = useRouter();
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormData>({ resolver: yupResolver(schema) });

  const onSubmit = async (data: FormData) => {
    setErrorMsg(null);
    try {
      const res = await api.post('/auth/login', data);
      const { user } = res.data.data;
      if (!['MODERATOR', 'ADMIN', 'SUPER_ADMIN'].includes(user.role)) {
        await api.post('/auth/logout').catch(() => {});
        setErrorMsg('Access restricted to authorized Chiya Guff operators.');
        return;
      }
      router.push('/');
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error
          ?.message || 'Sign in failed. Check your credentials.';
      setErrorMsg(msg);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4 py-10">
      <div className="w-full max-w-md rounded-2xl border border-border bg-surface p-8 shadow-sm">
        <div className="mb-7 text-center">
          <div className="mx-auto mb-4 inline-flex rounded-2xl border border-border bg-background p-2">
            <ChiyaLogo size={52} />
          </div>
          <p className="text-[11px] font-bold uppercase tracking-widest text-accent">
            Welcome Back
          </p>
          <h1 className="mt-1 font-display text-3xl font-semibold text-dark">Chiya Puff</h1>
          <p className="mt-1.5 text-sm text-secondary">
            Sign in to the Chiya Puff operations &amp; moderation workspace.
          </p>
        </div>

        {errorMsg && (
          <div className="mb-5 rounded-xl border border-error/30 bg-error/10 px-4 py-3 text-sm text-error">
            {errorMsg}
          </div>
        )}

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-sm font-medium text-dark">Email address</label>
            <input
              type="email"
              {...register('email')}
              placeholder="you@chiyaguff.com"
              className="w-full rounded-xl border border-border bg-background px-3.5 py-2.5 text-sm text-dark outline-none transition-colors focus:border-primary focus:bg-surface"
            />
            {errors.email && (
              <p className="mt-1 text-xs text-error">{errors.email.message}</p>
            )}
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label className="block text-sm font-medium text-dark">Password</label>
              <Link
                href="/forgot-password"
                className="text-xs font-semibold text-accent hover:underline"
              >
                Forgot password?
              </Link>
            </div>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                {...register('password')}
                placeholder="Enter your password"
                className="w-full rounded-xl border border-border bg-background px-3.5 py-2.5 pr-10 text-sm text-dark outline-none transition-colors focus:border-primary focus:bg-surface"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-secondary hover:text-dark"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            {errors.password && (
              <p className="mt-1 text-xs text-error">{errors.password.message}</p>
            )}
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="mt-2 w-full rounded-xl bg-primary px-4 py-3 text-sm font-semibold text-white transition-opacity hover:opacity-95 disabled:opacity-50"
          >
            {isSubmitting ? 'Signing in...' : 'Sign in'}
          </button>
        </form>
      </div>
    </div>
  );
}
