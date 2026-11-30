import { ApplicationConfig, provideBrowserGlobalErrorListeners, isDevMode } from '@angular/core';
import { provideRouter } from '@angular/router';
import { routes } from './app.routes';
import { provideServiceWorker } from '@angular/service-worker';

/**
 * ¿Qué hace?: Define los proveedores globales de la aplicación Angular, incluyendo listeners globales de errores, enrutamiento y registro del Service Worker PWA.
 * ¿Qué necesita y qué devuelve?: Recibe el arreglo `routes` y evalúa `!isDevMode()` para activar `ngsw-worker.js`; devuelve un objeto `ApplicationConfig`.
 * ¿Para qué nos sirve?: Centraliza la configuración de arranque que consume `bootstrapApplication` en `main.ts` para habilitar navegación y soporte offline en producción.
 */
export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes),
    provideServiceWorker('ngsw-worker.js', {
      enabled: !isDevMode(),
      registrationStrategy: 'registerWhenStable:30000'
    })
  ]
};
