export function TrustBar() {
  const trustFeatures = [
    {
      icon: '🛡️',
      title: 'Secure Payments',
      subtitle: '100% protected',
    },
    {
      icon: '🔄',
      title: 'Easy Returns',
      subtitle: 'On material defects',
    },
    {
      icon: '🧾',
      title: 'GST Invoicing',
      subtitle: 'Input tax credit',
    },
    {
      icon: '🎧',
      title: 'Dedicated Support',
      subtitle: '24/7 assistance',
    },
  ];

  return (
    <section className="py-8 px-4 sm:px-6 lg:px-8 bg-slate-50 border-t border-b border-slate-200">
      <div className="max-w-7xl mx-auto grid grid-cols-2 md:grid-cols-4 gap-6 text-center md:text-left">
        {trustFeatures.map((feat) => (
          <div
            key={feat.title}
            className="flex flex-col md:flex-row items-center gap-3 justify-center md:justify-start"
          >
            <span className="w-10 h-10 rounded-full bg-white border border-slate-200 shadow-sm flex items-center justify-center text-xl">
              {feat.icon}
            </span>
            <div>
              <h4 className="font-bold text-xs sm:text-sm text-slate-900">{feat.title}</h4>
              <p className="text-[11px] text-slate-500 font-medium">{feat.subtitle}</p>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
