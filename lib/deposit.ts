/** Half-up to whole kwacha for positive totals. `balance + deposit` always equals `total`. */
export function splitDeposit(totalMwk: number): { depositMwk: number; balanceMwk: number } {
  const depositMwk = Math.round(totalMwk * 0.25);
  return { depositMwk, balanceMwk: totalMwk - depositMwk };
}

export function addDays(from: Date, days: number): Date {
  return new Date(from.getTime() + days * 24 * 60 * 60 * 1000);
}
