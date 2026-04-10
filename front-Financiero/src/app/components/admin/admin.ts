import {
  Component,
  OnInit,
  AfterViewInit,
  ElementRef,
  ViewChild,
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  OnDestroy
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { ApiService } from '../../services/api';
import { Router } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { Subject, forkJoin } from 'rxjs';
import { debounceTime, distinctUntilChanged } from 'rxjs/operators';

import {
  Chart,
  BarController,
  BarElement,
  CategoryScale,
  LinearScale,
  DoughnutController,
  ArcElement,
  Tooltip,
  Legend,
  LineController,
  LineElement,
  PointElement
} from 'chart.js';

import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

Chart.register(
  BarController,
  BarElement,
  CategoryScale,
  LinearScale,
  DoughnutController,
  ArcElement,
  Tooltip,
  Legend,
  LineController,
  LineElement,
  PointElement
);

@Component({
  selector: 'app-admin',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './admin.html',
  styleUrls: ['./admin.css'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class Admin implements OnInit, AfterViewInit, OnDestroy {
  reportes: any[] = [];
  reportesFiltrados: any[] = [];
  reportesPaginados: any[] = [];
  resumenGlobal: any = null;
  reporteSeleccionado: any = null;

  categoriasSeleccionadas: any[] = [];
  evolucionSeleccionada: any[] = [];

  cargando = false;
  busqueda = '';

  paginaActual = 1;
  itemsPorPagina = 10;
  totalPaginas = 1;

  private busqueda$ = new Subject<string>();

  @ViewChild('chartCategorias') chartCategoriasRef?: ElementRef<HTMLCanvasElement>;
  @ViewChild('chartEvolucion') chartEvolucionRef?: ElementRef<HTMLCanvasElement>;
  @ViewChild('chartResumen') chartResumenRef?: ElementRef<HTMLCanvasElement>;

  chartCategorias: Chart | null = null;
  chartEvolucion: Chart | null = null;
  chartResumen: Chart | null = null;

  constructor(
    private api: ApiService,
    private router: Router,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit() {
    this.configurarBusqueda();
    this.cargarDashboard();
  }

  ngAfterViewInit() {}

  ngOnDestroy() {
    this.destroyCharts();
    this.busqueda$.complete();
  }

  configurarBusqueda() {
    this.busqueda$
      .pipe(
        debounceTime(250),
        distinctUntilChanged()
      )
      .subscribe((texto) => {
        this.aplicarFiltro(texto);
      });
  }

  cargarDashboard() {
    this.cargando = true;
    this.cdr.markForCheck();

    forkJoin({
      reportes: this.api.adminReportes(),
      resumen: this.api.adminResumenGlobal()
    }).subscribe({
      next: ({ reportes, resumen }: any) => {
        this.reportes = (reportes || []).map((r: any) => {
          const totalIngreso = Number(r.datos?.total_ingreso ?? r.total_ingreso ?? 0);
          const totalEgreso = Number(r.datos?.total_egreso ?? r.total_egreso ?? 0);
          const utilidadNeta = Number(
            r.datos?.utilidad_neta ?? r.utilidad_neta ?? (totalIngreso - totalEgreso)
          );
          const margenUtilidad = totalIngreso > 0
            ? Math.round((utilidadNeta / totalIngreso) * 100)
            : 0;

          return {
            ...r,
            total_ingreso: totalIngreso,
            total_egreso: totalEgreso,
            utilidad_neta: utilidadNeta,
            margen_utilidad: margenUtilidad,
            fechaObj: r.fecha ? new Date(r.fecha) : null,
            nombreLower: (r.nombre || '').toLowerCase(),
            correoLower: (r.correo || '').toLowerCase(),
            empresaLower: (r.empresa || '').toLowerCase()
          };
        });

        this.resumenGlobal = resumen;
        this.aplicarFiltro(this.busqueda);
        this.cargando = false;
        this.cdr.markForCheck();
      },
      error: () => {
        alert('Error cargando el panel administrador');
        this.cargando = false;
        this.cdr.markForCheck();
      }
    });
  }

  onBusquedaChange(valor: string) {
    this.busqueda$.next(valor);
  }

  aplicarFiltro(texto: string) {
    const q = (texto || '').trim().toLowerCase();

    if (!q) {
      this.reportesFiltrados = [...this.reportes];
    } else {
      this.reportesFiltrados = this.reportes.filter(r =>
        r.nombreLower.includes(q) ||
        r.correoLower.includes(q) ||
        r.empresaLower.includes(q)
      );
    }

    this.paginaActual = 1;
    this.actualizarPaginacion();
  }

  actualizarPaginacion() {
    this.totalPaginas = Math.max(1, Math.ceil(this.reportesFiltrados.length / this.itemsPorPagina));
    const inicio = (this.paginaActual - 1) * this.itemsPorPagina;
    const fin = inicio + this.itemsPorPagina;
    this.reportesPaginados = this.reportesFiltrados.slice(inicio, fin);
    this.cdr.markForCheck();
  }

  cambiarPagina(delta: number) {
    const nueva = this.paginaActual + delta;
    if (nueva < 1 || nueva > this.totalPaginas) return;
    this.paginaActual = nueva;
    this.actualizarPaginacion();
  }

  seleccionar(r: any) {
    this.reporteSeleccionado = r;
    this.categoriasSeleccionadas = r?.datos?.por_categoria ?? r?.por_categoria ?? [];
    this.evolucionSeleccionada = r?.datos?.evolucion ?? r?.evolucion ?? [];

    this.cdr.detectChanges();

    requestAnimationFrame(() => {
      this.renderCharts();
    });
  }

  cerrar() {
    this.reporteSeleccionado = null;
    this.categoriasSeleccionadas = [];
    this.evolucionSeleccionada = [];
    this.destroyCharts();
    this.cdr.markForCheck();
  }

  getDatos(r: any, campo: string): number {
    return Number(r?.datos?.[campo] ?? r?.[campo] ?? 0);
  }

  margen(r: any): number {
    const ing = this.getDatos(r, 'total_ingreso');
    const uti = this.getDatos(r, 'utilidad_neta') || (ing - this.getDatos(r, 'total_egreso'));
    return ing > 0 ? Math.round((uti / ing) * 100) : 0;
  }

  trackByReporte(index: number, item: any) {
    return item._id || item.id || index;
  }

  destroyCharts() {
    this.chartCategorias?.destroy();
    this.chartEvolucion?.destroy();
    this.chartResumen?.destroy();

    this.chartCategorias = null;
    this.chartEvolucion = null;
    this.chartResumen = null;
  }

  renderCharts() {
    if (!this.reporteSeleccionado) return;

    this.destroyCharts();

    const categorias = this.categoriasSeleccionadas;
    const evolucion = this.evolucionSeleccionada;

    if (this.chartCategoriasRef?.nativeElement) {
      this.chartCategorias = new Chart(this.chartCategoriasRef.nativeElement, {
        type: 'bar',
        data: {
          labels: categorias.map((c: any) => c.categoria),
          datasets: [
            {
              label: 'Monto por categoría',
              data: categorias.map((c: any) => Number(c.monto ?? 0))
            }
          ]
        },
        options: {
          responsive: true,
          animation: false,
          plugins: {
            legend: { display: true }
          }
        }
      });
    }

    if (this.chartEvolucionRef?.nativeElement) {
      this.chartEvolucion = new Chart(this.chartEvolucionRef.nativeElement, {
        type: 'line',
        data: {
          labels: evolucion.map((e: any) => e.periodo),
          datasets: [
            {
              label: 'Ingresos',
              data: evolucion.map((e: any) => Number(e.ingreso ?? 0))
            },
            {
              label: 'Egresos',
              data: evolucion.map((e: any) => Number(e.egreso ?? e.gasto ?? 0))
            },
            {
              label: 'Utilidad',
              data: evolucion.map((e: any) =>
                Number(e.utilidad ?? ((e.ingreso ?? 0) - (e.egreso ?? e.gasto ?? 0)))
              )
            }
          ]
        },
        options: {
          responsive: true,
          animation: false,
          plugins: {
            legend: { display: true }
          }
        }
      });
    }

    if (this.chartResumenRef?.nativeElement) {
      this.chartResumen = new Chart(this.chartResumenRef.nativeElement, {
        type: 'doughnut',
        data: {
          labels: ['Ingresos', 'Egresos'],
          datasets: [
            {
              label: 'Resumen financiero',
              data: [
                this.getDatos(this.reporteSeleccionado, 'total_ingreso'),
                this.getDatos(this.reporteSeleccionado, 'total_egreso')
              ]
            }
          ]
        },
        options: {
          responsive: true,
          animation: false,
          plugins: {
            legend: { display: true }
          }
        }
      });
    }
  }

  exportarPDF() {
    if (!this.reporteSeleccionado) return;

    const r = this.reporteSeleccionado;
    const pdf = new jsPDF();

    const totalIngreso = this.getDatos(r, 'total_ingreso');
    const totalEgreso = this.getDatos(r, 'total_egreso');
    const utilidadNeta = this.getDatos(r, 'utilidad_neta');
    const margen = this.margen(r);

    pdf.setFontSize(16);
    pdf.text('INFORME FINANCIERO EMPRESARIAL', 14, 18);

    pdf.setFontSize(10);
    pdf.text(`Fecha de generación: ${new Date().toLocaleString()}`, 14, 26);

    pdf.setFontSize(12);
    pdf.text('Datos del usuario', 14, 38);

    autoTable(pdf, {
      startY: 42,
      head: [['Campo', 'Valor']],
      body: [
        ['Nombre', r.nombre || '—'],
        ['Correo', r.correo || '—'],
        ['Empresa', r.empresa || '—'],
        ['Fecha del reporte', r.fecha ? new Date(r.fecha).toLocaleString() : '—']
      ],
      theme: 'grid'
    });

    const y1 = (pdf as any).lastAutoTable.finalY + 10;

    pdf.setFontSize(12);
    pdf.text('Resumen financiero', 14, y1);

    autoTable(pdf, {
      startY: y1 + 4,
      head: [['Indicador', 'Valor']],
      body: [
        ['Ingresos totales', `$${totalIngreso.toFixed(2)}`],
        ['Egresos totales', `$${totalEgreso.toFixed(2)}`],
        ['Utilidad neta', `$${utilidadNeta.toFixed(2)}`],
        ['Margen de utilidad', `${margen}%`]
      ],
      theme: 'striped'
    });

    let y2 = (pdf as any).lastAutoTable.finalY + 10;

    pdf.setFontSize(12);
    pdf.text('Egresos por categoría', 14, y2);

    autoTable(pdf, {
      startY: y2 + 4,
      head: [['Categoría', 'Monto']],
      body: this.categoriasSeleccionadas.length
        ? this.categoriasSeleccionadas.map((c: any) => [c.categoria, `$${Number(c.monto).toFixed(2)}`])
        : [['Sin datos', '—']],
      theme: 'grid'
    });

    y2 = (pdf as any).lastAutoTable.finalY + 10;

    pdf.setFontSize(12);
    pdf.text('Evolución por período', 14, y2);

    autoTable(pdf, {
      startY: y2 + 4,
      head: [['Período', 'Ingreso', 'Egreso', 'Utilidad']],
      body: this.evolucionSeleccionada.length
        ? this.evolucionSeleccionada.map((e: any) => [
            e.periodo,
            `$${Number(e.ingreso ?? 0).toFixed(2)}`,
            `$${Number(e.egreso ?? e.gasto ?? 0).toFixed(2)}`,
            `$${Number(e.utilidad ?? ((e.ingreso ?? 0) - (e.egreso ?? e.gasto ?? 0))).toFixed(2)}`
          ])
        : [['Sin datos', '—', '—', '—']],
      theme: 'grid'
    });

    pdf.save(`Informe_Financiero_${(r.nombre || 'usuario').replace(/\s+/g, '_')}.pdf`);
  }

  cerrarSesion() {
    sessionStorage.clear();
    this.router.navigate(['/Login']);
  }
}