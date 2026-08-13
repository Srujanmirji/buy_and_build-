function ShieldIcon() {
  return (
    <svg aria-hidden="true" className="h-5 w-5" fill="none" viewBox="0 0 24 24">
      <path
        d="M12 3 5.5 5.8v5.4c0 4.4 2.7 7.8 6.5 9.8 3.8-2 6.5-5.4 6.5-9.8V5.8L12 3Z"
        stroke="currentColor"
        strokeLinejoin="round"
        strokeWidth="1.8"
      />
      <path
        d="m9.3 12 1.8 1.8 3.8-4"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="1.8"
      />
    </svg>
  );
}

function ReturnsIcon() {
  return (
    <svg aria-hidden="true" className="h-5 w-5" fill="none" viewBox="0 0 24 24">
      <path
        d="M19 7.5A8 8 0 0 0 5.6 6.2L3.8 8M5 16.5a8 8 0 0 0 13.4 1.3l1.8-1.8"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="1.8"
      />
      <path
        d="M3.8 4.8V8h3.3M20.2 19.2V16h-3.3"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="1.8"
      />
    </svg>
  );
}

export function TrustBar() {
  const trustFeatures = [
    {
      icon: <ShieldIcon />,
      iconColor: 'text-brand-green',
      title: 'Secure Payments',
      subtitle: '100% protected',
    },
    {
      icon: <ReturnsIcon />,
      iconColor: 'text-primary-container',
      title: 'Easy Returns',
      subtitle: 'On material defects',
    },
    {
      icon: '🧾',
      iconColor: '',
      title: 'GST Invoicing',
      subtitle: 'Input tax credit',
    },
    {
      icon: '🎧',
      iconColor: '',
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
            <span
              className={`w-10 h-10 rounded-full bg-white border border-slate-200 shadow-sm flex items-center justify-center text-xl ${feat.iconColor}`}
            >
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
