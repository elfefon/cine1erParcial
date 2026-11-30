import { Component, inject, ViewEncapsulation } from '@angular/core';
import { RouterOutlet, Router, NavigationEnd } from '@angular/router';
import { CommonModule } from '@angular/common';
import { filter } from 'rxjs/operators';
import { RouterLink } from '@angular/router';

/**
 * ¿Qué hace?: Contenedor principal del módulo administrativo de gestión de combos y productos del candy store.
 * ¿Qué necesita y qué devuelve?: Inyecta Router de Angular; gestiona el estado booleano isNotMenu y renderiza las rutas hijas mediante RouterOutlet.
 * ¿Para qué nos sirve?: Proveer la estructura de navegación común y mostrar el botón de regreso al menú cuando no se está en la vista raíz del módulo.
 */
@Component({
  selector: 'app-gestion-combos',
  standalone: true,
  imports: [RouterOutlet, CommonModule, RouterLink],
  templateUrl: './gestion-combos.component.html',
  styleUrl: './gestion-combos.component.css',
  encapsulation: ViewEncapsulation.None
})
export class GestionCombosComponent {
  private router = inject(Router);
  
  isNotMenu = false;

  /**
   * ¿Qué hace?: Se suscribe a los eventos de navegación del router para detectar si la ruta activa termina en '/menu'.
   * ¿Qué necesita y qué devuelve?: Lee eventos NavigationEnd de Router; no devuelve valor y actualiza la propiedad isNotMenu.
   * ¿Para qué nos sirve?: Mostrar u ocultar dinámicamente el botón "Volver al menú principal" en la cabecera del módulo de combos.
   */
  constructor() {
    this.router.events.pipe(
      filter(event => event instanceof NavigationEnd)
    ).subscribe((event: any) => {
      this.isNotMenu = !event.urlAfterRedirects.endsWith('/menu');
    });
  }
}
