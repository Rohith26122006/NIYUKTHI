import { Component, computed, inject } from '@angular/core';
import { StatusService } from '../core/status.service';

/** Global, honest status strip. Hidden while everything is healthy. */
@Component({
  selector: 'app-status-banner',
  standalone: true,
  template: `
    @if (visible()) {
      <div
        class="status-banner"
        [class.status-banner--checking]="state().kind === 'checking'"
        [class.status-banner--down]="state().kind !== 'checking'"
        role="status"
        aria-live="polite"
      >
        <div class="status-banner__inner">
          <p class="status-banner__text">
            <strong>{{ state().message }}</strong>
            @if (state().detail) {
              <span> {{ state().detail }}</span>
            }
          </p>
          @if (state().kind !== 'checking') {
            <button type="button" class="btn btn--small btn--secondary" (click)="recheck()">Check again</button>
          }
        </div>
      </div>
    }
  `,
})
export class StatusBannerComponent {
  private readonly status = inject(StatusService);
  readonly state = this.status.state;
  readonly visible = computed(() => this.state().kind !== 'online');

  recheck(): void {
    void this.status.check();
  }
}
