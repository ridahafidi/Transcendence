import type { DashboardQuery } from "@repo/contracts";

import type { DashboardDateRange } from "@/modules/dashboard/types/dashboard.types";

export function resolveDateRange(query: DashboardQuery): DashboardDateRange {
  if (query.range === "custom") {
    return {
      from: query.from!,
      to: query.to!,
    };
  }

  const days = {
    "7d": 7,
    "30d": 30,
    "90d": 90,
  }[query.range];

  const today = new Date();
  const start = new Date(today);

  start.setUTCDate(start.getUTCDate() - days + 1);

  return {
    from: start.toISOString().slice(0, 10),
    to: today.toISOString().slice(0, 10),
  };
}
