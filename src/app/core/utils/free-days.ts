import { OnboardingItem } from '../models/admin.models';

/** Still free: the welcome courtesy or the trial. */
export function isFree(i: OnboardingItem): boolean {
  return i.stage === 'WELCOME' || i.stage === 'TRIAL';
}

/**
 * «Le quedan 5 días de cortesía». Same wording as Bienvenidas: what is left of
 * the free time is what decides who needs a look first.
 */
export function freeDaysLeft(i: OnboardingItem): string | null {
  if (i.daysLeft == null) return null;
  const d = i.daysLeft;
  const what = i.stage === 'WELCOME' ? 'de cortesía' : i.stage === 'TRIAL' ? 'de prueba' : 'de plan';
  if (d <= 0) return `Último día ${what}`;
  return d === 1 ? `Le queda 1 día ${what}` : `Le quedan ${d} días ${what}`;
}

/** Three days or fewer of free time left. */
export function endingSoon(i: OnboardingItem): boolean {
  return isFree(i) && i.daysLeft != null && i.daysLeft <= 3;
}
