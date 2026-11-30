import { Pipe, PipeTransform } from '@angular/core';

/**
 * ¿Qué hace?: Pipe standalone que convierte códigos técnicos de auditoría (como `'CREATE_MOVIE'`) en descripciones claras en español.
 * ¿Qué necesita y qué devuelve?: Implementa `PipeTransform` recibiendo el código de acción y devolviendo la etiqueta traducida o el valor original.
 * ¿Para qué nos sirve?: Mostrar textos amigables en el HTML del historial de acciones administrativas sin guardar descripciones extensas en Supabase.
 */
@Pipe({
  name: 'traducirAccion',
  standalone: true
})
export class TraducirAccionPipe implements PipeTransform {
  /**
   * ¿Qué hace?: Evalúa el identificador técnico de acción en un `switch` y devuelve su traducción legible en español.
   * ¿Qué necesita y qué devuelve?: Recibe `value: string`; devuelve el `string` descriptivo correspondiente o el mismo `value` en el caso `default`.
   * ¿Para qué nos sirve?: Transformar automáticamente cada registro de auditoría en las plantillas HTML usando el pipe `| traducirAccion`.
   */
  transform(value: string): string {
    switch (value) {
      case 'CREATE_MOVIE': return 'Creó Película';
      case 'UPDATE_MOVIE': return 'Actualizó Película';
      case 'DELETE_MOVIE': return 'Eliminó Película';
      case 'CREATE_SHOWTIME': return 'Creó Función';
      case 'UPDATE_SHOWTIME': return 'Actualizó Función';
      case 'DELETE_SHOWTIME': return 'Eliminó Función';
      case 'CANCEL_SHOWTIME': return 'Canceló Función (Reembolso Masivo)';
      case 'CREATE_COMBO': return 'Creó Combo';
      case 'UPDATE_COMBO': return 'Actualizó Combo';
      case 'DELETE_COMBO': return 'Eliminó Combo';
      case 'CREATE_CANDY_PRODUCT': return 'Creó Producto Candy';
      case 'UPDATE_CANDY_PRODUCT': return 'Actualizó Producto Candy';
      case 'DELETE_CANDY_PRODUCT': return 'Eliminó Producto Candy';
      case 'ACCEPT_MOVIE_PROPOSAL': return 'Aceptó Propuesta de Película';
      case 'REJECT_MOVIE_PROPOSAL': return 'Rechazó Propuesta de Película';
      case 'UPDATE_USER_ROLE': return 'Asignó Rol a Usuario';
      default: return value;
    }
  }
}
