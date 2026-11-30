import { Injectable, signal } from '@angular/core';

/**
 * ¿Qué hace?: Modela la estructura de datos de una notificación emergente (toast) mostrada al usuario.
 * ¿Qué necesita y qué devuelve?: Define `id`, `mensaje` y `tipo` (`'success' | 'error' | 'info' | 'warning'`); actúa únicamente como interfaz de tipado.
 * ¿Para qué nos sirve?: Garantizar consistencia entre los avisos emitidos por `ToastService` y los elementos renderizados en `ToastContainerComponent`.
 */
export interface Toast {
  id: string;
  mensaje: string;
  tipo: 'success' | 'error' | 'info' | 'warning';
}

/**
 * ¿Qué hace?: Servicio global basado en signals que administra la cola activa de notificaciones emergentes y su eliminación automática tras 4 segundos.
 * ¿Qué necesita y qué devuelve?: Mantiene el estado en `toasts = signal<Toast[]>([])`; expone métodos públicos para mostrar y cerrar alertas.
 * ¿Para qué nos sirve?: Informar resultados de acciones, errores o advertencias en toda la aplicación sin depender de cuadros de diálogo nativos del navegador.
 */
@Injectable({
  providedIn: 'root'
})
export class ToastService {
  toasts = signal<Toast[]>([]);

  /**
   * ¿Qué hace?: Crea una notificación con identificador aleatorio, la agrega al signal `toasts` y programa su cierre automático a los 4000 ms.
   * ¿Qué necesita y qué devuelve?: Recibe `mensaje: string` y `tipo` opcional (por defecto `'info'`); devuelve `void` y actualiza `toasts`.
   * ¿Para qué nos sirve?: Centralizar la emisión y expiración temporal de todas las notificaciones visuales mostradas en la interfaz.
   */
  show(mensaje: string, tipo: 'success' | 'error' | 'info' | 'warning' = 'info') {
    const id = Math.random().toString(36).substr(2, 9);
    this.toasts.update(t => [...t, { id, mensaje, tipo }]);
    
    setTimeout(() => {
      this.remove(id);
    }, 4000);
  }

  /**
   * ¿Qué hace?: Emite una notificación de éxito invocando internamente a `show` con el tipo `'success'`.
   * ¿Qué necesita y qué devuelve?: Recibe `mensaje: string`; no devuelve valor y añade el aviso al listado reactivo.
   * ¿Para qué nos sirve?: Comunicar confirmaciones positivas en el HTML, como reservas completadas o cambios guardados correctamente.
   */
  success(mensaje: string) {
    this.show(mensaje, 'success');
  }

  /**
   * ¿Qué hace?: Emite una notificación de error invocando internamente a `show` con el tipo `'error'`.
   * ¿Qué necesita y qué devuelve?: Recibe `mensaje: string`; no devuelve valor y encola un toast de error.
   * ¿Para qué nos sirve?: Alertar de forma visible cuando ocurre una falla de validación, autenticación o comunicación con Supabase.
   */
  error(mensaje: string) {
    this.show(mensaje, 'error');
  }

  /**
   * ¿Qué hace?: Emite una notificación informativa invocando internamente a `show` con el tipo `'info'`.
   * ¿Qué necesita y qué devuelve?: Recibe `mensaje: string`; no devuelve valor y agrega el mensaje al estado reactivo.
   * ¿Para qué nos sirve?: Presentar avisos neutrales o actualizaciones de estado al usuario sin bloquear la navegación.
   */
  info(mensaje: string) {
    this.show(mensaje, 'info');
  }

  /**
   * ¿Qué hace?: Emite una notificación de advertencia invocando internamente a `show` con el tipo `'warning'`.
   * ¿Qué necesita y qué devuelve?: Recibe `mensaje: string`; no devuelve valor y registra un toast de advertencia.
   * ¿Para qué nos sirve?: Prevenir al usuario ante condiciones que requieren precaución o revisión antes de continuar.
   */
  warning(mensaje: string) {
    this.show(mensaje, 'warning');
  }

  /**
   * ¿Qué hace?: Elimina del signal `toasts` la notificación cuyo identificador coincida con el parámetro recibido.
   * ¿Qué necesita y qué devuelve?: Recibe `id: string`; no devuelve valor y actualiza el arreglo reactivo filtrando ese elemento.
   * ¿Para qué nos sirve?: Permitir tanto el cierre automático por temporizador como el descarte manual desde el botón en `ToastContainerComponent`.
   */
  remove(id: string) {
    this.toasts.update(t => t.filter(toast => toast.id !== id));
  }
}
