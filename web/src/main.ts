/**
 * Entry point. Starts the Angular app: loads the shell (header/footer), the routes, HTTP and scroll behaviour.
 */
import { bootstrapApplication } from '@angular/platform-browser';
import { provideRouter, withInMemoryScrolling, withRouterConfig } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { registerLocaleData } from '@angular/common';
import localeEsPe from '@angular/common/locales/es-PE';
import { LOCALE_ID } from '@angular/core';
import { AppComponent } from './app/shell';
import { routes } from './app/routes';
// Dates in Spanish as written in Peru ("jueves 24 de diciembre").
registerLocaleData(localeEsPe);
bootstrapApplication(AppComponent, {
  providers: [
    provideRouter(
      routes,
      // Every navigation starts at the top of the page; the browser's Back button restores your old position.
      withInMemoryScrolling({ scrollPositionRestoration: 'enabled', anchorScrolling: 'enabled' }),
      // Clicking the link of the page you are already on also scrolls back up.
      withRouterConfig({ onSameUrlNavigation: 'reload' }),
    ),
    provideHttpClient(),
    { provide: LOCALE_ID, useValue: 'es-PE' },
  ],
});
