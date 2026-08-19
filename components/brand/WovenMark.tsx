// The Kanoka logomark is built from interlocking chevron "weave" segments arranged
// in a ring around a K. These two components extract that weave as a reusable
// signature device: a full mark for branding contexts, and an infinite strip
// used as a section divider / texture across the site.

export function WovenMarkGlyph({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 120" className={className} fill="none" xmlns="http://www.w3.org/2000/svg">
      <g stroke="currentColor" strokeWidth="7" strokeLinecap="square">
        <path d="M60 8 L44 24 M60 8 L76 24" className="text-gold-500" opacity="0.9" />
        <path d="M52 16 L36 32 M68 16 L84 32" className="text-gold-500" opacity="0.7" />
        <path d="M44 24 L28 40 M76 24 L92 40" className="text-gold-500" opacity="0.55" />
        <path d="M112 60 L96 44 M112 60 L96 76" className="text-ivory" opacity="0.9" />
        <path d="M104 52 L88 68 M104 68 L88 52" className="text-ivory" opacity="0.6" />
        <path d="M60 112 L44 96 M60 112 L76 96" className="text-ivory" opacity="0.9" />
        <path d="M52 104 L36 88 M68 104 L84 88" className="text-ivory" opacity="0.6" />
        <path d="M8 60 L24 44 M8 60 L24 76" className="text-gold-500" opacity="0.9" />
        <path d="M16 52 L32 68 M16 68 L32 52" className="text-gold-500" opacity="0.6" />
      </g>
      <path d="M52 40 L52 80 L52 62 L72 40 M52 62 L74 80" stroke="currentColor" className="text-gold-500" strokeWidth="9" strokeLinecap="square" strokeLinejoin="miter" fill="none" />
    </svg>
  );
}

export function WovenDivider({ className = "" }: { className?: string }) {
  return (
    <div className={`relative h-10 overflow-hidden ${className}`} aria-hidden="true">
      <svg viewBox="0 0 400 40" preserveAspectRatio="none" className="h-full w-full">
        <defs>
          <pattern id="woven-strip" width="40" height="40" patternUnits="userSpaceOnUse">
            <path d="M0 40 L20 20 L40 40" stroke="currentColor" strokeWidth="3" fill="none" className="text-gold-500/40" />
            <path d="M0 0 L20 20 L40 0" stroke="currentColor" strokeWidth="3" fill="none" className="text-gold-500/20" />
          </pattern>
        </defs>
        <rect width="400" height="40" fill="url(#woven-strip)" />
      </svg>
    </div>
  );
}
