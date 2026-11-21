// Slow drifting light behind the interface — gives the glass something to refract.
export function Ambient({ colors = ['#7a4b2a', '#2b3f66', '#6b2f4f'] }: { colors?: string[] }) {
  const [a, b, c] = colors;
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-[#0b0a0c]">
      <div className="ambient-orb left-[-10%] top-[-10%] h-[55vmax] w-[55vmax]" style={{ background: a, animation: 'drift-a 38s ease-in-out infinite' }} />
      <div className="ambient-orb bottom-[-20%] right-[-10%] h-[60vmax] w-[60vmax]" style={{ background: b, animation: 'drift-b 46s ease-in-out infinite' }} />
      <div className="ambient-orb left-[30%] top-[35%] h-[35vmax] w-[35vmax]" style={{ background: c, opacity: 0.35, animation: 'drift-c 54s ease-in-out infinite' }} />
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_30%,rgba(0,0,0,0.55))]" />
    </div>
  );
}
