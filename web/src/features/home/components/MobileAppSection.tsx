import { Badge } from '@buybuild/ui/Badge';

export function MobileAppSection() {
  return (
    <section className="py-20 px-4 sm:px-6 lg:px-8 bg-gradient-to-r from-emerald-50/80 via-teal-50/60 to-cyan-50/80 border-t border-b border-emerald-100 overflow-hidden">
      <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
        {/* Left Side Copy */}
        <div className="lg:col-span-7 space-y-6">
          <Badge
            variant="primary"
            className="bg-emerald-900 text-white font-extrabold text-[10px] tracking-widest uppercase"
          >
            📱 MOBILE APP
          </Badge>

          <h2 className="font-heading font-black text-4xl sm:text-5xl text-slate-900 tracking-tight leading-[1.15]">
            Your construction marketplace
            <br />
            <span className="text-emerald-700"> in your pocket.</span>
          </h2>

          <p className="text-slate-600 text-sm sm:text-base leading-relaxed max-w-xl font-medium">
            Track orders, manage enquiries, find professionals on-the-go, and get instant deal
            notifications.
          </p>

          <div className="flex flex-wrap items-center gap-4 pt-2">
            <button
              type="button"
              className="bg-slate-900 hover:bg-slate-800 text-white px-5 py-3 rounded-xl font-bold text-xs sm:text-sm flex items-center gap-3 shadow-md transition-all cursor-pointer"
            >
              <span className="text-xl"></span>
              <div className="text-left">
                <span className="text-[10px] uppercase text-slate-400 block tracking-wider">
                  DOWNLOAD ON THE
                </span>
                <span className="font-bold text-sm leading-none">App Store</span>
              </div>
            </button>

            <button
              type="button"
              className="bg-slate-900 hover:bg-slate-800 text-white px-5 py-3 rounded-xl font-bold text-xs sm:text-sm flex items-center gap-3 shadow-md transition-all cursor-pointer"
            >
              <span className="text-xl">▶</span>
              <div className="text-left">
                <span className="text-[10px] uppercase text-slate-400 block tracking-wider">
                  GET IT ON
                </span>
                <span className="font-bold text-sm leading-none">Google Play</span>
              </div>
            </button>
          </div>
        </div>

        {/* Right Side App Card Visual with Floating Pills */}
        <div className="lg:col-span-5 relative flex justify-center">
          {/* Order Confirmed Pill */}
          <div className="absolute -top-6 left-0 sm:left-4 bg-white p-3 rounded-xl border border-slate-200 shadow-xl flex items-center gap-3 z-20 animate-bounce">
            <span className="w-8 h-8 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center font-bold">
              ✓
            </span>
            <div>
              <p className="text-xs font-bold text-slate-900">Order Confirmed</p>
              <p className="text-[10px] text-slate-500 font-medium">Cement delivery scheduled</p>
            </div>
          </div>

          {/* Main App Canvas */}
          <div className="w-full max-w-sm bg-white p-6 rounded-3xl border border-slate-200 shadow-2xl space-y-4 relative z-10">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <span className="font-extrabold text-sm text-slate-900">Buy N Build Mobile</span>
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
            </div>

            <div className="bg-slate-900 text-white p-4 rounded-2xl space-y-2">
              <p className="text-[10px] font-bold uppercase text-amber-400">Live Order Tracker</p>
              <p className="text-sm font-bold">UltraTech OPC 53 Grade</p>
              <p className="text-xs text-slate-400">Dispatching from Hubballi Depot</p>
            </div>

            <div className="space-y-2 pt-2">
              <div className="p-3 bg-slate-50 rounded-xl text-xs flex justify-between items-center">
                <span className="font-semibold text-slate-700">Service Request</span>
                <span className="text-emerald-700 font-bold">Assigned</span>
              </div>
              <div className="p-3 bg-slate-50 rounded-xl text-xs flex justify-between items-center">
                <span className="font-semibold text-slate-700">Property Tour</span>
                <span className="text-slate-500 font-bold">Confirmed</span>
              </div>
            </div>
          </div>

          {/* New Deal Pill */}
          <div className="absolute -bottom-6 right-0 sm:right-4 bg-white p-3 rounded-xl border border-slate-200 shadow-xl flex items-center gap-3 z-20">
            <span className="w-8 h-8 rounded-full bg-amber-100 text-amber-700 flex items-center justify-center font-bold">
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
