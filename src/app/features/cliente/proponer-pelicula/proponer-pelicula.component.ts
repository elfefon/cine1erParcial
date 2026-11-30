import { Component, inject, OnInit, signal, effect } from '@angular/core';
import { CommonModule, DatePipe } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { AuthService } from '../../../core/services/auth.service';
import { PropuestasService } from '../../../core/services/propuestas.service';
import { ToastService } from '../../../core/services/toast';
import { PropuestaPelicula } from '../../../models/propuesta.interface';

/**
 * ¿Qué hace?: Gestiona el envío de propuestas de nuevas películas por parte del cliente y muestra su propuesta pendiente e historial previo.
 * ¿Qué necesita y qué devuelve?: Recibe: `FormBuilder`, `AuthService`, `PropuestasService` y `ToastService`. Devuelve: formulario reactivo `propuestaForm` y señales de estado.
 * ¿Para qué nos sirve?: Permitir que los clientes sugieran títulos para la cartelera restringiendo a una propuesta pendiente a la vez.
 */
@Component({
  selector: 'app-proponer-pelicula',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, DatePipe],
  templateUrl: './proponer-pelicula.component.html',
  styleUrl: './proponer-pelicula.component.css'
})
export class ProponerPeliculaComponent implements OnInit {
  private fb = inject(FormBuilder);
  authService = inject(AuthService);
  private propuestasService = inject(PropuestasService);
  private toast = inject(ToastService);

  loading = signal<boolean>(true);
  enviando = signal<boolean>(false);
  propuestaPendiente = signal<PropuestaPelicula | null>(null);
  historialPropuestas = signal<PropuestaPelicula[]>([]);

  propuestaForm = this.fb.nonNullable.group({
    titulo: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(120)]],
    descripcion: ['', [Validators.required, Validators.minLength(10), Validators.maxLength(600)]],
    motivo: ['', [Validators.required, Validators.minLength(10), Validators.maxLength(600)]]
  });

  /**
   * ¿Qué hace?: Registra un `effect` reactivo que recarga el estado de propuestas cada vez que el usuario autenticado queda disponible o cambia.
   * ¿Qué necesita y qué devuelve?: Recibe: señal `authService.usuarioActual()`. Devuelve: sin retorno (`void`); invoca `cargarEstadoPropuestas(user.id)` si hay ID.
   * ¿Para qué nos sirve?: Mantener sincronizada la vista cuando la sesión termina de hidratarse después de montar el componente.
   */
  constructor() {
    effect(() => {
      const user = this.authService.usuarioActual();
      if (user?.id) {
        this.cargarEstadoPropuestas(user.id);
      }
    });
  }

  /**
   * ¿Qué hace?: Verifica la carga inicial de sesión al entrar al componente y consulta las propuestas del usuario si está autenticado.
   * ¿Qué necesita y qué devuelve?: Recibe: usuario devuelto por `authService.ensureSessionLoaded()`. Devuelve: `Promise<void>`; carga propuestas o apaga `loading`.
   * ¿Para qué nos sirve?: Garantizar que la pantalla muestre inmediatamente una propuesta activa en revisión o habilite el formulario sin spinner bloqueado.
   */
  async ngOnInit() {
    const user = await this.authService.ensureSessionLoaded();
    if (user?.id) {
      await this.cargarEstadoPropuestas(user.id);
    } else {
      this.loading.set(false);
    }
  }

  /**
   * ¿Qué hace?: Consulta todas las propuestas del cliente y separa la propuesta con estado `'pendiente'` de su historial ya evaluado.
   * ¿Qué necesita y qué devuelve?: Recibe: `userIdParam` opcional (toma `usuarioActual()?.id` si falta). Devuelve: `Promise<void>`; actualiza `propuestaPendiente`, `historialPropuestas` y `loading`.
   * ¿Para qué nos sirve?: Alternar en el HTML entre la tarjeta de bloqueo por propuesta activa y el formulario para enviar una nueva sugerencia.
   */
  async cargarEstadoPropuestas(userIdParam?: string) {
    const userId = userIdParam || this.authService.usuarioActual()?.id;
    if (!userId) {
      this.loading.set(false);
      return;
    }

    this.loading.set(true);
    try {
      const todas = await this.propuestasService.obtenerPropuestasPorUsuario(userId);
      const activa = todas.find(p => p.estado === 'pendiente') || null;
      this.propuestaPendiente.set(activa);
      this.historialPropuestas.set(todas.filter(p => p.estado !== 'pendiente'));
    } catch (e) {
      console.error(e);
    } finally {
      this.loading.set(false);
    }
  }

  /**
   * ¿Qué hace?: Valida el formulario y la sesión del usuario, envía la propuesta a través de `PropuestasService` y actualiza el estado visual.
   * ¿Qué necesita y qué devuelve?: Recibe: campos `titulo`, `descripcion` y `motivo` de `propuestaForm`. Devuelve: `Promise<void>`; fija `propuestaPendiente`, resetea el form y muestra toast.
   * ¿Para qué nos sirve?: Persistir nuevas sugerencias válidas respetando las validaciones de negocio (no repetir cartelera ni superar 1 pendiente por usuario).
   */
  async enviarPropuesta() {
    if (this.propuestaForm.invalid) {
      this.propuestaForm.markAllAsTouched();
      return;
    }

    const user = await this.authService.ensureSessionLoaded();
    if (!user) {
      this.toast.error('Debés iniciar sesión para enviar una propuesta.');
      return;
    }

    this.enviando.set(true);
    try {
      const raw = this.propuestaForm.getRawValue();
      const creada = await this.propuestasService.enviarPropuesta({
        user_id: user.id,
        usuario_nombre: user.nombre,
        titulo: raw.titulo,
        descripcion: raw.descripcion,
        motivo: raw.motivo
      });

      this.propuestaPendiente.set(creada);
      this.propuestaForm.reset();
      this.toast.success('¡Tu propuesta fue enviada a la administración del cine!');
    } catch (e: any) {
      this.toast.error(e.message || 'No se pudo enviar la propuesta.');
    } finally {
      this.enviando.set(false);
    }
  }
}
