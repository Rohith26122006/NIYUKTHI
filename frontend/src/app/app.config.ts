import { ApplicationConfig, provideZoneChangeDetection } from '@angular/core';
import { provideHttpClient, withXsrfConfiguration } from '@angular/common/http';
import { provideRouter } from '@angular/router';
import { routes } from './app.routes';

export const appConfig: ApplicationConfig = {
  providers: [
    // zone.js is listed in angular.json polyfills, so change detection is declared explicitly.
    provideZoneChangeDetection({ eventCoalescing: true }),
    provideRouter(routes),
    // Angular copies the XSRF-TOKEN cookie into X-XSRF-TOKEN on mutating requests to
    // relative URLs (same origin). Names match the backend (src/config/env.js).
    provideHttpClient(withXsrfConfiguration({ cookieName: 'XSRF-TOKEN', headerName: 'X-XSRF-TOKEN' })),
  ],
};
