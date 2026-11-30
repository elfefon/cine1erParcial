import { Component, inject, signal, OnInit } from '@angular/core';
import { SupabaseService } from '../../../core/services/supabase.service';
import { Accion } from '../../../models/accion.interface';
import { DatePipe, TitleCasePipe } from '@angular/common';
import { TraducirAccionPipe } from '../../../shared/pipes/traducir-accion.pipe';
import { jsPDF } from 'jspdf';
import 'jspdf-autotable';
import * as XLSX from 'xlsx';

/**
 * ¿Qué hace?: Componente de auditoría que muestra el historial de acciones administrativas y permite exportarlo a PDF o Excel.
 * ¿Qué necesita y qué devuelve?: Inyecta SupabaseService y expone la señal historial con registros de tipo Accion para la vista.
 * ¿Para qué nos sirve?: Trazar qué usuario y rol realizó cada operación sobre las entidades del sistema y descargar reportes de auditoría.
 */
@Component({
  selector: 'app-historial-acciones',
  standalone: true,
  imports: [DatePipe, TitleCasePipe, TraducirAccionPipe],
  templateUrl: './historial-acciones.component.html',
  styleUrl: './historial-acciones.component.css'
})
export class HistorialAccionesComponent implements OnInit {
  private supabase = inject(SupabaseService);
  historial = signal<Accion[]>([]);

  /**
   * ¿Qué hace?: Ejecuta la carga inicial del registro de auditoría al montar el componente.
   * ¿Qué necesita y qué devuelve?: No recibe parámetros; llama a cargarDatos de forma asíncrona y devuelve Promise<void>.
   * ¿Para qué nos sirve?: Mostrar inmediatamente la tabla de actividad reciente al ingresar al historial de acciones.
   */
  async ngOnInit() {
    await this.cargarDatos();
  }

  /**
   * ¿Qué hace?: Consulta activity_logs en Supabase con datos de perfil y respaldo sin join, filtrando registros internos del sistema.
   * ¿Qué necesita y qué devuelve?: No recibe parámetros; ordena por fecha descendente, descarta acciones '__SYS_' y actualiza historial (Promise<void>).
   * ¿Para qué nos sirve?: Obtener de forma resiliente las acciones auditables de usuarios sin exponer entradas internas técnicas.
   */
  async cargarDatos() {
    const { data, error } = await this.supabase.client
      .from('activity_logs')
      .select('*, profiles(role, nombre)')
      .not('accion', 'like', '__SYS_%')
      .order('fecha_hora', { ascending: false });
    
    if (error) {
      console.error('Error fetching activity logs:', error);
      const fallback = await this.supabase.client
        .from('activity_logs')
        .select('*')
        .not('accion', 'like', '__SYS_%')
        .order('fecha_hora', { ascending: false });
      if (fallback.data) {
        this.historial.set((fallback.data as any[]).filter(h => !String(h.accion || '').startsWith('__SYS_')));
      }
    } else if (data) {
      this.historial.set((data as any[]).filter(h => !String(h.accion || '').startsWith('__SYS_')));
    }
  }

  /**
   * ¿Qué hace?: Construye una tabla con fecha, usuario, rol, acción y entidad y la descarga como archivo PDF.
   * ¿Qué necesita y qué devuelve?: Lee la señal historial() sin parámetros; genera y guarda historial_acciones.pdf mediante jsPDF y autoTable.
   * ¿Para qué nos sirve?: Exportar la auditoría del sistema a PDF para respaldo documental o revisión administrativa.
   */
  exportToPdf() {
    const doc = new jsPDF();
    doc.text('Historial de Acciones - CineUTN', 14, 15);
    const bodyData = this.historial().map(h => [
      new Date(h.fecha_hora as string).toLocaleString(),
      h.profiles?.nombre || 'Desconocido',
      h.profiles?.role || 'N/A',
      h.accion,
      h.entidad_afectada
    ]);
    (doc as any).autoTable({
      head: [['Fecha/Hora', 'Usuario', 'Rol', 'Acción', 'Entidad']],
      body: bodyData,
      startY: 20
    });
    doc.save('historial_acciones.pdf');
  }

  /**
   * ¿Qué hace?: Convierte los registros actuales del historial en una hoja de cálculo Excel y dispara su descarga.
   * ¿Qué necesita y qué devuelve?: Lee la señal historial() sin parámetros; genera el libro XLSX y guarda historial_acciones.xlsx.
   * ¿Para qué nos sirve?: Exportar la auditoría a Excel para filtrar, analizar o archivar eventos operativos del cine.
   */
  exportToExcel() {
    const data = this.historial().map(h => ({
      'Fecha/Hora': new Date(h.fecha_hora as string).toLocaleString(),
      'Usuario': h.profiles?.nombre || 'Desconocido',
      'Rol': h.profiles?.role || 'N/A',
      'Acción': h.accion,
      'Entidad': h.entidad_afectada
    }));
    const ws = XLSX.utils.json_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Historial');
    XLSX.writeFile(wb, 'historial_acciones.xlsx');
  }
}
