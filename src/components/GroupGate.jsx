import { useState } from 'react';
import {
  Lock,
  ArrowRight,
  AlertCircle,
  Loader2,
  Eye,
  EyeOff,
} from 'lucide-react';
import { supabase, isSupabaseConfigured } from '../lib/supabase';

export function normalizeGroupCode(raw) {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]/g, '');
}

function mapAuthError(message, code) {
  if (!message) return 'No se pudo completar la operación.';
  if (message.includes('GROUP_EXISTS')) {
    return `El grupo #${code} ya existe. Elige otro código o usa "Unirse a uno".`;
  }
  if (message.includes('INVALID_CREDENTIALS')) {
    return 'Código de grupo o PIN incorrectos.';
  }
  if (message.includes('INVALID_PIN')) {
    return 'El PIN debe tener entre 4 y 6 números.';
  }
  if (message.includes('INVALID_CODE')) {
    return 'El código debe tener entre 2 y 20 caracteres (letras, números, -, _ o .).';
  }
  return `Error al conectar con Supabase: ${message}`;
}

export default function GroupGate({ initialCode = '', onAuthenticated }) {
  const [mode, setMode] = useState('join'); // 'join' | 'create'
  const [inputCode, setInputCode] = useState(initialCode);
  const [pin, setPin] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!isSupabaseConfigured || !supabase) {
      setError('Falta configurar Supabase en las variables de entorno.');
      return;
    }

    const normalized = normalizeGroupCode(inputCode);
    const trimmedPin = pin.trim();

    if (!/^[a-z0-9._-]{2,20}$/.test(normalized)) {
      setError(
        'El código debe tener entre 2 y 20 caracteres (letras, números, -, _ o .).'
      );
      return;
    }

    if (!/^\d{4,6}$/.test(trimmedPin)) {
      setError('El PIN debe tener entre 4 y 6 números.');
      return;
    }

    setError('');
    setSubmitting(true);

    const rpcName = mode === 'create' ? 'create_group' : 'verify_group_access';
    const { error: rpcError } = await supabase.rpc(rpcName, {
      p_code: normalized,
      p_pin: trimmedPin,
    });

    setSubmitting(false);

    if (rpcError) {
      setError(mapAuthError(rpcError.message, normalized));
      return;
    }

    onAuthenticated({ code: normalized, pin: trimmedPin });
  };

  return (
    <div className="flex flex-1 flex-col justify-center py-6">
      <div className="rounded-3xl border border-zinc-800 bg-zinc-900/80 p-6 shadow-2xl">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-fuchsia-500/15 text-fuchsia-400">
          <Lock className="h-7 w-7" />
        </div>

        <h2 className="text-center text-xl font-extrabold tracking-tight text-white">
          Acceso a tu grupo
        </h2>

        {/* Selector Unirse / Crear */}
        <div className="mt-5 grid grid-cols-2 gap-1.5 rounded-2xl bg-zinc-950 p-1 ring-1 ring-zinc-800">
          <button
            type="button"
            onClick={() => {
              setMode('join');
              setError('');
            }}
            className={`rounded-xl py-2 text-xs font-semibold transition ${
              mode === 'join'
                ? 'bg-zinc-800 text-white'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            Unirse a uno
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('create');
              setError('');
            }}
            className={`rounded-xl py-2 text-xs font-semibold transition ${
              mode === 'create'
                ? 'bg-zinc-800 text-white'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            Crear nuevo
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
          <div>
            <label
              htmlFor="group-code"
              className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-zinc-400"
            >
              {mode === 'join'
                ? 'Código del grupo'
                : 'Código fijo para el nuevo grupo'}
            </label>
            <input
              id="group-code"
              type="text"
              maxLength={20}
              value={inputCode}
              onChange={(e) => {
                setInputCode(normalizeGroupCode(e.target.value));
                if (error) setError('');
              }}
              disabled={submitting}
              placeholder={
                mode === 'join' ? 'Ej: mi-grupo' : 'Ej: mi-grupo'
              }
              autoCapitalize="none"
              autoCorrect="off"
              className="w-full rounded-2xl border border-zinc-800 bg-zinc-950 px-4 py-3.5 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-fuchsia-500 focus:outline-none focus:ring-2 focus:ring-fuchsia-500/20 disabled:opacity-60"
            />
          </div>

          <div>
            <label
              htmlFor="group-pin"
              className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-zinc-400"
            >
              {mode === 'join' ? 'PIN del grupo' : 'Elige un PIN (4 a 6 números)'}
            </label>
            <div className="relative">
              <input
                id="group-pin"
                type={showPin ? 'text' : 'password'}
                inputMode="numeric"
                pattern="[0-9]*"
                maxLength={6}
                value={pin}
                onChange={(e) => {
                  setPin(e.target.value.replace(/\D/g, ''));
                  if (error) setError('');
                }}
                disabled={submitting}
                autoComplete={mode === 'create' ? 'new-password' : 'current-password'}
                className="w-full rounded-2xl border border-zinc-800 bg-zinc-950 py-3.5 pl-4 pr-11 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-fuchsia-500 focus:outline-none focus:ring-2 focus:ring-fuchsia-500/20 disabled:opacity-60"
              />
              <button
                type="button"
                onClick={() => setShowPin((v) => !v)}
                aria-label={showPin ? 'Ocultar PIN' : 'Mostrar PIN'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-zinc-400 transition hover:text-zinc-200"
              >
                {showPin ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </button>
            </div>
          </div>

          {error && (
            <p className="flex items-start gap-1.5 text-xs font-medium text-rose-400">
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{error}</span>
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-fuchsia-600 to-rose-600 px-5 py-3.5 text-sm font-bold text-white shadow-lg shadow-fuchsia-950/50 transition hover:brightness-110 active:scale-[0.98] disabled:opacity-60"
          >
            {submitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>
                  {mode === 'join' ? 'Verificando...' : 'Creando grupo...'}
                </span>
              </>
            ) : (
              <>
                <span>
                  {mode === 'join' ? 'Entrar al grupo' : 'Crear y entrar'}
                </span>
                <ArrowRight className="h-4 w-4" />
              </>
            )}
          </button>
        </form>
      </div>
    </div>
  );
}
