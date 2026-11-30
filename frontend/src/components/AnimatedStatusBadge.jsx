import { CheckCircle2, Clock, RefreshCw, ShieldCheck, Sparkles } from 'lucide-react';
import { getDisplayStatusLabel, mapStatusToFilterGroup } from '../utils/dailyStats';
import { STATUS_PROGRESS_STEPS, resolveStatusStepIndex } from '../utils/statusTransition';

function getAnimatedBadgeClasses(status, transition) {
  const group = mapStatusToFilterGroup(status);
  const ring = transition
    ? group === 'selesai'
      ? 'ring-2 ring-emerald-400/70 shadow-sm'
      : 'ring-2 ring-cyan-400/70 shadow-sm'
    : '';

  if (group === 'selesai') {
    return `bg-emerald-100 text-emerald-800 border-emerald-300 ${ring}`;
  }
  if (group === 'diproses') {
    return `bg-cyan-100 text-cyan-900 border-cyan-300 ${ring}`;
  }
  return `bg-amber-100 text-amber-900 border-amber-300 ${ring}`;
}

export function AnimatedStatusBadge({
  status,
  transition = null,
  useDetailedLabel = false,
  className = '',
}) {
  const stepIndex = resolveStatusStepIndex(status);
  const label = useDetailedLabel ? status : getDisplayStatusLabel(status);
  const isCompleted = stepIndex === 3;

  const Icon =
    stepIndex === 3
      ? CheckCircle2
      : stepIndex === 2
        ? RefreshCw
        : stepIndex === 1
          ? ShieldCheck
          : Clock;

  return (
    <span
      key={`${status}_${transition?.changedAt || 'steady'}`}
      data-testid="animated-status-badge"
      data-transitioning={transition ? 'true' : 'false'}
      className={`inline-flex items-center gap-1 text-[10px] font-extrabold px-2.5 py-1 rounded-full border transition-all duration-300 ${getAnimatedBadgeClasses(
        status,
        transition
      )} ${transition ? 'monsa-status-badge-pop' : ''} ${className}`}
    >
      <Icon
        className={`w-3 h-3 shrink-0 ${
          transition && isCompleted ? 'monsa-check-pop text-emerald-700' : ''
        }`}
        aria-hidden="true"
      />
      <span>{label}</span>
    </span>
  );
}

export function StatusTransitionNotice({ transition }) {
  if (!transition) return null;

  const isCompleted = transition.isCompletion;

  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="status-transition-notice"
      className={`monsa-status-banner-in rounded-xl px-3 py-1.5 border text-[11px] font-extrabold flex items-center gap-1.5 ${
        isCompleted
          ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
          : 'bg-cyan-50 border-cyan-300 text-cyan-950'
      }`}
    >
      {isCompleted ? (
        <Sparkles className="w-3.5 h-3.5 text-emerald-600 shrink-0 monsa-check-pop" aria-hidden="true" />
      ) : (
        <RefreshCw className="w-3.5 h-3.5 text-[#0E7490] shrink-0" aria-hidden="true" />
      )}
      <span>Status diperbarui: {transition.summary}</span>
    </div>
  );
}

export function AnimatedStatusStepper({
  status,
  transition = null,
  steps = STATUS_PROGRESS_STEPS,
  compact = false,
}) {
  const stepIndex = resolveStatusStepIndex(status);
  const progressPct = Math.round(((stepIndex + 1) / steps.length) * 100);
  const isCompleted = stepIndex === steps.length - 1;
  const barColor = isCompleted
    ? 'bg-emerald-600'
    : stepIndex === 0
      ? 'bg-amber-500'
      : 'bg-[#0E7490]';

  return (
    <div className="space-y-1.5 pt-0.5" data-testid="animated-status-stepper">
      <div className="w-full h-1.5 bg-slate-200/90 rounded-full overflow-hidden">
        <div
          style={{ width: `${progressPct}%` }}
          className={`h-full rounded-full transition-all duration-500 ease-out ${barColor}`}
        />
      </div>
      <div className="grid grid-cols-4 gap-1">
        {steps.map((step, i) => {
          const stepLabel = typeof step === 'string' ? step : compact ? step.shortLabel : step.id;
          const reached = i <= stepIndex;
          const isCurrent = i === stepIndex;
          const textColor = isCurrent
            ? isCompleted
              ? 'text-emerald-700 font-extrabold'
              : stepIndex === 0
                ? 'text-amber-800 font-extrabold'
                : 'text-[#0E7490] font-extrabold'
            : reached
              ? 'text-slate-700 font-semibold'
              : 'text-slate-400 font-medium';

          return (
            <div key={stepLabel} className="flex items-center justify-center gap-1 min-w-0">
              <span
                className={`w-1.5 h-1.5 rounded-full shrink-0 transition-all duration-300 ${
                  reached ? barColor : 'bg-slate-300'
                } ${isCurrent && transition ? 'scale-125' : ''}`}
                aria-hidden="true"
              />
              <span className={`text-[9px] leading-tight truncate transition-colors duration-300 ${textColor}`}>
                {stepLabel}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
