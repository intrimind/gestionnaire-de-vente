import { IS_DEMO_MODE } from '../lib/appMode';

interface DemoWatermarkProps {
  compact?: boolean;
}

export function DemoWatermark({ compact = false }: DemoWatermarkProps) {
  if (!IS_DEMO_MODE) return null;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center overflow-hidden"
    >
      <span
        className={`-rotate-[28deg] select-none rounded border-2 border-[#B91C1C]/50 px-2.5 py-1 font-sans font-extrabold uppercase tracking-widest text-[#B91C1C]/55 ${
          compact ? 'text-[9px]' : 'text-sm'
        }`}
      >
        {compact ? 'DÉMO' : 'DÉMO — NON VALABLE'}
      </span>
    </div>
  );
}
