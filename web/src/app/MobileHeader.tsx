import { Link } from 'react-router';

export function MobileHeader() {
  return (
    <header className="flex md:hidden sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-slate-200 shadow-sm w-full px-4 h-14 items-center justify-between">
      <Link
        to="/"
        className="text-lg font-black font-heading text-slate-900 tracking-tight flex items-center gap-2 whitespace-nowrap shrink-0"
      >
        <span className="w-7 h-7 rounded bg-[#053A35] text-white flex items-center justify-center font-bold text-xs shrink-0">
          🏠
        </span>
        <span className="text-[#053A35] font-extrabold whitespace-nowrap">Buy N Build</span>
      </Link>

      <div className="flex items-center gap-2">
        <div className="inline-flex items-center gap-1 px-2.5 py-1 bg-slate-100 text-slate-800 text-[11px] font-bold rounded-full border border-slate-200">
          <span>📍</span>
          <span>Hyderabad</span>
        </div>

        <Link
          to="/auth"
          className="p-1.5 text-slate-700 hover:bg-slate-100 rounded-full transition-colors font-bold text-xs"
        >
          🔑
        </Link>
      </div>
    </header>
  );
}
