import { Component, ElementRef, EventEmitter, Input, OnChanges, AfterViewInit, Output, ViewChild } from '@angular/core';

@Component({
  selector: 'app-confirm-dialog',
  standalone: true,
  template: `
    <dialog
      #dialog
      class="confirm-dialog"
      [attr.aria-labelledby]="titleId"
      [attr.aria-describedby]="messageId"
      (cancel)="onCancel($event)"
      (click)="onDialogClick($event)"
    >
      <div class="confirm-dialog__content">
        <p class="dashboard__eyebrow">Confirmation required</p>
        <h2 [id]="titleId">{{ title }}</h2>
        <p [id]="messageId">{{ message }}</p>
        <div class="form-actions">
          <button class="btn btn--secondary" type="button" autofocus [disabled]="busy" (click)="cancelled.emit()">Cancel</button>
          <button
            class="btn"
            [class.btn--danger]="danger"
            [class.btn--primary]="!danger"
            type="button"
            [disabled]="busy"
            (click)="confirmed.emit()"
          >{{ busy ? 'Working…' : confirmLabel }}</button>
        </div>
      </div>
    </dialog>
  `,
})
export class ConfirmDialogComponent implements OnChanges, AfterViewInit {
  @Input() open = false;
  @Input() title = '';
  @Input() message = '';
  @Input() confirmLabel = 'Confirm';
  @Input() danger = false;
  @Input() busy = false;
  @Output() confirmed = new EventEmitter<void>();
  @Output() cancelled = new EventEmitter<void>();
  @ViewChild('dialog') private dialog?: ElementRef<HTMLDialogElement>;

  protected readonly titleId = `confirm-title-${Math.random().toString(36).slice(2)}`;
  protected readonly messageId = `confirm-message-${Math.random().toString(36).slice(2)}`;

  ngOnChanges(): void {
    this.syncDialog();
  }

  ngAfterViewInit(): void {
    this.syncDialog();
  }

  protected onCancel(event: Event): void {
    event.preventDefault();
    this.cancelled.emit();
  }

  protected onDialogClick(event: MouseEvent): void {
    if (event.target === event.currentTarget) this.cancelled.emit();
  }

  private syncDialog(): void {
    const element = this.dialog?.nativeElement;
    if (!element) return;
    if (this.open && !element.open) element.showModal();
    else if (!this.open && element.open) element.close();
  }
}
