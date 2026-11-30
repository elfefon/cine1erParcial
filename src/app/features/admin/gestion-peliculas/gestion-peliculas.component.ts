import { Component, inject, ViewEncapsulation } from '@angular/core';
import { RouterOutlet, Router, NavigationEnd } from '@angular/router';
import { CommonModule } from '@angular/common';
import { filter } from 'rxjs/operators';
import { RouterLink } from '@angular/router';

/**
 * ¿Qué hace?: Componente contenedor del módulo administrativo de gestión de películas, funciones, propuestas y secciones de portada.
 * ¿Qué necesita y qué devuelve?: Inyecta Router de Angular; controla la bandera isNotMenu y proyecta las subrutas en RouterOutlet.
 * ¿Para qué nos sirve?: Centralizar el marco visual del módulo y habilitar el botón de retorno al menú en las vistas secundarias.
 */
@Component({
  selector: 'app-gestion-peliculas',
  standalone: true,
  imports: [RouterOutlet, CommonModule, RouterLink],
  templateUrl: './gestion-peliculas.component.html',
  styleUrl: './gestion-peliculas.component.css',
  encapsulation: ViewEncapsulation.None
})
export class GestionPeliculasComponent {
  private router = inject(Router);
  
  isNotMenu = false;

  /**
   * ¿Qué hace?: Escucha los eventos de fin de navegación del router para comprobar si la ruta activa termina en '/menu'.
   * ¿Qué necesita y qué devuelve?: Observa eventos NavigationEnd de Router; no devuelve valor y actualiza isNotMenu según urlAfterRedirects.
   * ¿Para qué nos sirve?: Mostrar el botón "Volver al menú principal" únicamente cuando el administrador navega fuera del menú hub.
   */
  constructor() {
    this.router.events.pipe(
      filter(event => event instanceof NavigationEnd)
    ).subscribe((event: any) => {
      // Check if URL ends with /menu
      this.isNotMenu = !event.urlAfterRedirects.endsWith('/menu');
    });
  }
}
