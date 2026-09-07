export function MobileAppSection() {
  return (
    <section className="py-20 px-4 sm:px-6 lg:px-8 bg-gradient-to-br from-brand-ink via-teal-950 to-slate-950 text-white border-t border-b border-emerald-950 relative overflow-hidden">
      {/* Background Glow */}
      <div className="absolute top-0 right-0 w-96 h-96 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute bottom-0 left-0 w-96 h-96 bg-amber-500/10 rounded-full blur-3xl pointer-events-none" />

      <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-12 items-center relative z-10">
        {/* Left Side Copy */}
        <div className="lg:col-span-7 space-y-6">
          <span className="inline-flex items-center gap-1.5 px-3.5 py-1 text-[11px] font-extrabold tracking-widest uppercase rounded-full bg-emerald-800/90 text-emerald-200 border border-emerald-700/80 shadow-sm">
            📱 MOBILE APP
          </span>

          <h2 className="font-heading font-black text-4xl sm:text-5xl text-white tracking-tight leading-[1.15]">
            Your construction marketplace
            <br />
            <span className="bg-gradient-to-r from-emerald-300 via-teal-200 to-amber-300 bg-clip-text text-transparent">
              in your pocket.
            </span>
          </h2>

          <p className="text-emerald-100/80 text-sm sm:text-base leading-relaxed max-w-xl font-medium">
            Track orders, manage enquiries, find professionals on-the-go, and get instant deal
            notifications.
          </p>

          {/*
            Store badges, not download buttons.

            These were two buttons reading "DOWNLOAD ON THE App Store" and
            "GET IT ON Google Play" for an app that does not exist, and
            clicking either did nothing. The app is being built — Android
            first — so they say what is true rather than disappearing.
          */}
          <div className="flex flex-wrap items-center gap-4 pt-2">
            <div className="bg-white/70 text-slate-900 px-5 py-3 rounded-xl flex items-center gap-3 shadow-lg">
              <span className="text-xl text-emerald-600" aria-hidden="true">▶</span>
              <div className="text-left">
                <span className="text-[10px] uppercase text-slate-500 block tracking-wider font-extrabold">
                  Coming soon to
                </span>
                <span className="font-extrabold text-sm leading-none text-slate-900">
                  Google Play
                </span>
              </div>
            </div>

            <div className="bg-white/50 text-slate-900 px-5 py-3 rounded-xl flex items-center gap-3 shadow-lg">
              <span className="text-2xl text-slate-900" aria-hidden="true">&#63743;</span>
              <div className="text-left">
                <span className="text-[10px] uppercase text-slate-500 block tracking-wider font-extrabold">
                  Later on the
                </span>
                <span className="font-extrabold text-sm leading-none text-slate-900">
                  App Store
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Right Side App Card Visual with Floating Pills */}
        <div className="lg:col-span-5 relative flex justify-center">
          {/* Order Confirmed Pill */}
          <div className="absolute -top-6 left-0 sm:left-4 bg-white text-slate-900 p-3.5 rounded-2xl border border-slate-200 shadow-2xl flex items-center gap-3 z-20 animate-bounce">
            <span className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center font-black text-sm">
              ✓
            </span>
            <div>
              <p className="text-xs font-bold text-slate-900">Order Confirmed</p>
              <p className="text-[10px] text-slate-500 font-medium">Cement delivery scheduled</p>
            </div>
          </div>

          {/* Main App Canvas */}
          <div className="w-full max-w-sm bg-white p-6 rounded-3xl border border-emerald-900/30 shadow-2xl space-y-4 relative z-10 text-slate-900">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <span className="font-extrabold text-sm text-slate-900">Buy N Build Mobile</span>
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
            </div>

            <div className="bg-slate-900 text-white p-4 rounded-2xl space-y-2 border border-slate-800">
              <p className="text-[10px] font-bold uppercase text-amber-400">Live Order Tracker</p>
              <p className="text-sm font-bold text-white">UltraTech OPC 53 Grade</p>
              <p className="text-xs text-slate-400">Dispatching from Hubballi Depot</p>
            </div>

            <div className="space-y-2 pt-2">
              <div className="p-3 bg-slate-50 rounded-xl text-xs flex justify-between items-center border border-slate-100">
                <span className="font-semibold text-slate-700">Service Request</span>
                <span className="text-emerald-700 font-bold bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200/60">
                  Assigned
                </span>
              </div>
              <div className="p-3 bg-slate-50 rounded-xl text-xs flex justify-between items-center border border-slate-100">
                <span className="font-semibold text-slate-700">Property Tour</span>
                <span className="text-slate-600 font-bold bg-slate-100 px-2 py-0.5 rounded-md">
                  Confirmed
                </span>
              </div>
            </div>
          </div>

          {/* New Deal Pill */}
          <div className="absolute -bottom-6 right-0 sm:right-4 bg-white text-slate-900 p-3.5 rounded-2xl border border-slate-200 shadow-2xl flex items-center gap-3 z-20">
            <span className="w-9 h-9 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center font-black text-sm">
              🏷️
            </span>
            <div>
              <p className="text-xs font-bold text-slate-900">New Deal</p>
              <p className="text-[10px] text-slate-500 font-medium">20% off on premium tiles</p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
