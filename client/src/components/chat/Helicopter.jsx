/**
 * The chat assistant's face: a small helicopter, seen from the side.
 * The rotors turn while the launcher is hovered or focused, and while the assistant is
 * looking for an answer (`spinning`). People who ask their system for less motion see it still.
 */
export default function Helicopter({ className = 'h-10 w-10', spinning = false }) {
  return (
    <svg viewBox="0 0 64 64" className={`${className} ${spinning ? 'heli-spin' : ''}`} aria-hidden="true" focusable="false">
      <g className="heli-body">
        {/* Main rotor and mast */}
        <rect className="heli-rotor fill-navy-900" x="8" y="11" width="52" height="3.5" rx="1.75" />
        <rect className="fill-navy-900" x="32.5" y="13" width="3" height="8" rx="1" />
        {/* Tail boom, fin and tail rotor */}
        <path className="fill-navy-800" d="M6 29.5 23 27v8L6 33z" />
        <path className="fill-navy-800" d="M3.5 21.5h5l2.5 10-6 1.2z" />
        <rect className="heli-tail fill-navy-900" x="5.5" y="20.5" width="2" height="11" rx="1" />
        {/* Cabin */}
        <path className="fill-navy-800" d="M21 20.5h16.5C46.6 20.5 54 27 54 34.2c0 5.2-4.1 8.8-9.2 8.8H25.5c-4.6 0-7.5-3.5-7.5-7.7v-8.6c0-3.6 1.1-6.2 3-6.2z" />
        <path className="fill-white" d="M38 23.4c6.4.6 11.5 4.8 12.9 10.6H38z" />
        <rect className="fill-white" x="24.5" y="24.5" width="9" height="7.5" rx="2.2" />
        <path className="fill-lime-400" d="M18.2 36.5h34.9a8.7 8.7 0 0 1-1.6 3H18.9a7.8 7.8 0 0 1-.7-3z" />
        {/* Skids */}
        <path className="stroke-navy-900" d="M27 43v5.5M43 43v5.5" strokeWidth="2.4" strokeLinecap="round" fill="none" />
        <path className="stroke-navy-900" d="M19 49.5h31.5c2 0 3.4-1 4.3-2.8" strokeWidth="2.6" strokeLinecap="round" fill="none" />
      </g>
    </svg>
  );
}
