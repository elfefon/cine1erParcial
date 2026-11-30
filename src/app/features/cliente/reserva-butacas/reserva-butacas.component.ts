import { Component, inject, signal, computed, OnInit, OnDestroy } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { CommonModule } from '@angular/common';
import { SupabaseService } from '../../../core/services/supabase.service';
import { AuthService } from '../../../core/services/auth.service';
import { CartService } from '../../../core/services/cart.service';
import { WaitlistService } from '../../../core/services/waitlist.service';
import { ToastService } from '../../../core/services/toast.service';
import { Pelicula } from '../../../models/pelicula.interface';
import { WaitlistEntry } from '../../../models/waitlist.interface';
import { MapaButacasComponent, ButacaItem } from '../../../shared/components/mapa-butacas/mapa-butacas.component';

/**
 * ¿Qué hace?: Define el modelo local de cada asiento de la sala durante la reserva del usuario.
 * ¿Qué necesita y qué devuelve?: Contiene `id`, `numero_butaca`, `fila`, `columna`, `tipo_butaca` y su `estado` (`'libre' | 'seleccionada' | 'ocupada'`).
 * ¿Para qué nos sirve?: Tipar la señal `butacas` que combina la estructura de `seats` con reservas y bloqueos temporales en sala.
 */
interface Butaca {
  id: string; // uuid de seats
  numero_butaca: string;
  fila: string;
  columna: number;
  tipo_butaca: string;
  estado: 'libre' | 'seleccionada' | 'ocupada';
}

/**
 * ¿Qué hace?: Controla el mapa interactivo de butacas, bloqueos en tiempo real, lista de espera de 15 minutos y agregado de entradas al carrito.
 * ¿Qué necesita y qué devuelve?: Recibe: parámetros de ruta (`id`, `showtime`, `reubicar`) y servicios Supabase, Auth, Cart, Waitlist y Toast. Devuelve: señales reactivas para vista y compra.
 * ¿Para qué nos sirve?: Evitar doble reserva simultánea con `locked_seats` y respetar la prioridad FIFO de la lista de espera en funciones agotadas.
 */
@Component({
  selector: 'app-reserva-butacas',
  standalone: true,
  imports: [CommonModule, MapaButacasComponent],
  templateUrl: './reserva-butacas.component.html',
  styleUrl: './reserva-butacas.component.css'
})
export class ReservaButacasComponent implements OnInit, OnDestroy {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private supabase = inject(SupabaseService);
  auth = inject(AuthService);
  private cart = inject(CartService);
  private waitlistService = inject(WaitlistService);
  private toastService = inject(ToastService);

  peliculaId = signal<string>('');
  pelicula = signal<Pelicula | null>(null);
  showtimeId = signal<string>('');
  showtimeRaw = signal<any>(null);
  modoReubicacion = signal(false);

  butacas = signal<Butaca[]>([]);
  colaEspera = signal<WaitlistEntry[]>([]);
  procesandoWaitlist = signal(false);

  warningPreventa = signal('');
  mensajeExito = signal('');
  loading = signal(false);

  private realtimeChannel: any;
  private timerWaitlist: any;
  private myLockedSeatIds: string[] = [];

  /**
   * ¿Qué hace?: Calcula la cantidad de butacas que siguen disponibles (en estado `'libre'` o `'seleccionada'`).
   * ¿Qué necesita y qué devuelve?: Recibe: señal `butacas()`. Devuelve: `number` con el total de asientos no ocupados por terceros.
   * ¿Para qué nos sirve?: Consultar de forma reactiva cuántos lugares quedan disponibles en la función actual.
   */
  butacasLibresCount = computed(() => {
    return this.butacas().filter(b => b.estado === 'libre' || b.estado === 'seleccionada').length;
  });

  /**
   * ¿Qué hace?: Evalúa si todas las butacas cargadas de la sala están en estado `'ocupada'`.
   * ¿Qué necesita y qué devuelve?: Recibe: señal `butacas()`. Devuelve: `boolean` (`false` si el arreglo está vacío o si hay al menos una libre o seleccionada).
   * ¿Para qué nos sirve?: Activar en el HTML el bloque de función agotada para que los clientes puedan anotarse en la lista de espera.
   */
  funcionAgotada = computed(() => {
    const lista = this.butacas();
    if (lista.length === 0) return false;
    return lista.every(b => b.estado === 'ocupada');
  });

