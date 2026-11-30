import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ToastService } from '../../../core/services/toast';

/**
 * ¿Qué hace?: Componente standalone encargado de mostrar en pantalla la lista activa de notificaciones toast gestionadas por `ToastService`.
 * ¿Qué necesita y qué devuelve?: Inyecta `ToastService` como propiedad pública `toastService` para leer `toasts()` y ejecutar `remove(...)` desde la plantilla.
 * ¿Para qué nos sirve?: Plasmar en el HTML global las alertas flotantes de éxito, error e información con botón de cierre manual.
 */
@Component({
  selector: 'app-toast-container',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './toast-container.html',
  styleUrl: './toast-container.css'
})
export class ToastContainerComponent {
  toastService = inject(ToastService);
}
