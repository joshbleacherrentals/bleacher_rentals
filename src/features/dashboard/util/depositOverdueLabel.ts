/** The hover text of the deposit coin on a Dashboard event: `Deposit overdue — N days`. */
export function depositOverdueLabel(daysOverdue: number): string {
  return `Deposit overdue — ${daysOverdue} ${daysOverdue === 1 ? "day" : "days"}`;
}