  /**
   * ¿Qué hace?: Busca la entrada activa del usuario autenticado dentro de la cola de espera de la función.
   * ¿Qué necesita y qué devuelve?: Recibe: `auth.usuarioActual()` y `colaEspera()`. Devuelve: `WaitlistEntry | null` si el usuario está inscripto.
   * ¿Para qué nos sirve?: Mostrar en pantalla la posición en cola, el contador de la ventana de 15 minutos y el botón para abandonar la espera.
   */
  miEntradaEspera = computed<WaitlistEntry | null>(() => {
    const user = this.auth.usuarioActual();
    if (!user) return null;
    return this.colaEspera().find(e => e.user_id === user.id) || null;
  });

  /**
   * ¿Qué hace?: Determina si existe un turno `'notificado'` en la lista de espera asignado a otro usuario distinto del actual.
   * ¿Qué necesita y qué devuelve?: Recibe: `colaEspera()` y `auth.usuarioActual()`. Devuelve: `boolean` verdadero cuando otra persona tiene prioridad vigente.
   * ¿Para qué nos sirve?: Controlar la ventana de 15 min de lista de espera impidiendo que otros compradores tomen las butacas liberadas mientras dure el turno.
   */
  turnoReservadoParaOtro = computed<boolean>(() => {
    const user = this.auth.usuarioActual();
    const notificado = this.colaEspera().find(e => e.estado === 'notificado');
    if (!notificado) return false;
    return !user || notificado.user_id !== user.id;
  });

  /**
   * ¿Qué hace?: Obtiene el precio base configurado para la función o utiliza `5000` como tarifa predeterminada.
   * ¿Qué necesita y qué devuelve?: Recibe: señal `showtimeRaw()`. Devuelve: `number` con el valor base por entrada estándar.
   * ¿Para qué nos sirve?: Servir como referencia para calcular los importes según tipo de butaca y enviarlos al carrito.
   */
  precioBase = computed(() => {
    return this.showtimeRaw()?.precio_base || 5000;
  });

  /**
   * ¿Qué hace?: Cuenta cuántas butacas tiene marcadas actualmente como `'seleccionada'` el usuario.
   * ¿Qué necesita y qué devuelve?: Recibe: señal `butacas()`. Devuelve: `number` con la cantidad de asientos seleccionados.
   * ¿Para qué nos sirve?: Mostrar el contador en el resumen de entradas y habilitar o deshabilitar el botón de ir al carrito.
   */
  butacasSeleccionadasCount = computed(() => {
    return this.butacas().filter(b => b.estado === 'seleccionada').length;
  });

  /**
   * ¿Qué hace?: Suma el subtotal de todas las butacas seleccionadas aplicando multiplicadores por categoría (x2 VIP, x1.5 discapacitado, x1 estándar).
   * ¿Qué necesita y qué devuelve?: Recibe: `butacas()` seleccionadas y `precioBase()`. Devuelve: `number` con el monto total calculado.
   * ¿Para qué nos sirve?: Actualizar el precio total en vivo en el resumen y transferirlo al carrito al confirmar las butacas.
   */
  total = computed(() => {
    let sum = 0;
    const base = this.precioBase();
    this.butacas().filter(b => b.estado === 'seleccionada').forEach(b => {
      const tipo = (b.tipo_butaca || '').toLowerCase();
      if (tipo === 'vip') sum += base * 2;
      else if (tipo === 'discapacitado' || tipo === 'discapacitados') sum += base * 1.5;
      else sum += base;
    });
    return sum;
  });

  /**
   * ¿Qué hace?: Lee parámetros de ruta (`id` y `reubicar`), carga los datos de sala/función e inicia un intervalo de 30 s para refrescar la lista de espera.
   * ¿Qué necesita y qué devuelve?: Recibe: `ActivatedRoute` snapshot. Devuelve: `Promise<void>`; inicializa la vista y registra `timerWaitlist`.
   * ¿Para qué nos sirve?: Cargar el estado de la sala al entrar y mantener sincronizada periódicamente la rotación de turnos expirados en waitlist.
   */
  async ngOnInit() {
    this.peliculaId.set(this.route.snapshot.paramMap.get('id') || '');
    this.modoReubicacion.set(this.route.snapshot.queryParamMap.get('reubicar') === 'true');
    await this.cargarDatos();

    this.timerWaitlist = setInterval(() => {
      if (this.showtimeId()) {
        this.cargarListaEspera();
      }
    }, 30000);
  }

