// NCDA HRIS mark, designed in Figma ("NCDA HRIS Logo and Icon", node 1:2):
// a green shield (public office) holding three rising bars (output over the semester)
// and a yellow check that becomes an upward arrow (a rating reviewed and approved).
// Paths are taken unchanged from the Figma SVG export; only the grey canvas was removed.
import { cx } from './ui';

export function LogoMark({ size = 36, animated = false, rim = false, className }: { size?: number; animated?: boolean; rim?: boolean; className?: string }) {
  // rim: a thin gold edge so the green shield stays visible on the dark green panels
  return (
    <svg width={size} height={size} viewBox="40 44 432 432" role="img" aria-label="Tallyx logo" className={className}>
      <path d="M88 56H424V224C424 331 362 407 256 464C150 407 88 331 88 224V56Z" fill="#185833"
        stroke={rim ? '#F2C832' : 'none'} strokeWidth={rim ? 12 : 0} strokeLinejoin="round" />
      <g fill="#D3E8DA">
        <path d="M144 238H188V322H144V238Z" className={cx(animated && 'logo-bar')} style={animated ? { animationDelay: '120ms' } : undefined} />
        <path d="M214 198H258V322H214V198Z" className={cx(animated && 'logo-bar')} style={animated ? { animationDelay: '220ms' } : undefined} />
        <path d="M284 154H328V322H284V154Z" className={cx(animated && 'logo-bar')} style={animated ? { animationDelay: '320ms' } : undefined} />
      </g>
      <path d="M160 292L182 270L222 310L330 202L307 179L386 158L365 237L352 224L222 354L160 292Z" fill="#F2C832" className={cx(animated && 'logo-arrow')} />
    </svg>
  );
}

// App name: Tallyx (the paper tally sheet, made digital), chosen by the group.
export function Logo({ size = 36, onDark = true, animated = false, subtitle = 'NCDA Performance' }: { size?: number; onDark?: boolean; animated?: boolean; subtitle?: string }) {
  return (
    <span className="flex items-center gap-2.5">
      <LogoMark size={size} animated={animated} rim={onDark} />
      <span className="leading-none">
        <span className={cx('block font-bold tracking-[0.04em]', onDark ? 'text-white' : 'text-brand-900')} style={{ fontSize: size * 0.5 }}>Tally<span className={onDark ? 'text-gold-400' : 'text-gold-500'}>x</span></span>
        <span className={cx('mt-1 block text-[11.5px] font-medium', onDark ? 'text-gold-300' : 'text-brand-600')}>{subtitle}</span>
      </span>
    </span>
  );
}
