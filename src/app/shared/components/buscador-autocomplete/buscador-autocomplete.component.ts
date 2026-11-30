import { Component, EventEmitter, Input, Output, OnChanges, SimpleChanges } from '@angular/core';

/**
 * ¿Qué hace?: Componente standalone reutilizable que combina un `<input>` con un `<datalist>` HTML para buscar y elegir opciones por etiqueta.
 * ¿Qué necesita y qué devuelve?: Recibe `listId`, `placeholder`, `opciones` y `seleccionId` vía `@Input()`; emite el ID seleccionado mediante `@Output() seleccionChange`.
 * ¿Para qué nos sirve?: Proveer selectores rápidos con autocompletado nativo en formularios y filtros sin depender de librerías externas.
 */
@Component({
  selector: 'app-buscador-autocomplete',
  standalone: true,
  template: `
    <input type="text" 
           class="search-bar" 
           [placeholder]="placeholder" 
           [attr.list]="listId"
           [value]="textoVisible"
           (input)="onInput($event)"
           style="margin-bottom: 0; flex: 1; padding: 10px; border-radius: 8px; border: 1px solid var(--border-color); background: var(--bg-dark); color: white;">
           
    <datalist [id]="listId">
      @for (item of opciones; track item.id) {
        <option [value]="item.label"></option>
      }
    </datalist>
  `
})
export class BuscadorAutocompleteComponent implements OnChanges {
  @Input() listId: string = 'lista-default';
  @Input() placeholder: string = 'Buscar...';
  @Input() opciones: { id: string, label: string }[] = [];
  @Input() seleccionId: string = '';

  @Output() seleccionChange = new EventEmitter<string>();

  textoVisible: string = '';

  /**
   * ¿Qué hace?: Sincroniza el texto visible en el input cuando cambian externamente el ID seleccionado o la lista de opciones disponibles.
   * ¿Qué necesita y qué devuelve?: Recibe `changes: SimpleChanges` desde Angular; no devuelve valor y actualiza `textoVisible` según coincida `seleccionId`.
   * ¿Para qué nos sirve?: Mantener coherente lo que se muestra en el HTML cuando el componente padre precarga, modifica o limpia la selección.
   */
  ngOnChanges(changes: SimpleChanges) {
    if (changes['seleccionId'] || changes['opciones']) {
      const match = this.opciones.find(o => o.id === this.seleccionId);
      if (match) {
        this.textoVisible = match.label;
      } else if (!this.seleccionId) {
        this.textoVisible = '';
      }
    }
  }

  /**
   * ¿Qué hace?: Lee el texto ingresado por el usuario y comprueba si coincide exactamente con la etiqueta de alguna opción en `opciones`.
   * ¿Qué necesita y qué devuelve?: Recibe `event: Event` del `<input>`; no devuelve valor y emite el `id` coincidente (o `''`) por `seleccionChange`.
   * ¿Para qué nos sirve?: Comunicar en tiempo real al componente padre qué ítem eligió el usuario o limpiar la selección si el texto deja de ser válido.
   */
  onInput(event: Event) {
    const texto = (event.target as HTMLInputElement).value;
    this.textoVisible = texto;
    const encontrado = this.opciones.find(o => o.label === texto);
    this.seleccionChange.emit(encontrado ? encontrado.id : '');
  }
}
