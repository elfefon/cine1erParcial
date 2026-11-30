import { Component, inject, OnInit, AfterViewInit } from '@angular/core';
import { SupabaseService } from '../../../../../core/services/supabase.service';
import { Chart, registerables } from 'chart.js';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';

Chart.register(...registerables);

/**
 * ¿Qué hace?: Componente estadístico que consulta, grafica y exporta el ranking de productos de candy más vendidos.
 * ¿Qué necesita y qué devuelve?: Inyecta SupabaseService y administra datosGrafico, chart y filtroActual en la vista.
 * ¿Para qué nos sirve?: Visualizar la demanda del candy bar por período y permitir su exportación a reportes PDF o Excel.
 */
@Component({
  selector: 'app-grafico-candy',
  standalone: true,
  styleUrls: ['./grafico-candy.component.css'],
  templateUrl: './grafico-candy.component.html'
})
export class GraficoCandyComponent implements OnInit, AfterViewInit {
  private supabase = inject(SupabaseService);
  datosGrafico: any[] = [];
  chart: Chart | null = null;
  filtroActual: string = 'Última Semana';

  /**
   * ¿Qué hace?: Hook de inicialización del ciclo de vida de Angular sin lógica adicional pendiente.
   * ¿Qué necesita y qué devuelve?: No recibe parámetros ni devuelve valor (void).
   * ¿Para qué nos sirve?: Cumplir con la interfaz OnInit manteniendo disponible el punto de entrada antes de renderizar la vista.
   */
  ngOnInit(): void {}

  /**
   * ¿Qué hace?: Carga el gráfico de productos de candy una vez que el elemento canvas existe en el DOM.
   * ¿Qué necesita y qué devuelve?: No recibe parámetros; invoca cargarGraficoCandy('semana') sin devolver valor (void).
   * ¿Para qué nos sirve?: Garantizar que Chart.js encuentre el canvas topCandyChart al iniciar el dashboard con datos semanales.
   */
  ngAfterViewInit(): void {
    this.cargarGraficoCandy('semana');
  }

  /**
   * ¿Qué hace?: Calcula el rango de fechas del filtro elegido, llama al RPC obtener_top_candy y actualiza el gráfico.
   * ¿Qué necesita y qué devuelve?: Recibe filtro ('dia' | 'semana' | 'mes' | 'año'); actualiza filtroActual y datosGrafico (Promise<void>).
   * ¿Para qué nos sirve?: Refrescar las métricas de consumo de candy según la ventana temporal seleccionada por el administrador.
   */
  async cargarGraficoCandy(filtro: 'dia' | 'semana' | 'mes' | 'año') {
    const fecha_fin = new Date();
    const fecha_inicio = new Date();

    switch (filtro) {
      case 'dia':
        fecha_inicio.setHours(0, 0, 0, 0);
        this.filtroActual = 'Hoy';
        break;
      case 'semana':
        fecha_inicio.setDate(fecha_fin.getDate() - 7);
        this.filtroActual = 'Última Semana';
        break;
      case 'mes':
        fecha_inicio.setDate(fecha_fin.getDate() - 30);
        this.filtroActual = 'Último Mes';
        break;
      case 'año':
        fecha_inicio.setDate(fecha_fin.getDate() - 365);
        this.filtroActual = 'Último Año';
        break;
    }

    const { data, error } = await this.supabase.client.rpc('obtener_top_candy', {
      fecha_inicio: fecha_inicio.toISOString(),
      fecha_fin: fecha_fin.toISOString()
    });

    if (error) {
      console.error('Error obteniendo top candy:', error);
      return;
    }

    this.datosGrafico = data || [];
    this.renderizarGrafico();
  }

  /**
   * ¿Qué hace?: Destruye la instancia previa de Chart.js si existe y dibuja un gráfico de dona con los productos más vendidos.
   * ¿Qué necesita y qué devuelve?: Lee this.datosGrafico y busca el canvas 'topCandyChart'; asigna la nueva instancia a this.chart.
   * ¿Para qué nos sirve?: Renderizar de forma visual e interactiva la distribución de ventas del candy bar en el canvas.
   */
  renderizarGrafico() {
    if (this.chart) {
      this.chart.destroy();
    }

    const canvas = document.getElementById('topCandyChart') as HTMLCanvasElement;
    if (!canvas) return;

    const labels = this.datosGrafico.map(item => item.producto_nombre);
    const valores = this.datosGrafico.map(item => item.cantidad_vendida);

    this.chart = new Chart(canvas, {
      type: 'doughnut',
      data: {
        labels: labels,
        datasets: [{
          data: valores,
          backgroundColor: [
            'rgba(244, 63, 94, 0.8)',
            'rgba(59, 130, 246, 0.8)',
            'rgba(16, 185, 129, 0.8)',
            'rgba(245, 158, 11, 0.8)',
            'rgba(139, 92, 246, 0.8)'
          ],
          borderColor: '#1e1e2f',
          borderWidth: 2
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: {
            position: 'right',
            labels: {
              color: '#f1f5f9'
            }
          }
        }
      }
    });
  }

  /**
   * ¿Qué hace?: Exporta los datos actuales del ranking de candy a un archivo descargable en PDF o Excel.
   * ¿Qué necesita y qué devuelve?: Recibe formato ('pdf' | 'excel') y lee datosGrafico y filtroActual; descarga el archivo generado.
   * ¿Para qué nos sirve?: Facilitar la descarga de reportes comerciales del candy bar para análisis o presentación externa.
   */
  exportar(formato: 'pdf' | 'excel') {
    if (formato === 'pdf') {
      const doc = new jsPDF();
      doc.text(`Candy Más Consumido - ${this.filtroActual}`, 14, 15);
      const bodyData = this.datosGrafico.map(item => [item.producto_nombre, item.cantidad_vendida]);
      autoTable(doc, {
        head: [['Producto', 'Cantidad Vendida']],
        body: bodyData,
        startY: 20
      });
      doc.save(`candy_consumido_${this.filtroActual}.pdf`);
    } else {
      const data = this.datosGrafico.map(item => ({
        'Producto': item.producto_nombre,
        'Cantidad Vendida': item.cantidad_vendida
      }));
      const ws = XLSX.utils.json_to_sheet(data);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Candy');
      XLSX.writeFile(wb, `candy_consumido_${this.filtroActual}.xlsx`);
    }
  }
}
