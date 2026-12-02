// Tallyx group logo (Dec 2026): three people above rising bars, with a gold check and star.
// The image has a white background, so it sits in a white circle; on dark panels a gold ring keeps it clear.
import logoUrl from '../assets/tallyx-logo.webp';
import { cx } from './ui';

export function LogoMark({ size = 36, rim = false, className }: { size?: number; animated?: boolean; rim?: boolean; className?: string }) {
  return (
    <span
      className={cx('inline-block shrink-0 overflow-hidden rounded-full bg-white', rim && 'ring-2 ring-gold-400', className)}
      style={{ width: size, height: size }}
    >
      <img src={logoUrl} alt="Tallyx logo" width={size} height={size} className="h-full w-full scale-[1.2] object-cover" />
    </span>
  );
}

// App name: Tallyx (the paper tally sheet, made digital), chosen by the group.
export function Logo({ size = 36, onDark = true, animated = false, subtitle = 'NCDA Performance' }: { size?: number; onDark?: boolean; animated?: boolean; subtitle?: string }) {
  return (
    <span className="flex items-center gap-2.5">
      <LogoMark size={size} animated={animated} rim={onDark} />
      <span className="leading-none">
        <span className={cx('block font-bold tracking-[0.04em]', onDark ? 'text-white' : 'text-brand-900')} style={{ fontSize: size * 0.5 }}>Tally<span className={onDark ? 'text-gold-400' : 'text-gold-500'}>x</span></span>
        <span className={cx('mt-1 block text-[14px] font-medium', onDark ? 'text-gold-300' : 'text-brand-600')}>{subtitle}</span>
      </span>
    </span>
  );
}
