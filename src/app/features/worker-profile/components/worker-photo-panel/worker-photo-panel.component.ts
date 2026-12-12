import { Component, DestroyRef, effect, inject, input, output, signal } from '@angular/core';
import { rxResource, takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize } from 'rxjs';
import { FileSizePipe } from '../../../../shared/pipes/file-size.pipe';
import { apiErrorMessages } from '../../../../shared/utils/api-error-message';
import { DOCUMENT_MAX_BYTES } from '../../models/worker-document.model';
import { WORKER_PHOTO_TYPES } from '../../models/worker-profile.model';
import { WorkerProfileApiService } from '../../services/worker-profile-api.service';

const LOAD_ERROR = 'No se pudo mostrar su foto.';
const UPLOAD_ERROR = 'No se pudo guardar la foto.';
const REMOVE_ERROR = 'No se pudo quitar la foto.';

/**
 * Foto del perfil público (RF-11, CU-11 paso 3). El trabajador la sube, la cambia o la quita en
 * cualquier estado del perfil: no es parte de la verificación. El backend la guarda como un
 * cuadrado WebP sin metadatos (sin la ubicación de la foto original).
 */
@Component({
  selector: 'app-worker-photo-panel',
  imports: [FileSizePipe],
  templateUrl: './worker-photo-panel.component.html',
  styleUrls: ['../profile-section.scss', './worker-photo-panel.component.scss'],
})
export class WorkerPhotoPanelComponent {
  private readonly api = inject(WorkerProfileApiService);
  private readonly destroyRef = inject(DestroyRef);

  /** Fecha de la foto vigente (`photoUpdatedAt` del perfil); `null` sin foto. */
  readonly photoUpdatedAt = input.required<string | null>();
  /** La foto cambió: la nueva fecha, o `null` si se quitó. */
  readonly changed = output<string | null>();

  protected readonly accept = WORKER_PHOTO_TYPES.join(',');
  protected readonly maxBytes = DOCUMENT_MAX_BYTES;

  /** La foto propia se pide con el token, como Blob; se vuelve a pedir cuando cambia la fecha. */
  protected readonly photo = rxResource({
    params: () => this.photoUpdatedAt() ?? undefined,
    stream: () => this.api.getOwnPhoto(),
  });
  protected readonly photoUrl = signal<string | null>(null);
  protected readonly selected = signal<File | null>(null);
  protected readonly problem = signal<string | null>(null);
  protected readonly busy = signal(false);
  protected readonly status = signal('');

  constructor() {
    effect((onCleanup) => {
      if (!this.photo.hasValue()) {
        this.photoUrl.set(null);
        return;
      }
      const url = URL.createObjectURL(this.photo.value());
      this.photoUrl.set(url);
      onCleanup(() => URL.revokeObjectURL(url));
    });
  }

  protected loadError(): string | null {
    const error = this.photo.error();
    return error === undefined ? null : apiErrorMessages(error, LOAD_ERROR).join(' ');
  }

  protected choose(event: Event): void {
    const input = event.target instanceof HTMLInputElement ? event.target : null;
    const file = input?.files?.item(0) ?? null;
    this.status.set('');
    this.problem.set(null);
    this.selected.set(null);
    if (file === null) {
      return;
    }
    if (!WORKER_PHOTO_TYPES.includes(file.type)) {
      this.problem.set('Elija una foto JPG, PNG o WebP.');
    } else if (file.size > DOCUMENT_MAX_BYTES) {
      this.problem.set('La foto pesa más de 5 MB.');
    } else {
      this.selected.set(file);
    }
  }

  protected upload(picker: HTMLInputElement): void {
    const file = this.selected();
    if (file === null || this.busy()) {
      return;
    }
    this.busy.set(true);
    this.problem.set(null);
    this.api
      .uploadPhoto(file)
      .pipe(
        finalize(() => this.busy.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: ({ photoUpdatedAt }) => {
          picker.value = '';
          this.selected.set(null);
          this.status.set('Foto guardada. Así la verán los clientes en su perfil público.');
          this.changed.emit(photoUpdatedAt);
        },
        error: (error: unknown) =>
          this.problem.set(apiErrorMessages(error, UPLOAD_ERROR).join(' ')),
      });
  }

  protected remove(): void {
    if (this.busy()) {
      return;
    }
    this.busy.set(true);
    this.problem.set(null);
    this.api
      .removePhoto()
      .pipe(
        finalize(() => this.busy.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: () => {
          this.status.set('Foto quitada.');
          this.changed.emit(null);
        },
        error: (error: unknown) =>
          this.problem.set(apiErrorMessages(error, REMOVE_ERROR).join(' ')),
      });
  }
}