  /**
   * ¿Qué hace?: Consulta película, función (`showtimes`), butacas (`seats`), reservas (`seat_reservations`) y bloqueos (`locked_seats`) para armar el plano e iniciar Realtime.
   * ¿Qué necesita y qué devuelve?: Recibe: `peliculaId()` y query param `showtime`. Devuelve: `Promise<void>`; hidrata señales, valida advertencia de preventa y ordena `butacas`.
   * ¿Para qué nos sirve?: Construir el estado exacto de disponibilidad de cada asiento (conservando bloqueos propios previos) antes de habilitar clics.
   */
  async cargarDatos() {
    const resPeli = await this.supabase.client.from('movies').select('*').eq('id', this.peliculaId()).single();
    if (resPeli.data) {
      this.pelicula.set(resPeli.data);
    }

    const showtimeParam = this.route.snapshot.queryParamMap.get('showtime');

    let query = this.supabase.client.from('showtimes').select('*');
    if (showtimeParam) {
      query = query.eq('id', showtimeParam);
    } else {
      query = query.eq('movie_id', this.peliculaId()).gt('fecha_hora', new Date().toISOString()).order('fecha_hora', { ascending: true }).limit(1);
    }
    
    const resShowtime = await query.single();
    if (!resShowtime.data) return;
    
    const showtime = resShowtime.data;

    // No se puede comprar una función que ya comenzó o ya pasó
    if (new Date(showtime.fecha_hora).getTime() <= Date.now()) {
      this.toastService.error('Esta función ya comenzó o finalizó. Elegí otra función disponible.');
      this.router.navigate(['/pelicula', this.peliculaId()]);
      return;
    }
    this.showtimeId.set(showtime.id);
    this.showtimeRaw.set(showtime);

    // es_preventa puede no existir como columna: si falta, se deduce por el estreno de la película
    const estrenoFuturo = !!resPeli.data?.fecha_estreno && new Date(resPeli.data.fecha_estreno).getTime() > Date.now();
    if (showtime.es_preventa ?? estrenoFuturo) {
      const showDate = new Date(showtime.fecha_hora);
      const now = new Date();
      const diffDays = (showDate.getTime() - now.getTime()) / (1000 * 3600 * 24);
      if (diffDays > 10) {
        this.warningPreventa.set('Las entradas en preventa no admiten reembolso de puntos.');
      }
    }

    const resSeats = await this.supabase.client.from('seats').select('*').eq('room_id', showtime.room_id);
    const dbSeats = resSeats.data || [];

    const resReservations = await this.supabase.client
      .from('seat_reservations')
      .select('seat_id, tickets!inner(estado)')
      .eq('showtime_id', showtime.id)
      .neq('tickets.estado', 'cancelado');
    const occupiedSeatIds = (resReservations.data || []).map(r => r.seat_id);

    const resLocks = await this.supabase.client.from('locked_seats').select('seat_id, user_id').eq('showtime_id', showtime.id);
    const lockedSeats = resLocks.data || [];
    
    const currentUser = this.auth.usuarioActual();
    
    lockedSeats.forEach(l => {
      if (currentUser && l.user_id === currentUser.id) {
        this.myLockedSeatIds.push(l.seat_id);
      } else {
        occupiedSeatIds.push(l.seat_id);
      }
    });

    const mappedButacas: Butaca[] = dbSeats.map(seat => ({
      id: seat.id,
      numero_butaca: seat.numero_butaca || seat.seat_number || `${seat.fila || ''}${seat.columna || ''}`,
      fila: seat.fila || '',
      columna: seat.columna || 0,
      tipo_butaca: seat.tipo_butaca || 'estandar',
      estado: occupiedSeatIds.includes(seat.id) ? 'ocupada' : (this.myLockedSeatIds.includes(seat.id) ? 'seleccionada' : 'libre')
    }));

    mappedButacas.sort((a, b) => (a.fila || '').localeCompare(b.fila || '') || a.columna - b.columna);
    this.butacas.set(mappedButacas);
    
    await this.cargarListaEspera();
    this.iniciarRealtime();
  }

