import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom, Observable } from 'rxjs';

const COOKIE_NAME = 'XSRF-TOKEN';

/**
 * Makes sure the browser holds a CSRF cookie. Angular's built-in XSRF support then copies
 * it into the X-XSRF-TOKEN header on every POST/PUT/PATCH/DELETE to a relative URL.
 * The endpoint needs no database, so this works during a database outage.
 */
@Injectable({ providedIn: 'root' })
export class CsrfService {
  private readonly http = inject(HttpClient);

  hasCookie(): boolean {
    return document.cookie.split(';').some((part) => part.trim().startsWith(`${COOKIE_NAME}=`));
  }

  async ensure(): Promise<void> {
    if (this.hasCookie()) return;
    await firstValueFrom(this.http.get('/api/csrf-token', { responseType: 'text' }));
  }

  async protect<T>(operation: () => Observable<T>): Promise<T> {
    await this.ensure();
    try {
      return await firstValueFrom(operation());
    } catch (error) {
      if (!(error instanceof HttpErrorResponse) || error.status !== 403 || error.error?.code !== 'CSRF_INVALID') {
        throw error;
      }

      await firstValueFrom(this.http.get('/api/csrf-token', { responseType: 'text' }));
      return firstValueFrom(operation());
    }
  }
}
