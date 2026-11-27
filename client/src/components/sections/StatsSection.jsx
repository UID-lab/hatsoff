/** Key-figure strip that overlaps the bottom of the hero. */
export default function StatsSection({ section }) {
  return (
    <section className="relative z-10 -mt-16 sm:-mt-20">
      <div className="container-site">
        {section.heading && <h2 className="sr-only">{section.heading}</h2>}
        <dl className="grid overflow-hidden rounded-2xl bg-white shadow-lift sm:grid-cols-2 lg:grid-cols-4">
          {section.items.map((s, i) => (
            <div
              key={s.id}
              className={`flex flex-col p-7 sm:p-8 ${i > 0 ? 'border-t border-slate-100 sm:border-t-0' : ''} ${
                i % 2 === 1 ? 'sm:border-l sm:border-slate-100' : ''
              } ${i >= 2 ? 'sm:border-t lg:border-t-0' : ''} ${i > 0 ? 'lg:border-l lg:border-slate-100' : ''}`}
            >
              <dt className="order-2 mt-2 text-[15px] leading-6 text-slate-600">{s.col2}</dt>
              <dd className="order-1 font-display text-4xl font-bold tracking-tight text-navy-950">
                {s.text}
                <span className="ml-1 inline-block h-2 w-2 rounded-full bg-lime-500 align-top" aria-hidden="true" />
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}