  /**
   * ¿Qué hace?: Solicita a `WaitlistService` la cola ordenada de espera vigente para la función actual.
   * ¿Qué necesita y qué devuelve?: Recibe: `showtimeId()`. Devuelve: `Promise<void>`; actualiza el signal `colaEspera`.
   * ¿Para qué nos sirve?: Mantener al día posiciones, turnos notificados de 15 minutos y bloqueos de espera en pantalla.
   */
  async cargarListaEspera() {
    if (!this.showtimeId()) return;
    const cola = await this.waitlistService.obtenerColaPorFuncion(this.showtimeId());
    this.colaEspera.set(cola);
  }

  /**
   * ¿Qué hace?: Verifica si hay sesión activa (si no, redirige a `/login`), solicita permiso push e inscribe al usuario en la lista de espera de la función.
   * ¿Qué necesita y qué devuelve?: Recibe: `auth.usuarioActual()` y `showtimeId()`. Devuelve: `Promise<void>`; gestiona `procesandoWaitlist`, muestra toast y recarga `colaEspera`.
   * ¿Para qué nos sirve?: Permitir que el cliente quede registrado en orden FIFO para ser notificado si se liberan lugares en una función agotada.
   */
  async anotarseEnListaEspera() {
    const user = this.auth.usuarioActual();
    if (!user) {
      this.toastService.warning('Debés iniciar sesión para anotarte en la lista de espera.');
      this.router.navigate(['/login']);
      return;
    }

    await this.waitlistService.solicitarPermisoPush();
    this.procesandoWaitlist.set(true);
    try {
      const res = await this.waitlistService.inscribirseEnListaEspera(this.showtimeId());
      if (res.ok) {
        this.toastService.success(res.mensaje);
        await this.cargarListaEspera();
      } else {
        this.toastService.warning(res.mensaje);
      }
    } finally {
      this.procesandoWaitlist.set(false);
    }
  }

  /**
   * ¿Qué hace?: Pide confirmación al usuario y cancela su participación vigente en la lista de espera de esta función.
   * ¿Qué necesita y qué devuelve?: Recibe: `miEntradaEspera()` y `showtimeId()`. Devuelve: `Promise<void>`; notifica con toast y refresca la cola de espera.
   * ¿Para qué nos sirve?: Permitir renunciar a la espera o al turno activo de 15 minutos para que la prioridad pase al siguiente usuario.
   */
  async salirDeListaEspera() {
    const entrada = this.miEntradaEspera();
    if (!entrada) return;
    if (!confirm('¿Seguro que querés salir de la lista de espera para esta función?')) return;

    this.procesandoWaitlist.set(true);
    try {
      const res = await this.waitlistService.salirDeListaEspera(entrada.id, this.showtimeId());
      if (res.ok) {
        this.toastService.info(res.mensaje);
        await this.cargarListaEspera();
      } else {
        this.toastService.error(res.mensaje);
      }
    } finally {
      this.procesandoWaitlist.set(false);
    }
  }

