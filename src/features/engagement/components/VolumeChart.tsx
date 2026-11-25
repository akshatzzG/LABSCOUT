import type { LabDashboard } from '@/shared/types/database';

type Bucket = LabDashboard['volume_30d'][number];

/** Hand-rolled SVG bars. No chart dependency; values come from a real SQL query. */
export function VolumeChart({ data }: { data: Bucket[] }) {
  if (data.length === 0) {
    return <p className="text-sm text-ink-500">No booking volume in the last 30 days.</p>;
  }

  const width = 600;
  const height = 140;
  const padding = 8;
  const max = Math.max(1, ...data.map((bucket) => bucket.bookings));
  const barWidth = (width - padding * 2) / data.length;

  return (
    <figure>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-36 w-full"
        role="img"
        aria-label={`Daily bookings over ${data.length} days, peak ${max} bookings`}
      >
        {data.map((bucket, index) => {
          const barHeight = ((height - padding * 3) * bucket.bookings) / max;
          return (
            <rect
              key={bucket.date}
              x={padding + index * barWidth}
              y={height - padding - barHeight}
              width={Math.max(1, barWidth - 2)}
              height={barHeight}
              rx={2}
              className="fill-brand-600"
            >
              <title>{`${bucket.date}: ${bucket.bookings} bookings`}</title>
            </rect>
          );
        })}
      </svg>
      <figcaption className="mt-1 flex justify-between text-xs text-ink-500">
        <span>{data[0]?.date}</span>
        <span>{data[data.length - 1]?.date}</span>
      </figcaption>
      {/* SVG <title> elements are not exposed as separate data points when the
          chart itself is role="img". This table is the accessible dataset. */}
      <table className="sr-only">
        <caption>Daily booking counts</caption>
        <thead>
          <tr>
            <th scope="col">Date</th>
            <th scope="col">Bookings</th>
          </tr>
        </thead>
        <tbody>
          {data.map((bucket) => (
            <tr key={bucket.date}>
              <th scope="row">{bucket.date}</th>
              <td>{bucket.bookings}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}
