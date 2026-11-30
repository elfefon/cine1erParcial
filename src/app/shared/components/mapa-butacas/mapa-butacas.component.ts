import { Component, Input, Output, EventEmitter, signal } from '@angular/core';
import { CommonModule } from '@angular/common';

/**
 * ¿Qué hace?: Define la estructura de cada asiento individual representado dentro del mapa interactivo de la sala.
 * ¿Qué necesita y qué devuelve?: Contiene `id`, `numero_butaca`, `fila`, `columna`, `tipo_butaca` y `ocupada`; solo define tipado.
 * ¿Para qué nos sirve?: Tipar la grilla de butacas recibida desde la pantalla de reserva y el elemento emitido al hacer clic en un asiento.
 */
export interface ButacaItem {
  id: string;
  numero_butaca: string;
  fila: string; // "A" hasta "T"
  columna: number; // 1 hasta 30
  tipo_butaca: string; // "general", "discapacitado", "vip"
  ocupada: boolean;
}

/**
 * ¿Qué hace?: Componente standalone que dibuja el plano interactivo de butacas de la sala, distingue sus categorías y permite elegir asientos libres.
 * ¿Qué necesita y qué devuelve?: Recibe `@Input() butacas` (obligatorio) y `butacasSeleccionadasIds`; emite la butaca elegida vía `@Output() seleccionarButaca`.
 * ¿Para qué nos sirve?: Plasmar en HTML la disposición visual de la sala para que el cliente seleccione sus lugares antes de agregar entradas al carrito.
 */
@Component({
  selector: 'app-mapa-butacas',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './mapa-butacas.component.html',
  styleUrl: './mapa-butacas.component.css'
})
export class MapaButacasComponent {
  @Input({ required: true }) butacas: ButacaItem[] = [];
  @Input() butacasSeleccionadasIds: string[] = [];

  @Output() seleccionarButaca = new EventEmitter<ButacaItem>();

  /**
   * ¿Qué hace?: Convierte la letra de una fila (de `'A'` a `'Z'`) en su número de índice de fila para CSS Grid.
   * ¿Qué necesita y qué devuelve?: Recibe `filaLetra: string`; devuelve un `number` positivo (`1` para `'A'`, `2` para `'B'`, o `1` si está vacía o es inválida).
   * ¿Para qué nos sirve?: Posicionar cada botón de butaca en la fila visual exacta mediante `[style.grid-row]` en el HTML.
   */
  obtenerFila(filaLetra: string): number {
    const letra = (filaLetra || '').trim().toUpperCase();
    if (!letra) return 1;
    // Letras de A a Z -> 1 a 26
    const code = letra.charCodeAt(0) - 64;
    return code > 0 ? code : 1;
  }



  /**
   * ¿Qué hace?: Comprueba si una butaca se encuentra incluida en la lista de identificadores actualmente seleccionados.
   * ¿Qué necesita y qué devuelve?: Recibe `id: string` y revisa `butacasSeleccionadasIds`; devuelve un `boolean` (`true` si está seleccionada).
   * ¿Para qué nos sirve?: Activar la clase CSS de selección en el HTML y evitar que se muestren estilos de categoría sobre una butaca marcada.
   */
  isSeleccionada(id: string): boolean {
    return this.butacasSeleccionadasIds.includes(id);
  }

  /**
   * ¿Qué hace?: Determina la categoría visual de una butaca (`'vip'`, `'discapacitado'` o `'general'`) evaluando su fila y su `tipo_butaca`.
   * ¿Qué necesita y qué devuelve?: Recibe `butaca: ButacaItem`; devuelve `'vip'` (filas R, S, T o tipo `'vip'`), `'discapacitado'` (fila J o tipo `'discapacitado'`) o `'general'`.
   * ¿Para qué nos sirve?: Aplicar el color correspondiente a cada sector en el mapa de la sala y construir su texto informativo en el atributo `title`.
   */
  determinarCategoria(butaca: ButacaItem): 'vip' | 'discapacitado' | 'general' {
    const letra = (butaca.fila || '').trim().toUpperCase();
    const tipo = (butaca.tipo_butaca || '').toLowerCase();

    if (['R', 'S', 'T'].includes(letra) || tipo === 'vip') {
      return 'vip';
    }
    if (letra === 'J' || tipo === 'discapacitado') {
      return 'discapacitado';
    }
    return 'general';
  }

  /**
   * ¿Qué hace?: Procesa el clic del usuario sobre una butaca ignorando las ocupadas y notificando al componente padre cuando está disponible.
   * ¿Qué necesita y qué devuelve?: Recibe `butaca: ButacaItem`; devuelve `void` y ejecuta `seleccionarButaca.emit(butaca)` si `butaca.ocupada` es falso.
   * ¿Para qué nos sirve?: Impedir la selección de asientos ya vendidos y delegar la lógica de agregar o quitar la butaca al componente de reserva.
   */
  onButacaClick(butaca: ButacaItem): void {
    if (butaca.ocupada) return;
    this.seleccionarButaca.emit(butaca);
  }
}
