import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { firstValueFrom, timeout } from 'rxjs';
import {
  Connectivity,
  INITIAL_CONNECTIVITY,
  canAttemptAuth,
  fromHealthError,
  fromHealthResponse,
  pollIntervalMs,
} from './health-model';

/**
 * Keeps track of whether the API and its database are available, by polling
 * GET /api/health. It only ever reports what the server said (or that the server could
 * not be reached); it never assumes success.
 */
@Injectable({ providedIn: 'root' })
export class StatusService {
  private readonly http = inject(HttpClient);

  private readonly current = signal<Connectivity>(INITIAL_CONNECTIVITY);
  readonly state = this.current.asReadonly();
  readonly canAttemptAuth = computed(() => canAttemptAuth(this.current().kind));

  private started = false;
  private inFlight = false;
  private timer: ReturnType<typeof setTimeout> | undefined;

  /** Starts polling. Safe to call more than once. */
  start(): void {
    if (this.started) return;
    this.started = true;
    void this.check();
  }

  /** Runs one status check immediately (also used by the "Check again" button). */
  async check(): Promise<void> {
    if (this.inFlight) return;
    this.inFlight = true;
    try {
      const body = await firstValueFrom(this.http.get<unknown>('/api/health').pipe(timeout(4000)));
      this.current.set(fromHealthResponse(body));
    } catch (err) {
      this.current.set(fromHealthError(err instanceof HttpErrorResponse ? err.status : 0));
    } finally {
      this.inFlight = false;
      this.scheduleNext();
    }
  }

  private scheduleNext(): void {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.check(), pollIntervalMs(this.current().kind));
  }
}
