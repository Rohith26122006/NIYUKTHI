import { Component, EventEmitter, Input, Output, signal } from '@angular/core';

export interface PieChartItem { label: string; value: number; }
interface ChartSegment extends PieChartItem { index: number; color: string; dash: string; offset: number; percentage: number; }

@Component({
  selector: 'app-pie-chart',
  standalone: true,
  template: `
    <div class="pie-chart" [attr.aria-label]="accessibleSummary" role="group">
      <div class="pie-chart__visual-wrap">
        <svg class="pie-chart__svg" viewBox="0 0 120 120" role="group" aria-label="Interactive distribution chart">
          <circle class="pie-chart__track" cx="60" cy="60" r="48" />
          @for (segment of segments; track segment.label) {
            <circle class="pie-chart__segment" [class.is-active]="activeIndex() === segment.index" [class.is-muted]="activeIndex() !== null && activeIndex() !== segment.index"
              cx="60" cy="60" r="48" fill="none" [attr.stroke]="segment.color" stroke-width="15"
              [attr.stroke-dasharray]="segment.dash" [attr.stroke-dashoffset]="-segment.offset"
              [attr.aria-label]="segment.label + ': ' + segment.value + ' (' + segment.percentage + '%)'"
              [attr.tabindex]="interactive ? 0 : -1" [attr.role]="interactive ? 'button' : null"
              (click)="toggle(segment.index)" (keydown.enter)="toggle(segment.index)" (keydown.space)="toggle(segment.index); $event.preventDefault()"
              (mouseenter)="preview.set(segment.index)" (mouseleave)="preview.set(null)" />
          }
        </svg>
        <div class="pie-chart__hole"><strong>{{ activeSegment?.value ?? total }}</strong><span>{{ activeSegment?.label ?? 'Applications' }}</span><small>{{ activeSegment?.percentage !== undefined ? activeSegment?.percentage + '% of total' : 'All statuses' }}</small></div>
      </div>
      <div class="pie-chart__details">
        <ul class="pie-chart__legend">
          @for (item of segments; track item.label) {
            <li><button type="button" class="pie-chart__legend-button" [class.is-selected]="activeIndex() === item.index" [class.is-muted]="activeIndex() !== null && activeIndex() !== item.index" [attr.aria-pressed]="activeIndex() === item.index" (click)="toggle(item.index)" (mouseenter)="preview.set(item.index)" (mouseleave)="preview.set(null)">
              <span class="pie-chart__swatch" [style.background]="item.color"></span><span class="pie-chart__legend-label">{{ item.label }}</span><strong>{{ item.value }}</strong><small>{{ item.percentage }}%</small>
            </button></li>
          }
        </ul>
        @if (interactive && activeIndex() !== null) { <div class="pie-chart__insight" aria-live="polite"><strong>{{ activeSegment?.label }}</strong><span>{{ activeSegment?.value }} application{{ activeSegment?.value === 1 ? '' : 's' }} · {{ activeSegment?.percentage }}% of your total</span><button type="button" class="pie-chart__reset" (click)="clearSelection()">Clear selection</button></div> }
        @else if (interactive) { <p class="pie-chart__hint">Select a chart segment or status to explore its share.</p> }
      </div>
    </div>
  `,
})
export class PieChartComponent {
  @Input() items: PieChartItem[] = [];
  @Input() total = 0;
  @Input() interactive = false;
  @Output() selectionChange = new EventEmitter<string | null>();
  protected readonly activeIndex = signal<number | null>(null);
  protected readonly preview = signal<number | null>(null);
  private readonly colors = ['#2878d0', '#16a36a', '#8b5cf6', '#d99016', '#dc5265', '#0891b2', '#64748b'];
  protected get segments(): ChartSegment[] {
    const total = this.total || this.items.reduce((sum, item) => sum + item.value, 0);
    let offset = 0;
    const circumference = 2 * Math.PI * 48;
    return this.items.filter(item => item.value > 0).map((item, index) => {
      const length = total ? item.value / total * circumference : 0;
      const segment = { ...item, index, color: this.colors[index % this.colors.length], dash: `${length} ${circumference - length}`, offset, percentage: total ? Math.round(item.value / total * 100) : 0 };
      offset += length;
      return segment;
    });
  }
  protected get activeSegment(): ChartSegment | undefined {
    const index = this.activeIndex() ?? this.preview();
    return index === null ? undefined : this.segments.find(segment => segment.index === index);
  }
  protected get accessibleSummary(): string { return this.items.map(item => `${item.label}: ${item.value}`).join(', '); }
  protected toggle(index: number): void {
    if (!this.interactive) return;
    const segment = this.segments.find(item => item.index === index);
    const next = this.activeIndex() === index ? null : index;
    this.activeIndex.set(next);
    this.selectionChange.emit(next === null ? null : (segment?.label ?? null));
  }
  protected clearSelection(): void { this.activeIndex.set(null); this.selectionChange.emit(null); }
}
