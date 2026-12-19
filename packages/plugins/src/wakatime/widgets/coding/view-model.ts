import type { CodingIncludeToken } from "@profile-bits/core";
import type {
  WakatimeDump,
  WakatimeSliceItem,
} from "@profile-bits/integrations";
import {
  dumpBits,
  type SecondsStat,
  type WakatimeDumpBitsSource,
} from "../../read-dump.js";

export const NO_CODING_DATA = "No coding data";

export type CodingViewRow = {
  name: string;
  totalSeconds: number;
};

export type CodingViewSlice = {
  key: CodingIncludeToken;
  rows: CodingViewRow[];
};

export type CodingViewModel = {
  empty: boolean;
  totalText: string;
  windowLabel?: string;
  slices: CodingViewSlice[];
  totals?: readonly SecondsStat[];
  series?: readonly number[];
};

export type CodingReader = Pick<
  WakatimeDump,
  | "total_seconds"
  | "human_readable_total"
  | "human_readable_range"
  | "start"
  | "end"
  | "timezone"
  | "languages"
  | "editors"
  | "projects"
  | "operating_systems"
> &
  WakatimeDumpBitsSource & {
    os?: readonly WakatimeSliceItem[];
  };

function reportedTime(value: string | undefined): number | undefined {
  if (
    value === undefined ||
    !/^\d{4}-\d\d-\d\d(?:$|T.*(?:Z|[+-]\d\d:\d\d)$)/i.test(value)
  ) {
    return undefined;
  }
  const date = value.slice(0, 10);
  const midnight = new Date(`${date}T00:00:00Z`);
  if (
    !Number.isFinite(midnight.getTime()) ||
    midnight.toISOString().slice(0, 10) !== date
  ) {
    return undefined;
  }
  const timestamp = Date.parse(value);
  return Number.isFinite(timestamp) ? timestamp : undefined;
}

function codingWindow(payload: CodingReader): string | undefined {
  const range = payload.human_readable_range?.trim();
  const start = reportedTime(payload.start);
  const end = reportedTime(payload.end);
  if (start === undefined || end === undefined || start > end) {
    return range || undefined;
  }

  const timeZone = payload.timezone || "UTC";
  let formatter: Intl.DateTimeFormat;
  try {
    formatter = new Intl.DateTimeFormat("en-US", {
      timeZone,
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  } catch {
    formatter = new Intl.DateTimeFormat("en-US", {
      timeZone: "UTC",
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  }
  // A date-only provider value already names a local calendar date.
  const from =
    payload.start?.length === 10 ? payload.start : formatter.format(start);
  const to = payload.end?.length === 10 ? payload.end : formatter.format(end);
  const utc =
    formatter.resolvedOptions().timeZone === "UTC" &&
    payload.start?.length !== 10 &&
    payload.end?.length !== 10;
  const dates = `${from} – ${to}${utc ? " UTC" : ""}`;
  return range ? `${range} · ${dates}` : dates;
}

function toRows(
  items: readonly WakatimeSliceItem[],
  limit: number,
): CodingViewRow[] {
  return items.slice(0, limit).map((item) => ({
    name: item.name,
    totalSeconds: item.total_seconds,
  }));
}

/** `os` is the widget include token. The stats dump stores `operating_systems`. */
function sourceRows(
  payload: CodingReader,
  key: CodingIncludeToken,
): readonly WakatimeSliceItem[] | undefined {
  if (key === "os") {
    return payload.os ?? payload.operating_systems;
  }
  return payload[key];
}

export function toCodingViewModel(
  payload: CodingReader,
  include: readonly CodingIncludeToken[],
  limit: number,
): CodingViewModel {
  const slices: CodingViewSlice[] = [];
  for (const key of include) {
    const source = sourceRows(payload, key);
    if (source === undefined) {
      continue;
    }
    slices.push({ key, rows: toRows(source, limit) });
  }
  const empty = slices.every((slice) => slice.rows.length === 0);
  const windowLabel = empty ? undefined : codingWindow(payload);
  return {
    empty,
    totalText: empty ? NO_CODING_DATA : payload.human_readable_total,
    slices: empty ? [] : slices,
    ...(windowLabel === undefined ? {} : { windowLabel }),
    ...(empty ? {} : dumpBits(payload)),
  };
}
