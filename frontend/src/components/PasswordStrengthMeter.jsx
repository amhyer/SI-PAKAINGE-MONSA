import { CheckCircle2, Circle, Shield } from 'lucide-react';
import { MIN_PASSWORD_LENGTH, evaluatePasswordStrength } from '../utils/passwordStrength';

const BAR_COLORS = {
  empty: 'bg-slate-200',
  weak: 'bg-rose-500',
  fair: 'bg-amber-500',
  good: 'bg-cyan-600',
  strong: 'bg-emerald-500',
};

const BADGE_CLASSES = {
  empty: 'bg-slate-100 text-slate-600 border-slate-200',
  weak: 'bg-rose-50 text-rose-700 border-rose-200',
  fair: 'bg-amber-50 text-amber-800 border-amber-200',
  good: 'bg-cyan-50 text-cyan-800 border-cyan-200',
  strong: 'bg-emerald-50 text-emerald-700 border-emerald-200',
};

const ICON_COLORS = {
  empty: 'text-slate-400',
  weak: 'text-rose-600',
  fair: 'text-amber-600',
  good: 'text-cyan-700',
  strong: 'text-emerald-600',
};

export default function PasswordStrengthMeter({ password = '', testIdPrefix = 'pw' }) {
  const strength = evaluatePasswordStrength(password);
  const activeBarClass = BAR_COLORS[strength.level] || BAR_COLORS.empty;
  const badgeClass = BADGE_CLASSES[strength.level] || BADGE_CLASSES.empty;
  const shieldColor = ICON_COLORS[strength.level] || ICON_COLORS.empty;

  const rules = [
    {
      id: 'length',
      label: `Minimal ${MIN_PASSWORD_LENGTH} karakter`,
      met: strength.hasMinLength,
    },
    {
      id: 'digit',
      label: 'Mengandung minimal 1 angka (0–9)',
      met: strength.hasDigit,
    },
    {
      id: 'special',
      label: 'Mengandung minimal 1 karakter khusus (!@#$%^&*)',
      met: strength.hasSpecialChar,
    },
    {
      id: 'mixed',
      label: 'Kombinasi huruf besar & kecil (nilai tambah)',
      met: strength.hasMixedCase,
    },
  ];

  return (
    <div
      data-testid={`${testIdPrefix}-strength-card`}
      className="rounded-2xl border border-slate-200 bg-slate-50/90 p-3 space-y-2.5"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-slate-800">
          <Shield className={`w-3.5 h-3.5 ${shieldColor}`} />
          Kekuatan Kata Sandi
        </span>
        <span
          aria-live="polite"
          data-testid={`${testIdPrefix}-strength-label`}
          className={`text-[10px] font-extrabold px-2.5 py-0.5 rounded-full border transition-colors ${badgeClass}`}
        >
          {strength.label}
        </span>
      </div>

      {/* 4-segment visual strength meter */}
      <div
        role="progressbar"
        aria-label="Kekuatan kata sandi"
        aria-valuemin={0}
        aria-valuemax={4}
        aria-valuenow={strength.score}
        aria-valuetext={strength.label}
        data-testid={`${testIdPrefix}-strength-meter`}
        className="grid grid-cols-4 gap-1.5"
      >
        {[1, 2, 3, 4].map((segment) => (
          <div
            key={segment}
            className={`h-1.5 rounded-full transition-colors duration-200 ${
              strength.score >= segment ? activeBarClass : 'bg-slate-200'
            }`}
          />
        ))}
      </div>

      {/* Real-time criteria checklist */}
      <ul className="space-y-1">
        {rules.map((rule) => (
          <li
            key={rule.id}
            data-testid={`${testIdPrefix}-rule-${rule.id}`}
            className={`flex items-center gap-1.5 text-[11px] transition-colors ${
              rule.met ? 'text-slate-800 font-semibold' : 'text-slate-500'
            }`}
          >
            {rule.met ? (
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
            ) : (
              <Circle className="w-3.5 h-3.5 text-slate-300 shrink-0" />
            )}
            <span>{rule.label}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
