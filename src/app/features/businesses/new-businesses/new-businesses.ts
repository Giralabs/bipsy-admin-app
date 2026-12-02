import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { OnboardingItem, OnboardingResponse } from '../../../core/models/admin.models';
import { AdminApi } from '../../../core/services/admin-api.service';
import { liveReload } from '../../../core/services/live.service';
import { apiErrorMessage } from '../../../core/utils/api-error';
import { formatCents, timeAgo } from '../../../core/utils/format';
import { endingSoon, freeDaysLeft, isFree } from '../../../core/utils/free-days';
import { onboardingStage } from '../../../core/utils/labels';
import { Avatar } from '../../../shared/components/avatar/avatar';
import { Pill } from '../../../shared/components/pill/pill';
import { SegmentOption, Segmented } from '../../../shared/components/segmented/segmented';
import { Select, SelectOption } from '../../../shared/components/select/select';
import { listQuery } from '../../../shared/utils/list-query';

type Filter = 'free' | 'ending' | 'no-plan' | 'paying' | 'all';

/**
 * Negocios › Nuevos: the businesses that have just signed up, with what is
 * left of their courtesy or trial. What «Bienvenidas» showed, without the
 * calls (switched off, see WELCOME_CALLS_ENABLED in navigation.ts).
 */
@Component({
  selector: 'app-new-businesses',
  imports: [DatePipe, Avatar, Pill, Segmented, Select],
  template: `
    <div class="toolbar">
      <app-segmented [options]="filters()" [value]="filter()" (valueChange)="setFilter($event)" />
      <app-select size="sm" [block]="false" ariaLabel="Periodo" [options]="dayOptions" [value]="days()" (valueChange)="setDays($event)" />
    </div>

    @if (data(); as d) {
      <section class="stat-strip nb-strip" style="--cols: 5">
        <div class="stat-strip__item">
          <span class="stat-strip__label">Altas en el periodo</span>
          <span class="stat-strip__value">{{ d.summary.total }}</span>
        </div>
        <div class="stat-strip__item">
          <span class="stat-strip__label">En cortesía</span>
          <span class="stat-strip__value">{{ d.summary.welcome }}</span>
        </div>
        <div class="stat-strip__item">
          <span class="stat-strip__label">En prueba</span>
          <span class="stat-strip__value">{{ d.summary.trial }}</span>
        </div>
        <div class="stat-strip__item">
          <span class="stat-strip__label">Gratis acaba en ≤ 3 días</span>
          <span class="stat-strip__value" [class.t-warn]="d.summary.endingSoon > 0">{{ d.summary.endingSoon }}</span>
        </div>
        <div class="stat-strip__item">
          <span class="stat-strip__label">Ya pagan</span>
          <span class="stat-strip__value">{{ d.summary.payingNew }}</span>
        </div>
      </section>
    }

    <div class="table-card">
      @if (error(); as e) {
        <div class="empty">
          <span class="material-symbols-rounded">cloud_off</span>
          <h3>No se han podido cargar</h3>
          <p>{{ e }}</p>
          <button type="button" class="btn btn--primary" (click)="load()">Reintentar</button>
        </div>
      } @else {
        <div class="table-scroll">
          <table class="table">
            <thead>
              <tr>
                <th>Negocio</th>
                <th>Alta</th>
                <th>Situación</th>
                <th>Días gratis</th>
                <th>Plan</th>
                <th>En la app</th>
              </tr>
            </thead>
            <tbody>
              @if (!data()) {
                @for (i of [1, 2, 3, 4]; track i) {
                  <tr class="skeleton-row"><td colspan="6"><span class="skeleton" style="height: 18px"></span></td></tr>
                }
              } @else {
                @for (i of items(); track i.businessId) {
                  <tr class="is-link" (click)="open(i)" (keydown.enter)="open(i)" tabindex="0">
                    <td>
                      <div class="cell-main">
                        <app-avatar [name]="i.name" [src]="i.profileImageUrl" [size]="34" [square]="true" />
                        <span class="cell-main__text">
                          <strong>{{ i.name }}</strong>
                          <small>{{ i.category || 'Sin categoría' }}@if (i.city) { · {{ i.city }} }</small>
                        </span>
                      </div>
                    </td>
                    <td class="t-muted nowrap">
                      {{ ago(i.createdAt) }}
                      @if (!i.setupComplete) { <br /><small class="t-danger">alta sin terminar</small> }
                    </td>
                    <td><app-pill [meta]="stage(i.stage)" /></td>
                    <td class="nowrap">
                      @if (countdown(i); as c) {
                        <span [class.t-danger]="urgent(i)" [class.t-strong]="urgent(i)">{{ c }}</span>
                        @if (i.endsAt) { <br /><small class="t-muted">hasta el {{ i.endsAt | date: "d 'de' MMMM" }}</small> }
                      } @else {
                        <span class="t-faint">—</span>
                      }
                    </td>
                    <td class="t-muted nowrap">
                      @if (i.planName) { {{ i.planName }}@if (i.priceCents) { · {{ cents(i.priceCents) }}/mes } } @else { — }
                    </td>
                    <td>
                      @if (i.visibleInApp === true) {
                        <span class="pill pill--success"><span class="material-symbols-rounded">visibility</span>Sale</span>
                      } @else if (i.visibleInApp === false) {
                        <span class="pill pill--warn"><span class="material-symbols-rounded">visibility_off</span>No sale</span>
                      } @else {
                        <span class="t-faint">—</span>
                      }
                    </td>
                  </tr>
                } @empty {
                  <tr>
                    <td colspan="6">
                      <div class="empty">
                        <span class="material-symbols-rounded">storefront</span>
                        <h3>Nadie en esta lista</h3>
                        <p>Prueba con otro filtro o amplía el periodo.</p>
                      </div>
                    </td>
                  </tr>
                }
              }
            </tbody>
          </table>
        </div>
      }
    </div>
  `,
  styles: `
    :host { display: contents; }
    .nb-strip { margin-bottom: 0; }
    .t-warn { color: var(--clr-warn-text); }
    .t-strong { font-weight: 700; }
  `,
})
export class NewBusinesses {
  private readonly api = inject(AdminApi);
  private readonly router = inject(Router);
  private readonly query = listQuery();

