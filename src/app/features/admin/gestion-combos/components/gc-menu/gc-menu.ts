import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

/**
 * ¿Qué hace?: Presenta el menú principal tipo hub para navegar entre las operaciones de productos individuales y combos del candy store.
 * ¿Qué necesita y qué devuelve?: Importa RouterLink para las rutas declarativas de la plantilla; no define entradas ni salidas propias.
 * ¿Para qué nos sirve?: Servir como pantalla de entrada del módulo de gestión de combos para acceder rápidamente a crear o listar ítems.
 */
@Component({
  selector: 'app-gc-menu',
  standalone: true,
  imports: [RouterLink],
  templateUrl: './gc-menu.html'
})
export class GcMenuComponent {}
