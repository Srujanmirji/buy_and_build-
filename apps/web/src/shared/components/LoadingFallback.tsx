export function LoadingFallback() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="appear-late min-h-[50vh] flex flex-col items-center justify-center p-6 text-slate-600"
    >
      <div className="w-8 h-8 border-4 border-teal-700 border-t-transparent rounded-full animate-spin mb-3" />
      <span className="text-sm font-medium">Loading content...</span>
    </div>
  );
}
