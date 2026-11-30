import { Component, inject, OnInit, signal, computed } from '@angular/core';
import { CommonModule, DatePipe } from '@angular/common';
import { Router } from '@angular/router';
import { PropuestasService } from '../../../../../core/services/propuestas.service';
import { ToastService } from '../../../../../core/services/toast';
import { PropuestaPelicula } from '../../../../../models/propuesta.interface';

/**
 * ¿Qué hace?: Muestra y administra las propuestas de películas enviadas por los clientes, permitiendo filtrarlas, aceptarlas o rechazarlas.
 * ¿Qué necesita y qué devuelve?: Inyecta PropuestasService, Router y ToastService; gestiona los signals propuestas, loading y filtroEstado.
 * ¿Para qué nos sirve?: Revisar sugerencias de usuarios y derivar las aceptadas al formulario de creación con sus datos precargados.
 */
@Component({
  selector: 'app-gp-propuestas',
  standalone: true,
  imports: [CommonModule, DatePipe],
  templateUrl: './gp-propuestas.html'
})
export class GpPropuestasComponent implements OnInit {
  private propuestasService = inject(PropuestasService);
  private router = inject(Router);
  private toast = inject(ToastService);

  propuestas = signal<PropuestaPelicula[]>([]);
  loading = signal<boolean>(true);
  filtroEstado = signal<'todas' | 'pendiente' | 'aceptada' | 'rechazada'>('pendiente');

  /**
   * ¿Qué hace?: Cuenta cuántas propuestas cargadas en el componente se encuentran actualmente en estado 'pendiente'.
   * ¿Qué necesita y qué devuelve?: Lee el signal propuestas; devuelve un number con el total de propuestas pendientes de resolución.
   * ¿Para qué nos sirve?: Mostrar el contador dinámico en el botón de filtro "Pendientes" dentro de la vista HTML.
   */
  pendientesCount = computed(() =>
    this.propuestas().filter(p => p.estado === 'pendiente').length
  );

  /**
   * ¿Qué hace?: Filtra el arreglo de propuestas según el estado seleccionado en filtroEstado o devuelve todas si vale 'todas'.
   * ¿Qué necesita y qué devuelve?: Lee los signals filtroEstado y propuestas; devuelve un arreglo de PropuestaPelicula filtrado.
   * ¿Para qué nos sirve?: Actualizar las filas visibles de la tabla HTML según el filtro activo elegido por el administrador.
   */
  propuestasFiltradas = computed(() => {
    const estado = this.filtroEstado();
    const lista = this.propuestas();
    if (estado === 'todas') return lista;
    return lista.filter(p => p.estado === estado);
  });

  /**
   * ¿Qué hace?: Ejecuta la carga inicial de propuestas de clientes apenas se inicializa el componente.
   * ¿Qué necesita y qué devuelve?: No recibe parámetros; devuelve Promise<void> al delegar la obtención de datos a cargarPropuestas().
   * ¿Para qué nos sirve?: Poblar la tabla de propuestas de forma automática al abrir la pantalla administrativa.
   */
  async ngOnInit() {
    await this.cargarPropuestas();
  }

  /**
   * ¿Qué hace?: Obtiene todas las propuestas desde PropuestasService, controla el indicador loading y ajusta el filtro si no hay pendientes.
   * ¿Qué necesita y qué devuelve?: No recibe parámetros; devuelve Promise<void> y actualiza propuestas, loading y eventualmente filtroEstado.
   * ¿Para qué nos sirve?: Sincronizar la lista desde la nube/respaldo y mostrar el historial completo cuando ya no quedan ítems pendientes.
   */
  async cargarPropuestas() {
    this.loading.set(true);
    try {
      const data = await this.propuestasService.obtenerTodasLasPropuestas();
      this.propuestas.set(data);
      // Si no hay pendientes pero sí hay propuestas históricas, mostramos todas para que el admin vea la lista
      if (this.filtroEstado() === 'pendiente' && data.length > 0 && !data.some(p => p.estado === 'pendiente')) {
        this.filtroEstado.set('todas');
      }
    } finally {
      this.loading.set(false);
    }
  }

  /**
   * ¿Qué hace?: Marca una propuesta como 'aceptada', muestra una notificación toast y redirige a crear-pelicula con sus datos en queryParams.
   * ¿Qué necesita y qué devuelve?: Recibe p (PropuestaPelicula a aprobar); devuelve Promise<void> y navega enviando título, sinopsis, motivo e id.
   * ¿Para qué nos sirve?: Aprobar la solicitud del cliente y precargar automáticamente el alta de la película correspondiente.
   */
  async aceptarPropuesta(p: PropuestaPelicula) {
    try {
      await this.propuestasService.actualizarEstadoPropuesta(p, 'aceptada');
      this.toast.success(`Propuesta "${p.titulo}" aceptada. Redirigiendo a Crear Película...`);
      this.router.navigate(['/admin/peliculas/crear-pelicula'], {
        queryParams: {
          titulo: p.titulo,
          sinopsis: p.descripcion,
          motivo: p.motivo,
          propuestaId: p.id
        }
      });
    } catch (e: any) {
      this.toast.error(e.message || 'Error al aceptar la propuesta');
    }
  }

  /**
   * ¿Qué hace?: Pide confirmación, actualiza el estado de la propuesta a 'rechazada', notifica al usuario y recarga el listado.
   * ¿Qué necesita y qué devuelve?: Recibe p (PropuestaPelicula a descartar); devuelve Promise<void> tras persistir el rechazo o mostrar error toast.
   * ¿Para qué nos sirve?: Gestionar la baja lógica de sugerencias rechazadas manteniendo actualizado el estado de la tabla y las notificaciones.
   */
  async rechazarPropuesta(p: PropuestaPelicula) {
    if (!confirm(`¿Seguro que querés rechazar la propuesta "${p.titulo}"?`)) return;
    try {
      await this.propuestasService.actualizarEstadoPropuesta(p, 'rechazada');
      this.toast.info(`Propuesta "${p.titulo}" rechazada.`);
      await this.cargarPropuestas();
    } catch (e: any) {
      this.toast.error(e.message || 'Error al rechazar la propuesta');
    }
  }
}
