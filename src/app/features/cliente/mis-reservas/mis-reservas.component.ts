import { Component, inject, signal, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { SupabaseService } from '../../../core/services/supabase.service';
import { AuthService } from '../../../core/services/auth.service';

/**
 * ¿Qué hace?: Muestra el historial de tickets y compras de entradas y Candy Bar del cliente autenticado.
 * ¿Qué necesita y qué devuelve?: Recibe: servicios `SupabaseService` y `AuthService` para consultar por usuario. Devuelve: estado reactivo (`tickets`, `loading`) para renderizar tarjetas.
 * ¿Para qué nos sirve?: Permitir que el usuario consulte sus compras pasadas, verifique su estado y navegue al detalle de cada reserva.
 */
@Component({
  selector: 'app-mis-reservas',
  standalone: true,
  imports: [CommonModule, RouterLink],
  templateUrl: './mis-reservas.component.html',
  styleUrl: './mis-reservas.component.css'
})
export class MisReservasComponent implements OnInit {
  private supabase = inject(SupabaseService);
  private auth = inject(AuthService);

  tickets = signal<any[]>([]);
  loading = signal(true);

  /**
   * ¿Qué hace?: Hook de inicialización de Angular que dispara la carga del historial de reservas al montar la vista.
   * ¿Qué necesita y qué devuelve?: Recibe: sin parámetros. Devuelve: `Promise<void>` al completarse `cargarTickets()`.
   * ¿Para qué nos sirve?: Consultar automáticamente las compras del usuario apenas accede a la sección Mis Reservas.
   */
  async ngOnInit() {
    await this.cargarTickets();
  }

  /**
   * ¿Qué hace?: Consulta en Supabase los `tickets` del usuario con sus `seat_reservations` y `ticket_candy_items`, armando título e imagen de cada tarjeta.
   * ¿Qué necesita y qué devuelve?: Recibe: usuario actual desde `auth.usuarioActual()`. Devuelve: `Promise<void>`; llena el signal `tickets` y finaliza `loading`.
   * ¿Para qué nos sirve?: Hidratar las tarjetas del HTML con el código de venta y la portada de la película o producto comprado.
   */
  async cargarTickets() {
    const user = this.auth.usuarioActual();
    if (!user) {
      this.loading.set(false);
      return;
    }

    try {
      // Intentamos traer todo relacionado
      const { data, error } = await this.supabase.client
        .from('tickets')
        .select(`
          *,
          seat_reservations(
            *,
            showtimes(
              *,
              movies(nombre, imagen_url),
              rooms(nombre)
            )
          ),
          ticket_candy_items(
            *,
            candy_products(nombre, imagen_url)
          )
        `)
        .eq('user_id', user.id)
        .order('fecha_compra', { ascending: false });

      if (error) {
        console.error('Error fetching tickets:', error);
      } else {
        // Post-procesar para simplificar la tarjeta
        const procesados = (data || []).map((t: any) => {
          const titulo = `Ticket - N° ${t.codigo_venta}`;
          let imagen = '';

          const hasMovie = t.seat_reservations && t.seat_reservations.length > 0;
          const hasCandy = t.ticket_candy_items && t.ticket_candy_items.length > 0;

          // Obtener la imagen priorizando la de la peli
          if (hasMovie) {
            imagen = t.seat_reservations[0].showtimes?.movies?.imagen_apaisada_url || t.seat_reservations[0].showtimes?.movies?.imagen_url || '';
          } else if (hasCandy && t.ticket_candy_items[0].candy_products) {
            imagen = t.ticket_candy_items[0].candy_products.imagen_url || '';
          }

          return { ...t, titulo, imagen };
        });

        this.tickets.set(procesados);
      }
    } catch (err) {
      console.error(err);
    } finally {
      this.loading.set(false);
    }
  }


}
