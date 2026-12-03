export function BrandMark({ size = 36 }: { size?: number }) {
  return (
    <span
      className="relative grid shrink-0 place-items-center rounded-xl border border-accent/30 bg-accent/[0.08] shadow-glow"
      style={{ width: size, height: size }}
    >
      <svg width={size * 0.56} height={size * 0.56} viewBox="0 0 64 64" fill="none">
        <path d="M14 44V22l18-10 18 10v22L32 54z" stroke="#00D4FF" strokeWidth="3.6" strokeLinejoin="round" />
        <path d="M32 22v20M23 30h18" stroke="#F5A623" strokeWidth="3" strokeLinecap="round" />
      </svg>
    </span>
  )
}
