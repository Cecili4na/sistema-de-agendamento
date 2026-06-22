import { STATUS_CONFIG, STATUS_ORDER } from "../lib/event-status";

export function StatusLegend() {
  return (
    <div className="mb-4 rounded-lg border border-gray-200 bg-gray-50 p-3 sm:p-4">
      <h2 className="mb-3 text-sm font-semibold text-gray-700">Legenda</h2>
      <div className="flex flex-wrap gap-3 sm:gap-4">
        {STATUS_ORDER.map((status) => {
          const config = STATUS_CONFIG[status];
          return (
            <div key={status} className="flex items-center gap-2">
              <span
                className="h-4 w-4 shrink-0 rounded-full border border-black/10"
                style={{ backgroundColor: config.color }}
                aria-hidden
              />
              <span className="text-sm text-gray-700">
                <span className="font-medium">{config.label}</span>
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
