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
      className="inline-flex items-center rounded-lg bg-fill p-0.5 select-none"
      aria-label={ariaLabel}
    >
      <button
        type="button"
        disabled={!canDec}
        onClick={(e) => {
          e.stopPropagation();
          if (canDec) onChange(value - 1);
        }}
        className="flex h-7 w-7 items-center justify-center rounded-md text-label transition-opacity active:opacity-60 disabled:opacity-30"
        aria-label="Azalt"
      >
        <Minus size={15} strokeWidth={1.75} />
      </button>
      <span className="tnum min-w-[26px] text-center text-[15px] font-semibold text-label">
        {value}
      </span>
      <button
        type="button"
        disabled={!canInc}
        onClick={(e) => {
          e.stopPropagation();
          if (canInc) onChange(value + 1);
        }}
        className="flex h-7 w-7 items-center justify-center rounded-md text-label transition-opacity active:opacity-60 disabled:opacity-30"
        aria-label="Artır"
      >
        <Plus size={15} strokeWidth={1.75} />
      </button>
    </div>
  );
}
