import { Component, OnInit, inject, signal, computed, effect } from '@angular/core';
import { PeliculasStateService } from '../../services/peliculas-state.service';
import { ModificarFuncion } from '../../../home/modificar-funcion/modificar-funcion';
import { CommonModule } from '@angular/common';
import { WaitlistService } from '../../../../../core/services/waitlist.service';
import { ToastService } from '../../../../../core/services/toast.service';

/**
 * ¿Qué hace?: Lista las funciones programadas con búsqueda, visualización de lista de espera, edición modal y cancelación completa con reembolso.
 * ¿Qué necesita y qué devuelve?: Inyecta PeliculasStateService, WaitlistService y ToastService; administra filtro, funcionEdit, conteoEspera y cancelandoId.
 * ¿Para qué nos sirve?: Supervisar horarios, cantidad de usuarios en espera y operar modificaciones o cancelaciones masivas de funciones.
 */
@Component({
  selector: 'app-gp-ver-funciones',
  standalone: true,
  imports: [ModificarFuncion, CommonModule],
  templateUrl: './gp-ver-funciones.html'
})
export class GpVerFuncionesComponent implements OnInit {
  state = inject(PeliculasStateService);
  waitlistService = inject(WaitlistService);
  private toastService = inject(ToastService);
  
  filtro = signal('');
  funcionEdit = signal<any>(null);
  conteoEspera = signal<Record<string, number>>({});
  cancelandoId = signal<string | null>(null);

  /**
   * ¿Qué hace?: Registra un effect reactivo que recarga los conteos de lista de espera cada vez que cambia el signal state.funciones.
   * ¿Qué necesita y qué devuelve?: Observa el signal state.funciones(); no devuelve valor y dispara cargarConteosEspera con los IDs vigentes.
   * ¿Para qué nos sirve?: Mantener actualizado automáticamente el badge de personas en espera sin depender de llamadas manuales tras recargas de estado.
   */
  constructor() {
    effect(() => {
      const funcs = this.state.funciones();
      if (funcs.length > 0) {
        this.cargarConteosEspera(funcs.map(f => f.id));
      }
    });
  }

  /**
   * ¿Qué hace?: Solicita los conteos de lista de espera al inicializar el componente si las funciones ya están cargadas en el servicio.
   * ¿Qué necesita y qué devuelve?: Lee state.funciones(); devuelve Promise<void> tras invocar cargarConteosEspera cuando existen funciones.
   * ¿Para qué nos sirve?: Asegurar que los contadores de lista de espera aparezcan poblados de inmediato al abrir la tabla de funciones.
   */
  async ngOnInit() {
    const funcs = this.state.funciones();
    if (funcs.length > 0) {
      await this.cargarConteosEspera(funcs.map(f => f.id));
    }
  }

  /**
   * ¿Qué hace?: Consulta al WaitlistService cuántos usuarios esperan por cada función y almacena el diccionario resultante.
   * ¿Qué necesita y qué devuelve?: Recibe ids (arreglo de strings de showtime_id); devuelve Promise<void> y actualiza el signal conteoEspera.
   * ¿Para qué nos sirve?: Mostrar en cada fila de la tabla el número exacto de clientes anotados en lista de espera.
   */
  async cargarConteosEspera(ids: string[]) {
    const conteos = await this.waitlistService.obtenerConteoEsperaPorFunciones(ids);
    this.conteoEspera.set(conteos);
  }

  /**
   * ¿Qué hace?: Filtra las funciones programadas por coincidencia parcial en el nombre de la película o en el nombre de la sala.
   * ¿Qué necesita y qué devuelve?: Lee los signals filtro y state.funciones; devuelve un arreglo reactivo con las funciones coincidentes.
   * ¿Para qué nos sirve?: Reducir en tiempo real las filas visibles de la tabla HTML según la búsqueda del administrador.
   */
  filtradas = computed(() => {
    const s = this.filtro().toLowerCase();
    if (!s) return this.state.funciones();
    return this.state.funciones().filter(f => 
      f.movies?.nombre?.toLowerCase().includes(s) || f.rooms?.nombre?.toLowerCase().includes(s)
    );
  });

  /**
   * ¿Qué hace?: Toma el texto ingresado en el buscador de funciones y lo guarda en el signal filtro.
   * ¿Qué necesita y qué devuelve?: Recibe e (Event del input HTML); no devuelve valor y actualiza el signal filtro.
   * ¿Para qué nos sirve?: Desencadenar la actualización reactiva del listado filtradas mientras el usuario escribe.
   */
  onBuscar(e: Event) { this.filtro.set((e.target as HTMLInputElement).value); }
  
  /**
   * ¿Qué hace?: Cierra el modal de edición de función, recarga funciones y conteos de espera desde Supabase y registra la auditoría.
   * ¿Qué necesita y qué devuelve?: No recibe parámetros; devuelve Promise<void> y ejecuta UPDATE_SHOWTIME al finalizar la recarga.
   * ¿Para qué nos sirve?: Reflejar los cambios guardados desde app-modificar-funcion en la tabla y mantener consistentes los datos de espera.
   */
  async onSaved() {
    this.funcionEdit.set(null);
    await this.state.cargarFunciones();
    const funcs = this.state.funciones();
    await this.cargarConteosEspera(funcs.map(f => f.id));
    await this.state.registrarAccion('UPDATE_SHOWTIME');
  }

  /**
   * ¿Qué hace?: Solicita confirmación y motivo, bloquea el botón de la fila y ejecuta la cancelación completa con reembolso atómico vía WaitlistService.
   * ¿Qué necesita y qué devuelve?: Recibe funcion (objeto función a cancelar); devuelve Promise<void>, muestra toast de éxito/error y recarga funciones si aplica.
   * ¿Para qué nos sirve?: Cancelar funciones ante imprevistos devolviendo el 100% del dinero a compradores, liberando butacas y notificándoles para reubicarse.
   */
  async cancelarFuncionCompleta(funcion: any) {
    const motivo = prompt(
      `¿Seguro que deseás CANCELAR la función de "${funcion.movies?.nombre}" (${funcion.rooms?.nombre})?\n\n` +
      `Se acreditará de forma ATÓMICA el 100% del monto (entradas + candy) a todos los compradores, se liberarán las butacas y se les notificará para reubicarse en otra función.\n\n` +
      `Ingresá el motivo de la cancelación:`,
      'Problema técnico en la sala'
    );
    if (motivo === null) return;

    this.cancelandoId.set(funcion.id);
    try {
      const res = await this.waitlistService.cancelarFuncionCompletaPorCine(
        funcion.id,
        motivo.trim() || 'Problema técnico en la sala'
      );
      if (res.ok) {
        this.toastService.success(res.mensaje);
        await this.state.cargarFunciones();
      } else {
        this.toastService.error(res.mensaje);
      }
    } finally {
      this.cancelandoId.set(null);
    }
  }
}
