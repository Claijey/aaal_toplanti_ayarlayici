interface IosSwitchProps {
  checked: boolean;
  onChange?: (next: boolean) => void;
  ariaLabel?: string;
  disabled?: boolean;
}

/**
 * 44×26px gerçek iOS anahtar (Switch) bileşeni.
 * Aktifken #34C759 (sistem yeşili), pasifken düşük kontrastlı nötr yüzey.
 */
export function IosSwitch({ checked, onChange, ariaLabel, disabled }: IosSwitchProps) {
  const handleToggle = () => {
    if (disabled || !onChange) return;
    onChange(!checked);
  };

  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      disabled={disabled}
      onClick={handleToggle}
      className="tap-motion relative inline-flex h-[26px] w-[44px] shrink-0 items-center rounded-full p-[2px] focus:outline-none disabled:opacity-40"
      style={{
        backgroundColor: checked ? '#34C759' : 'var(--switch-off)',
      }}
    >
      <span
        className="pointer-events-none block h-[22px] w-[22px] rounded-full bg-white"
        style={{
          transform: checked ? 'translateX(18px)' : 'translateX(0px)',
          transition: 'transform 160ms cubic-bezier(0.22, 1, 0.36, 1)',
          boxShadow: '0 1px 3px rgba(0, 0, 0, 0.22)',
        }}
      />
    </button>
  );
}
