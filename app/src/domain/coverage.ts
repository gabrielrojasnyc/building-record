/** This limitation applies to the reviewed January 1 snapshot, not an assumed future refresh. */
export const HISTORICAL_COVERAGE_DATE = '2027-01-01';
export const HISTORICAL_COVERAGE_WARNING = 'Coverage note (January 1, 2027): The official parcel inventory changed. Current totals exclude 155 unassigned historical source cases marked nonduplicate; no cases were automatically reassigned.';
export function historicalCoverageWarning(pulledAt: string): string | undefined {
  return pulledAt === HISTORICAL_COVERAGE_DATE ? HISTORICAL_COVERAGE_WARNING : undefined;
}
