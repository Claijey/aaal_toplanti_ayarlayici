import { Minus, Plus } from 'lucide-react';

interface StepperProps {
  value: number;
  min?: number;
  max?: number;
  onChange: (next: number) => void;
  ariaLabel?: string;
}

export function Stepper({ value, min = 1, max = 99, onChange, ariaLabel }: StepperProps) {
  const canDec = value > min;
  const canInc = value < max;
  return (
    <div
      className="inline-flex select-none items-center rounded-xl bg-fill p-0.5"
      style={{ border: '1px solid var(--sep)' }}
      aria-label={ariaLabel}
    >
      <button
        type="button"
        disabled={!canDec}
        onClick={(e) => {
          e.stopPropagation();
          if (canDec) onChange(value - 1);
        }}
        className="press-scale flex h-9 w-9 items-center justify-center rounded-[9px] text-label hover:bg-hover disabled:opacity-30"
        aria-label="Azalt"
      >
        <Minus size={15} strokeWidth={1.75} />
      </button>
      <span className="tnum min-w-[28px] text-center text-[15px] font-semibold text-label">
        {value}
      </span>
      <button
        type="button"
        disabled={!canInc}
        onClick={(e) => {
          e.stopPropagation();
          if (canInc) onChange(value + 1);
        }}
        className="press-scale flex h-9 w-9 items-center justify-center rounded-[9px] text-label hover:bg-hover disabled:opacity-30"
        aria-label="Artır"
      >
        <Plus size={15} strokeWidth={1.75} />
      </button>
    </div>
  );
}
