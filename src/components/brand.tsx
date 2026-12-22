// Brand pieces taken from the logo: the arcade of arches, the dome, the stone and the teal.

// The logo file has wide white margins, so it is zoomed in to stay readable at small sizes.
export function Logo({ size = 44, className = "" }: { size?: number; className?: string }) {
  return (
    <span className={`block shrink-0 overflow-hidden rounded-xl bg-white ${className}`} style={{ width: size, height: size }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/logo.jpg" alt="الأقصى" width={size} height={size} className="size-full object-cover" style={{ transform: "scale(1.85) translate(3%, -0.5%)" }} />
    </span>
  );
}

// First letter of a name inside an arch.
export function ArchAvatar({ name, off }: { name: string; off?: boolean }) {
  return (
    <span className={`grid h-11 w-9 shrink-0 place-items-center rounded-t-full rounded-b-md pt-1.5 text-base font-extrabold ${off ? "bg-soft-2 text-muted" : "bg-[#e6dcf2] text-brand"}`} aria-hidden="true">
      {name.trim().charAt(0)}
    </span>
  );
}

// The building from the logo, drawn flat. Decoration only.
export function Arcade({ className = "" }: { className?: string }) {
  const arches = [20, 160, 300, 440, 580];
  return (
    <svg viewBox="0 0 700 400" preserveAspectRatio="xMidYMax slice" className={className} aria-hidden="true">
      <path d="M350 40v30" stroke="#d8b25a" strokeWidth="5" strokeLinecap="round" />
      <path d="M272 158c0-52 32-88 78-88s78 36 78 88z" fill="#8f96a3" />
      <path d="M302 158c0-46 16-80 48-88-46 0-78 36-78 88z" fill="#a9b0bc" />
      <path d="M266 156h168v34H266z" fill="#c79d45" />
      <path d="M0 200h700v200H0z" fill="#d8b25a" />
      <path d="M0 188h700v16H0z" fill="#f0d794" />
      {arches.map((x) => (
        <g key={x}>
          <path d={`M${x} 400V290a50 50 0 0 1 100 0v110z`} fill="#3b1b59" stroke="#f0d794" strokeWidth="9" />
          <path d={`M${x + 22} 400V300a28 28 0 0 1 56 0v100z`} fill="#12877a" />
        </g>
      ))}
      {[0, 140, 280, 420, 560, 700].map((x) => (
        <circle key={x} cx={x} cy="236" r="10" fill="#b98d38" />
      ))}
      <path d="M0 390h700v10H0z" fill="#0f6b63" />
    </svg>
  );
}

// The coloured card on top of the wallet and profile pages, with a row of arches behind the text.
export function ArchCard({ tone = "night", children, className = "" }: { tone?: "night" | "teal"; children: React.ReactNode; className?: string }) {
  return (
    <div className={`relative overflow-hidden rounded-3xl text-white ${tone === "teal" ? "bg-teal" : "bg-night"}`}>
      <div className="absolute bottom-0 left-3 flex items-end gap-1.5" aria-hidden="true">
        {["h-14", "h-20", "h-26"].map((h) => (
          <span key={h} className={`w-9 rounded-t-full bg-white/8 ${h}`} />
        ))}
      </div>
      <div className={`relative p-5 ${className}`}>{children}</div>
      <div className={`relative h-1.5 ${tone === "teal" ? "bg-stone" : "bg-[#23a596]"}`} />
    </div>
  );
}
