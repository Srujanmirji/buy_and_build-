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
      iconColor: 'text-blue-200',
      title: 'Trusted & Verified',
      subtitle: 'Vetted sellers and pros',
    },
    {
      icon: <ReturnsIcon />,
      iconColor: 'text-orange-300',
      title: 'Best Prices',
      subtitle: 'Compare and save',
    },
    {
      icon: '🧾',
      iconColor: '',
      title: 'Quality Assured',
      subtitle: 'Checks that matter',
    },
    {
      icon: '🎧',
      iconColor: '',
      title: 'Local Support',
      subtitle: 'Experts when needed',
    },
  ];

  return (
    <section className="border-y border-blue-800 bg-brand-ink px-4 py-7 text-white sm:px-6 lg:px-8">
      <div className="mx-auto grid max-w-7xl grid-cols-2 gap-6 text-center md:grid-cols-4 md:text-left">
        {trustFeatures.map((feat) => (
          <div
            key={feat.title}
            className="flex flex-col md:flex-row items-center gap-3 justify-center md:justify-start"
          >
            <span
              className={`flex h-11 w-11 items-center justify-center rounded-xl border border-white/15 bg-white/10 text-xl shadow-sm ${feat.iconColor}`}
            >
              {feat.icon}
            </span>
            <div>
              <h4 className="text-xs font-bold text-white sm:text-sm">{feat.title}</h4>
              <p className="text-[11px] font-medium text-slate-300">{feat.subtitle}</p>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
