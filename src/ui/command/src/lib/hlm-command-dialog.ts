import { BooleanInput } from "@angular/cdk/coercion";
import {
  booleanAttribute,
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  linkedSignal,
  output,
} from "@angular/core";
import { BrnDialogState } from "@spartan-ng/brain/dialog";
import { HlmDialogImports } from "@spartan-ng/helm/dialog";
import { hlm } from "@spartan-ng/helm/utils";
import { ClassValue } from "cn";

@Component({
  selector: "hlm-command-dialog",
  exportAs: "hlmCommandDialog",
  imports: [HlmDialogImports],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <hlm-dialog
      [state]="_state()"
      (stateChanged)="stateChanged($event)"
      (closed)="closed.emit()"
    >
      <hlm-dialog-content
        *hlmDialogPortal="let ctx"
        [class]="_computedDialogContentClass()"
        [showCloseButton]="showCloseButton()"
      >
        <hlm-dialog-header class="sr-only">
          <h2 hlmDialogTitle>{{ title() }}</h2>
          <p hlmDialogDescription>{{ description() }}</p>
        </hlm-dialog-header>
        <ng-content />
      </hlm-dialog-content>
    </hlm-dialog>
  `,
})
export class HlmCommandDialog {
  public readonly title = input<string>("Recherche");
  public readonly description = input<string>("Page, ouverture ou adversaire");

  public readonly state = input<BrnDialogState>("closed");
  protected readonly _state = linkedSignal(this.state);

  public readonly showCloseButton = input<boolean, BooleanInput>(false, {
    transform: booleanAttribute,
  });

  public readonly dialogContentClass = input<ClassValue>("");
  protected readonly _computedDialogContentClass = computed(() =>
    hlm("w-[min(560px,calc(100vw-24px))] max-w-none p-0 sm:max-w-none", this.dialogContentClass()),
  );

  public readonly stateChange = output<BrnDialogState>();

  /** Emits once the dialog has fully closed, after its exit animation has finished. */
  public readonly closed = output<void>();

  protected stateChanged(state: BrnDialogState) {
    this.stateChange.emit(state);
    this._state.set(state);
  }
}