  protected readonly data = signal<OnboardingResponse | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly filter = signal<Filter>((this.query.get('nf') as Filter) || 'free');
  protected readonly days = signal(this.query.get('days') || '60');

  protected readonly stage = onboardingStage;
  protected readonly countdown = freeDaysLeft;
  protected readonly urgent = endingSoon;
  protected readonly ago = timeAgo;
  protected readonly cents = formatCents;

  protected readonly dayOptions: SelectOption[] = [
    { value: '30', label: 'Altas de los últimos 30 días' },
    { value: '60', label: 'Altas de los últimos 60 días' },
    { value: '90', label: 'Altas de los últimos 90 días' },
    { value: '180', label: 'Altas de los últimos 6 meses' },
  ];

  protected readonly filters = computed<SegmentOption<Filter>[]>(() => {
    const s = this.data()?.summary;
    return [
      { value: 'free', label: 'Gratis ahora', count: s ? s.welcome + s.trial : null },
      { value: 'ending', label: 'Acaba pronto', count: s?.endingSoon ?? null },
      { value: 'no-plan', label: 'Sin plan', count: s?.noPlan ?? null },
      { value: 'paying', label: 'Ya pagan', count: s?.payingNew ?? null },
      { value: 'all', label: 'Todos', count: s?.total ?? null },
    ];
  });

  /** Free first, the one with the fewest days left on top. */
  protected readonly items = computed(() => {
    const all = this.data()?.items ?? [];
    const filtered = (() => {
      switch (this.filter()) {
        case 'free':
          return all.filter(isFree);
        case 'ending':
          return all.filter(endingSoon);
        case 'no-plan':
          return all.filter((i) => i.stage === 'NO_PLAN' || i.stage === 'PAST_DUE');
        case 'paying':
          return all.filter((i) => i.stage === 'PAYING');
        default:
          return all;
      }
    })();
    return [...filtered].sort((a, b) => (a.daysLeft ?? 9999) - (b.daysLeft ?? 9999));
  });

  private readonly live = liveReload(['plans', 'actors'], () => this.load());

  constructor() {
    this.load();
  }

  protected load() {
    this.error.set(null);
    this.api.onboarding(Number(this.days())).subscribe({
      next: (r) => this.data.set(r),
      error: (err) => this.error.set(apiErrorMessage(err, 'No se han podido cargar los negocios nuevos.')),
    });
  }

  protected setFilter(f: Filter) {
    this.filter.set(f);
    this.syncQuery();
  }

  protected setDays(d: string) {
    this.days.set(d);
    this.syncQuery();
    this.load();
  }

  protected open(i: OnboardingItem) {
    this.router.navigate(['/businesses', i.businessId]);
  }

  private syncQuery() {
    this.query.set({
      view: 'new',
      nf: this.filter() === 'free' ? '' : this.filter(),
      days: this.days() === '60' ? '' : this.days(),
    });
  }
}
