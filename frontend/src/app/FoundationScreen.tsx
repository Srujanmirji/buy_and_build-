import { useEffect } from 'react';

export function FoundationScreen() {
  useEffect(() => {
    document.title = 'Buy N Build';
  }, []);

  return (
    <div className="min-h-[60vh] bg-surface text-on-surface flex flex-col items-center justify-center p-6">
      <div className="max-w-md w-full bg-surface-container-lowest rounded-xl shadow-card border border-outline-variant p-8 text-center">
        <h1 className="text-3xl font-extrabold font-heading text-on-surface mb-3 tracking-tight">
          Buy N Build
        </h1>
        <p className="text-on-surface-variant text-sm leading-relaxed">
          Frontend foundation is ready.
        </p>
      </div>
    </div>
  );
}
