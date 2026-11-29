import { formatCivilDate, maskCivilDateInput, parseCivilDate } from '@/utils/date';

export { formatCivilDate, maskCivilDateInput, parseCivilDate };

export function calculateSuggestedDueDate(serviceDate: string): string | null {
  const parsed = parseCivilDate(serviceDate);
  if (!parsed) return null;
  const [year, month, day] = parsed.split('-').map(Number);
  if (year === undefined || month === undefined || day === undefined) return null;

  const firstDayOfNextMonth = new Date(Date.UTC(year, month, 1));
  const targetYear = firstDayOfNextMonth.getUTCFullYear();
  const targetMonth = firstDayOfNextMonth.getUTCMonth();
  const lastDayOfTargetMonth = new Date(Date.UTC(targetYear, targetMonth + 1, 0)).getUTCDate();
  const targetDay = Math.min(day, lastDayOfTargetMonth);
  const targetCivilDate = [
    targetYear.toString().padStart(4, '0'),
    (targetMonth + 1).toString().padStart(2, '0'),
    targetDay.toString().padStart(2, '0'),
  ].join('-');

  return formatCivilDate(targetCivilDate);
}

export function normalizeDebtSearch(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('pt-BR')
    .replace(/\s+/g, ' ')
    .trim();
}
