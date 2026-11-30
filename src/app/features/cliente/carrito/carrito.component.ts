import { Component, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterModule } from '@angular/router';
import { CartService } from '../../../core/services/cart.service';
import { SupabaseService } from '../../../core/services/supabase.service';
import { AuthService } from '../../../core/services/auth.service';
import { ToastService } from '../../../core/services/toast';
import { WaitlistService } from '../../../core/services/waitlist.service';

import { FormsModule } from '@angular/forms';

/**
 * ¿Qué hace?: Componente standalone del carrito que permite editar cantidades, quitar ítems y confirmar la compra final.
 * ¿Qué necesita y qué devuelve?: Recibe: estado de CartService, usuario autenticado y cupón opcional. Devuelve: ejecuta el checkout y actualiza la UI.
 * ¿Para qué nos sirve?: Centralizar la revisión del pedido (entradas y candy) y procesar la compra contra la RPC comprar_checkout de Supabase.
 */
@Component({
  selector: 'app-carrito',
  standalone: true,
  imports: [CommonModule, RouterModule, FormsModule],
  templateUrl: './carrito.component.html',
  styleUrl: './carrito.component.css'
})
export class CarritoComponent {
  cart = inject(CartService);
  private supabase = inject(SupabaseService);
  private auth = inject(AuthService);
  private router = inject(Router);
  private toast = inject(ToastService);
  private waitlistService = inject(WaitlistService);

  loading = signal(false);
  mensajeExito = signal('');
  cuponCodigo = signal('');

  /**
   * ¿Qué hace?: Actualiza la cantidad de un producto de Candy Bar dentro del carrito delegando en CartService.
   * ¿Qué necesita y qué devuelve?: Recibe: id (string del producto) y cant (number de unidades). Devuelve: void (modifica el estado del carrito).
   * ¿Para qué nos sirve?: Permitir al cliente aumentar o reducir las unidades de un ítem del Candy Bar antes de pagar.
   */
  actualizarCantidadCandy(id: string, cant: number) {
    this.cart.updateCandyQuantity(id, cant);
  }

  /**
   * ¿Qué hace?: Elimina por completo un producto del Candy Bar del carrito actual.
   * ¿Qué necesita y qué devuelve?: Recibe: id (string identificador del producto). Devuelve: void (actualiza cart.candy en CartService).
   * ¿Para qué nos sirve?: Dar al usuario la opción de quitar artículos del Candy Bar que ya no desea incluir en la compra.
   */
  removerCandy(id: string) {
    this.cart.removeCandy(id);
  }

  /**
   * ¿Qué hace?: Quita un bloque de entradas del carrito según su índice en la lista de tickets.
   * ¿Qué necesita y qué devuelve?: Recibe: index (number de posición en cart.tickets). Devuelve: void (actualiza CartService).
   * ¿Para qué nos sirve?: Permitir al cliente descartar una reserva de función y butacas del carrito antes de confirmar el checkout.
   */
  removerTickets(index: number) {
    this.cart.removeTickets(index);
  }

  /**
   * ¿Qué hace?: Valida el carrito, solicita email de invitado o uso de saldo y puntos, arma el payload y llama a la RPC comprar_checkout.
   * ¿Qué necesita y qué devuelve?: Recibe: estado de cart, usuario actual y cuponCodigo(). Devuelve: Promise<void>, limpia el carrito y navega a '/cartelera'.
   * ¿Para qué nos sirve?: Concretar la compra de entradas y candy en Supabase, actualizar la lista de espera y refrescar el perfil del usuario.
   */
  async confirmarCompra() {
    if (this.cart.totalGeneral() === 0) {
      this.toast.error('El carrito está vacío');
      return;
    }

    if (this.cart.tickets().length === 0 && this.cart.candy().length > 0) {
      this.toast.error('No podés comprar solo productos del Candy Bar sin una entrada de cine.');
      return;
    }

    const usuario = this.auth.usuarioActual();
    let emailComprador = '';
    let userId = null;

    if (!usuario) {
      const email = prompt('Estás comprando como invitado. Por favor, ingresá tu email para enviarte los tickets:');
      if (!email) return;
      if (!email.includes('@')) {
        this.toast.error('Email inválido.');
        return;
      }
      emailComprador = email;
    } else {
      userId = usuario.id;
      emailComprador = usuario.email || '';
    }

    let total = this.cart.totalGeneral();
    const puntosUsuario = usuario?.puntos || 0;
    const saldoUsuario = usuario?.credito_saldo || 0;
    
    let saldoUsado = 0;
    if (usuario && saldoUsuario > 0) {
      if (confirm(`Tenés un saldo a favor de $${saldoUsuario}. ¿Querés descontarlo del total de tu compra ($${total})?`)) {
        if (saldoUsuario >= total) {
          saldoUsado = total;
          total = 0;
        } else {
          saldoUsado = saldoUsuario;
          total -= saldoUsuario;
        }
      }
    }

    let usaPuntos = false;
    if (usuario && total > 0 && puntosUsuario >= total) {
      usaPuntos = confirm(`🎁 ¡Tenés ${puntosUsuario} puntos acumulados! ¿Querés usarlos para pagar el resto de tu compra ($${total})?`);
      if (usaPuntos) {
        total = 0;
      }
    }

    this.loading.set(true);

    try {
      const ticketsActuales = this.cart.tickets();
      const ticketsPayload = ticketsActuales.map(t => ({
        showtime_id: t.id_funcion,
        pelicula_nombre: t.pelicula_nombre,
        butacas: t.butacas,
        precioTotal: t.precioTotal,
        precioButaca: t.precioButaca,
        room_id: t.funcion_raw?.room_id,
        id_pelicula: t.pelicula_raw?.id
      }));

      const candyPayload = this.cart.candy().map(c => ({
        product_id: c.producto.id,
        cantidad: c.cantidad,
        precio_unitario: c.producto.precio
      }));

      const payload = {
        p_user_id: userId,
        p_email_invitado: emailComprador,
        p_tickets: ticketsPayload,
        p_candy: candyPayload,
        p_usa_saldo: saldoUsado > 0,
        p_usa_puntos: usaPuntos,
        p_cupon_codigo: this.cuponCodigo().trim() || null,
        p_idempotency_key: Date.now().toString() + '-' + Math.random().toString(36).substring(2)
      };

      const { error } = await this.supabase.client.rpc('comprar_checkout', payload);

      if (error) {
        throw error;
      }

      if (usuario) {
        for (const t of ticketsActuales) {
          await this.waitlistService.marcarCompraRealizada(t.id_funcion, usuario.id);
        }

        const { data: profile } = await this.supabase.client.from('profiles').select('*').eq('id', usuario.id).single();
        if (profile) {
          this.auth.usuarioActual.set(profile as any);
        }
      }

      this.mensajeExito.set('¡Compra confirmada con éxito!');
      this.cart.clearCart();
      
      setTimeout(() => {
        this.router.navigate(['/cartelera']);
      }, 3000);
      
    } catch (e: any) {
      console.error(e);
      this.toast.error(e.message || 'Error al procesar la compra');
    } finally {
      this.loading.set(false);
    }
  }
}
