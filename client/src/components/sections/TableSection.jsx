import Heading from './Heading.jsx';

export default function TableSection({ section }) {
  const headers = section.columnHeaders || [];
  const cols = ['text', 'col2', 'col3'].slice(0, Math.max(headers.length, 1));
  return (
    <section>
      <Heading heading={section.heading} subheading={section.subheading} />
      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[480px] text-left text-[15px]">
            {headers.length > 0 && (
              <thead className="bg-navy-950 text-white">
                <tr>
                  {headers.map((h) => (
                    <th key={h} scope="col" className="px-6 py-4 font-display text-sm font-semibold uppercase tracking-wider">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
            )}
            <tbody className="divide-y divide-slate-100">
              {section.items.map((row) => (
                <tr key={row.id} className="transition-colors hover:bg-navy-50/60">
                  {cols.map((c, i) => (
                    <td key={c} className={`px-6 py-4 ${i === 0 ? 'font-semibold text-navy-950' : 'text-slate-600'}`}>
                      {row[c]}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