  /**
   * ¿Qué hace?: Abre un canal de Supabase Realtime sobre `locked_seats` y `seat_reservations` filtrado por `showtime_id` para escuchar eventos `INSERT` y `DELETE`.
   * ¿Qué necesita y qué devuelve?: Recibe: `showtimeId()`. Devuelve: sin retorno (`void`); guarda el canal en `realtimeChannel` y actualiza `butacas` y lista de espera en vivo.
   * ¿Para qué nos sirve?: Sincronizar en tiempo real cuando otros usuarios bloquean, liberan o compran asientos y actualizar la waitlist al instante.
   */
  iniciarRealtime() {
    const showtime = this.showtimeId();
    if (!showtime) return;
    
    this.realtimeChannel = this.supabase.client
      .channel(`locked_seats_${showtime}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'locked_seats', filter: `showtime_id=eq.${showtime}` }, payload => {
        const newLock = payload.new as any;
        const currentUser = this.auth.usuarioActual();
        if (!currentUser || newLock.user_id !== currentUser.id) {
          this.butacas.update(lista => {
            const b = lista.find(item => item.id === newLock.seat_id);
            if (b) b.estado = 'ocupada';
            return [...lista];
          });
        }
      })
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'locked_seats', filter: `showtime_id=eq.${showtime}` }, payload => {
        const oldLock = payload.old as any;
        this.butacas.update(lista => {
          const b = lista.find(item => item.id === oldLock.seat_id);
          if (b && b.estado === 'ocupada') b.estado = 'libre';
          return [...lista];
        });
        this.cargarListaEspera();
      })
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'seat_reservations', filter: `showtime_id=eq.${showtime}` }, payload => {
        const newRes = payload.new as any;
        this.butacas.update(lista => {
          const b = lista.find(item => item.id === newRes.seat_id);
          if (b) b.estado = 'ocupada';
          return [...lista];
        });
        this.cargarListaEspera();
      })
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'seat_reservations', filter: `showtime_id=eq.${showtime}` }, payload => {
        const oldRes = payload.old as any;
        this.butacas.update(lista => {
          const b = lista.find(item => item.id === oldRes.seat_id);
          if (b) b.estado = 'libre';
          return [...lista];
        });
        this.cargarListaEspera();
      })
      .subscribe();
  }

  /**
   * ¿Qué hace?: Limpia el intervalo de refresco de espera, remueve el canal Realtime y elimina en `locked_seats` las butacas bloqueadas por este usuario.
   * ¿Qué necesita y qué devuelve?: Recibe: `timerWaitlist`, `realtimeChannel`, `myLockedSeatIds` y `auth.usuarioActual()`. Devuelve: `Promise<void>`; libera recursos y bloqueos propios.
   * ¿Para qué nos sirve?: Evitar fugas de memoria y liberar butacas bloqueadas en `ngOnDestroy` cuando el cliente sale de la pantalla de reserva.
   */
  async ngOnDestroy() {
    if (this.timerWaitlist) {
      clearInterval(this.timerWaitlist);
    }
    if (this.realtimeChannel) {
      this.supabase.client.removeChannel(this.realtimeChannel);
    }
    const currentUser = this.auth.usuarioActual();
    if (currentUser && this.myLockedSeatIds.length > 0) {
      await this.supabase.client.from('locked_seats').delete()
        .eq('showtime_id', this.showtimeId())
        .eq('user_id', currentUser.id)
        .in('seat_id', this.myLockedSeatIds);
    }
  }

  /**
   * ¿Qué hace?: Adapta la lista interna de `butacas()` al formato `ButacaItem[]` requerido por el componente hijo `MapaButacasComponent`.
   * ¿Qué necesita y qué devuelve?: Recibe: señal `butacas()`. Devuelve: `ButacaItem[]` con la propiedad booleana `ocupada` derivada de `estado === 'ocupada'`.
   * ¿Para qué nos sirve?: Desacoplar la representación interna de estados de reserva respecto al componente visual reutilizable del mapa de sala.
   */
  butacasParaMapa = computed<ButacaItem[]>(() => {
    return this.butacas().map(b => ({
      id: b.id,
      numero_butaca: b.numero_butaca,
      fila: b.fila,
      columna: b.columna,
      tipo_butaca: b.tipo_butaca,
      ocupada: b.estado === 'ocupada'
    }));
  });

  /**
   * ¿Qué hace?: Extrae los identificadores UUID de las butacas que el usuario tiene en estado `'seleccionada'`.
   * ¿Qué necesita y qué devuelve?: Recibe: señal `butacas()`. Devuelve: `string[]` con los IDs seleccionados actualmente.
   * ¿Para qué nos sirve?: Pasar al componente `MapaButacasComponent` la lista exacta de asientos que debe resaltar como seleccionados.
   */
  butacasSeleccionadasIds = computed<string[]>(() => {
    return this.butacas().filter(b => b.estado === 'seleccionada').map(b => b.id);
  });

  /**
   * ¿Qué hace?: Alterna el estado entre `'libre'` y `'seleccionada'` de una butaca, validando sesión y prioridad de waitlist, y sincroniza el bloqueo en `locked_seats`.
   * ¿Qué necesita y qué devuelve?: Recibe: `butaca` (`{ id: string }`). Devuelve: `Promise<void>`; actualiza `butacas`, `myLockedSeatIds` y la tabla `locked_seats` (o revierte si hay colisión).
   * ¿Para qué nos sirve?: Bloquear temporalmente el asiento elegido en base de datos para impedir que otro usuario lo reserve al mismo tiempo.
   */
  async toggleButaca(butaca: { id: string }) {
    const user = this.auth.usuarioActual();
    if (!user) {
      alert('Debes iniciar sesión para seleccionar butacas (el bloqueo en tiempo real requiere tu usuario).');
      this.router.navigate(['/login']);
      return;
    }

    if (this.turnoReservadoParaOtro()) {
      this.toastService.warning('Las butacas liberadas están reservadas durante 15 minutos para el primer usuario en la lista de espera.');
      return;
    }

    let aSeleccionar = false;
    const bActual = this.butacas().find(item => item.id === butaca.id);
    if (!bActual || bActual.estado === 'ocupada') return;

    if (bActual.estado === 'libre') aSeleccionar = true;

    this.butacas.update(lista => {
      const b = lista.find(item => item.id === butaca.id);
      if (b && b.estado !== 'ocupada') {
        b.estado = aSeleccionar ? 'seleccionada' : 'libre';
      }
      return [...lista]; 
    });

    if (aSeleccionar) {
      const { error } = await this.supabase.client.from('locked_seats').insert({
        showtime_id: this.showtimeId(),
        seat_id: butaca.id,
        user_id: user.id
      });
      if (error) {
        alert('Esta butaca acaba de ser reservada por otra persona.');
        this.butacas.update(lista => {
          const b = lista.find(item => item.id === butaca.id);
          if (b) b.estado = 'ocupada';
          return [...lista]; 
        });
      } else {
        this.myLockedSeatIds.push(butaca.id);
      }
    } else {
      this.myLockedSeatIds = this.myLockedSeatIds.filter(id => id !== butaca.id);
      await this.supabase.client.from('locked_seats').delete()
        .eq('showtime_id', this.showtimeId())
        .eq('seat_id', butaca.id)
        .eq('user_id', user.id);
    }
  }

  /**
   * ¿Qué hace?: Verifica que haya butacas seleccionadas, controla la restricción de edad de la película, agrega las entradas a `CartService` y navega a `/carrito`.
   * ¿Qué necesita y qué devuelve?: Recibe: `butacas()` seleccionadas, `pelicula()`, `showtimeRaw()`, `auth.usuarioActual()`, `precioBase()` y `total()`. Devuelve: sin retorno (`void`); actualiza el carrito y redirige.
   * ¿Para qué nos sirve?: Consolidar los asientos seleccionados junto con sus precios y metadatos de función para continuar al checkout.
   */
  agregarAlCarrito() {
    if (this.butacasSeleccionadasCount() === 0) {
      alert('Debe seleccionar al menos una butaca');
      return;
    }
    
    const fechaFuncion = this.showtimeRaw()?.fecha_hora;
    if (fechaFuncion && new Date(fechaFuncion).getTime() <= Date.now()) {
      this.toastService.error('Esta función ya comenzó o finalizó. No se pueden comprar entradas.');
      return;
    }

    const p = this.pelicula();
    const user = this.auth.usuarioActual();
    
    if (p && p.restriccion_edad && p.restriccion_edad > 0) {
      let userAge = 999;
      
      if (user && user.fecha_nacimiento) {
        const fechaNac = new Date(user.fecha_nacimiento);
        const hoy = new Date();
        userAge = hoy.getFullYear() - fechaNac.getFullYear();
        if (hoy.getMonth() < fechaNac.getMonth() || (hoy.getMonth() === fechaNac.getMonth() && hoy.getDate() < fechaNac.getDate())) {
          userAge--;
        }
      }

      if (user && userAge < p.restriccion_edad) {
        if (!confirm(`🔞 ATENCIÓN: Esta película es para mayores de ${p.restriccion_edad} años y vos tenés ${userAge}. ¿Confirmás que vas a asistir con un adulto responsable? El personal podría denegarte el acceso en la puerta.`)) {
          return;
        }
      } else if (!user) {
        if (!confirm(`🔞 ATENCIÓN: Esta película es para mayores de ${p.restriccion_edad} años. Al continuar como invitado, confirmás que cumplís con la edad mínima o asistirás con un adulto responsable.`)) {
          return;
        }
      }
    }

    const seleccionadas = this.butacas().filter(b => b.estado === 'seleccionada');
    
    this.cart.addTickets({
      id_funcion: this.showtimeId(),
      pelicula_nombre: this.pelicula()?.nombre || 'Desconocida',
      butacas: seleccionadas.map(b => b.numero_butaca),
      precioButaca: this.precioBase(),
      precioTotal: this.total(),
      funcion_raw: this.showtimeRaw(),
      pelicula_raw: this.pelicula()
    });

    this.router.navigate(['/carrito']);
  }
}
