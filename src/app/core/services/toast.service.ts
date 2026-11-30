/**
 * ¿Qué hace?: Archivo barril que reexporta `ToastService` y el tipo `Toast` desde el módulo `./toast`.
 * ¿Qué necesita y qué devuelve?: Toma las exportaciones de `./toast` y las expone sin añadir lógica ni estado adicional.
 * ¿Para qué nos sirve?: Mantener compatibilidad con los imports que referencian `toast.service` evitando duplicar la implementación del servicio.
 */
export { ToastService } from './toast';
export type { Toast } from './toast';
