import {
  ApplicationConfig,
  provideBrowserGlobalErrorListeners,
} from '@angular/core';
import { provideRouter } from '@angular/router';
import {
  HttpErrorResponse,
  HttpInterceptorFn,
  provideHttpClient,
  withFetch,
  withInterceptors,
} from '@angular/common/http';
import { catchError, throwError } from 'rxjs';
import { routes } from './app.routes';

const apiSessionInterceptor: HttpInterceptorFn = (req, next) => {
  const isApiCall = req.url.startsWith('/api/');
  const outgoing = isApiCall ? req.clone({ withCredentials: true }) : req;

  return next(outgoing).pipe(
    catchError((err: unknown) => {
      if (err instanceof HttpErrorResponse) {
        const errUrl = String(err.url || '');
        const errMsg = String(err.message || '');
        const isCookieCheckRedirect =
          errUrl.includes('__cookie_check.html') ||
          errUrl.includes('applet-auth-bridge') ||
          errMsg.includes('__cookie_check.html') ||
          errMsg.includes('applet-auth-bridge');

        if (isCookieCheckRedirect) {
          if (typeof window !== 'undefined') {
            try {
              const lastRefresh = Number(sessionStorage.getItem('cbt_cookie_reauth_ts') || '0');
              if (Date.now() - lastRefresh > 15000) {
                sessionStorage.setItem('cbt_cookie_reauth_ts', String(Date.now()));
                window.setTimeout(() => window.location.reload(), 600);
              }
            } catch {
              // Ignore storage restrictions in private mode
            }
          }

          return throwError(
            () =>
              new Error(
                'Sesi preview browser habis dan sedang disegarkan otomatis. Jika halaman tidak termuat ulang, klik Refresh browser lalu coba login kembali.'
              )
          );
        }
      }
      return throwError(() => err);
    })
  );
};

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes),
    provideHttpClient(withFetch(), withInterceptors([apiSessionInterceptor])),
  ],
};
