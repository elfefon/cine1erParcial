/**
 * ¿Qué hace?: Arranca la aplicación Angular en el navegador inicializando el componente raíz `App` con la configuración global `appConfig` y registra en consola cualquier error de arranque.
 * ¿Qué necesita y qué devuelve?: Recibe la clase `App` y el objeto `appConfig`; devuelve una promesa cuyo rechazo se captura con `.catch(...)`.
 * ¿Para qué nos sirve?: Es el punto de entrada principal que monta toda la SPA del cine sobre el documento HTML.
 */
import { bootstrapApplication } from '@angular/platform-browser';
import { appConfig } from './app/app.config';
import { App } from './app/app';

bootstrapApplication(App, appConfig)
  .catch((err) => console.error(err));
