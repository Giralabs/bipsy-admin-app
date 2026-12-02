import { BusinessDetail } from '../models/admin.models';

/** One condition for showing in the app, and how it stands. */
export interface VisibilityCheck {
  key: string;
  ok: boolean;
  /** What is checked, as a fact: «Tiene foto de portada». */
  label: string;
  /** When it fails: what it means and who can fix it, and where. */
  fix: string;
  /** false = it does not hide the business, it only makes it harder to find. */
  blocking: boolean;
}

export interface Visibility {
  /** null when the backend is older and does not say (before V139). */
  visible: boolean | null;
  checks: VisibilityCheck[];
}

/**
 * Why a business does or does not show in the app (search, Explorar, featured,
 * favourites). The rule is the backend's (AdminBusinessService.visibleInApp,
 * the same as the search); here it is only spelled out, condition by
 * condition, with what to do about each one.
 */
export function businessVisibility(b: BusinessDetail): Visibility {
  const checks: VisibilityCheck[] = [];
  const known = b.visibleInApp !== undefined;

  checks.push({
    key: 'excluded',
    ok: !b.excluded,
    label: 'No está excluido por el equipo',
    fix: 'Lo ha excluido el equipo desde este panel: no sale en ningún sitio de la app, solo se llega por su enlace. Se vuelve a incluir con «Volver a incluir».',
    blocking: true,
  });
  checks.push({
    key: 'banned',
    ok: !b.banned,
    label: 'No está baneado',
    fix: 'Está baneado: ni sale en la app ni pueden entrar el dueño ni su equipo.',
    blocking: true,
  });
  if (b.deletionRequestedAt) {
    checks.push({
      key: 'deletion',
      ok: false,
      label: 'No ha pedido la baja',
      fix: `Pidió la baja el ${new Date(b.deletionRequestedAt).toLocaleDateString('es-ES', { day: 'numeric', month: 'long' })}: ya no acepta citas. Si vuelve a entrar en Bipsy Business, la baja se anula.`,
      blocking: true,
    });
  }
  if (known) {
    checks.push({
      key: 'services',
      ok: !b.missingServices,
      label: 'Tiene algún servicio publicado',
      fix: 'No tiene ningún servicio activo. Lo añade él desde Bipsy Business › Servicios.',
      blocking: true,
    });
    checks.push({
      key: 'schedule',
      ok: !b.missingSchedule,
      label: 'Alguien tiene horario',
      fix: b.autonomous
        ? 'No tiene horario. Lo pone desde Bipsy Business › Horario.'
        : 'Ni el dueño (si atiende) ni nadie del equipo tiene horario. Se pone en Bipsy Business › Horario o en la ficha de cada profesional.',
      blocking: true,
    });
    // The flag is recalculated when a service or the schedule is saved: with
    // nothing missing it can still say «sin terminar» until the next change.
    if (!b.setupComplete && !b.missingServices && !b.missingSchedule) {
      checks.push({
        key: 'setup',
        ok: false,
        label: 'Alta terminada',
        fix: 'Ya tiene servicios y horario, pero la app aún lo da por alta sin terminar. Se actualiza en cuanto guarde cualquier servicio o su horario.',
        blocking: true,
      });
    }
    checks.push({
      key: 'cover',
      ok: !!b.coverImageUrl,
      label: 'Tiene foto de portada',
      fix: 'Sin foto de portada no sale en Explorar ni en la búsqueda (por su enlace sí se puede reservar). La sube desde Bipsy Business › Mi negocio.',
      blocking: true,
    });
    checks.push({
      key: 'location',
      ok: !!b.hasLocation,
      label: 'Tiene ubicación en el mapa',
      fix: 'Sin ubicación no sale en el mapa ni en «cerca de ti»; solo buscando por nombre o por ciudad. La fija desde Bipsy Business con el buscador de direcciones.',
      blocking: false,
    });
  } else {
    // Older backend: only what it already sent.
    checks.push({
      key: 'setup',
      ok: b.setupComplete,
      label: 'Alta terminada',
      fix: 'Aún no ha terminado el alta (le faltan servicios o un horario), así que no aparece en Explorar.',
      blocking: true,
    });
  }

  return { visible: known ? !!b.visibleInApp : null, checks };
}
