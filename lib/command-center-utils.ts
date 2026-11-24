export type PageResult<T> = { data: T[] | null; error: { message?: string } | null };

export async function loadAllPages<T>(
  fetchPage: (from: number, to: number) => PromiseLike<PageResult<T>>,
  pageSize = 500,
): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += pageSize) {
    const result = await fetchPage(from, from + pageSize - 1);
    if (result.error) throw new Error("Paginated source query failed.");
    const page = result.data || [];
    rows.push(...page);
    if (page.length < pageSize) return rows;
  }
}

export function finiteNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const number = typeof value === "number" ? value : Number(value);
  return Number.isFinite(number) ? number : null;
}

export type MetricContribution = { value: number | null; percentageChange: number | null };

export function aggregateContributions(values: MetricContribution[]): MetricContribution {
  const contributing = values.filter((value) => value.value !== null);
  return {
    value: contributing.length ? contributing.reduce((total, value) => total + (value.value || 0), 0) : null,
    percentageChange: contributing.length === 1 ? contributing[0].percentageChange : null,
  };
}

export function publicSourceError(source: string): string {
  return `${source} metrics unavailable.`;
}

export type SettledChannel<T> = PromiseSettledResult<T>;
export function summarizeSettledChannels<T>(results: SettledChannel<T>[]) {
  const successful = results.flatMap((result) => result.status === "fulfilled" ? [result.value] : []);
  const failedCount = results.length - successful.length;
  return {
    successful,
    failedCount,
    status: failedCount === 0 ? "live" as const : successful.length ? "partial" as const : "error" as const,
  };
}
