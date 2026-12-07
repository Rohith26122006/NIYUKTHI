import { Component, Input } from '@angular/core';

export interface MetricChartItem {
  label: string;
  value: number;
}

@Component({
  selector: 'app-metric-chart',
  standalone: true,
  template: `
    @if (items.length === 0) {
      <p class="empty-state">No data to chart yet.</p>
    } @else {
      <div class="metric-chart" role="img" [attr.aria-label]="accessibleSummary">
        @for (item of items; track item.label) {
          <div class="metric-chart__row">
            <span class="metric-chart__label">{{ item.label }}</span>
            <span class="metric-chart__track">
              <span class="metric-chart__bar" [style.width.%]="barWidth(item.value)"></span>
            </span>
            <strong class="metric-chart__value">{{ item.value }}</strong>
          </div>
        }
      </div>
    }
  `,
})
export class MetricChartComponent {
  @Input() items: MetricChartItem[] = [];

  protected get accessibleSummary(): string {
    return this.items.map((item) => `${item.label}: ${item.value}`).join(', ');
  }

  protected barWidth(value: number): number {
    const max = Math.max(1, ...this.items.map((item) => item.value));
    return value === 0 ? 0 : Math.max(6, Math.round((value / max) * 100));
  }
}
