import { Component, booleanAttribute, computed, input, model, signal } from '@angular/core';
import { REVIEW_MAX_RATING } from '../../models/review.model';

/**
 * Estrellas de 1 a 5. Por defecto solo muestra el puntaje; con `editable` permite elegirlo
 * con el mouse o el teclado (cada estrella es una opción de un grupo de radio accesible).
 * El valor es de doble vía: `<app-star-rating editable [(value)]="puntaje" />`.
 */
@Component({
  selector: 'app-star-rating',
  template: `
    @if (editable()) {
      <div class="stars" role="radiogroup" [attr.aria-label]="label()">
        @for (star of stars; track star) {
          <button
            type="button"
            role="radio"
            class="stars__star stars__button"
            [class.stars__star--on]="star <= shown()"
            [attr.aria-checked]="star === value()"
            [attr.aria-label]="star === 1 ? '1 estrella' : star + ' estrellas'"
            [disabled]="disabled()"
            (click)="value.set(star)"
            (mouseenter)="hover.set(star)"
            (mouseleave)="hover.set(0)"
          >
            ★
          </button>
        }
      </div>
    } @else {
      <span class="stars" role="img" [attr.aria-label]="'Calificación: ' + value() + ' de ' + max">
        @for (star of stars; track star) {
          <span class="stars__star" [class.stars__star--on]="star <= value()" aria-hidden="true">
            ★
          </span>
        }
      </span>
    }
  `,
  styles: `
    :host {
      display: inline-flex;
    }

    .stars {
      display: inline-flex;
      gap: 0.125rem;
    }

    .stars__star {
      color: #d0d5dd;
      font-size: 1.25rem;
      line-height: 1;
    }

    .stars__star--on {
      color: #f5a524;
    }

    .stars__button {
      min-width: 2.75rem;
      min-height: 2.75rem;
      padding: 0;
      border: 0;
      background: none;
      font-size: 1.75rem;
      cursor: pointer;

      &:disabled {
        cursor: default;
      }

      &:focus-visible {
        outline: 2px solid var(--color-primary);
        outline-offset: 2px;
      }
    }
  `,
})
export class StarRatingComponent {
  /** Puntaje actual (0 = sin elegir). De doble vía con `[(value)]`. */
  readonly value = model(0);
  /** Si el usuario puede elegir el puntaje. Sin este atributo, solo se muestra. */
  readonly editable = input(false, { transform: booleanAttribute });
  readonly disabled = input(false, { transform: booleanAttribute });
  /** Nombre del grupo para lectores de pantalla. */
  readonly label = input('Calificación');

  protected readonly max = REVIEW_MAX_RATING;
  /** [1, 2, 3, 4, 5] */
  protected readonly stars = Array.from({ length: REVIEW_MAX_RATING }, (_, index) => index + 1);
  /** Estrella bajo el mouse; 0 si no hay ninguna. */
  protected readonly hover = signal(0);
  /** Lo que se pinta: la vista previa del mouse, o el valor elegido. */
  protected readonly shown = computed(() => this.hover() || this.value());
}
