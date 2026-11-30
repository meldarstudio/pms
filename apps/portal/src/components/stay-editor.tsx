import { useEffect, useRef, useState } from "react";
import { CircleAlertIcon } from "lucide-react";
import { toast } from "sonner";
import { CommandRecovery } from "@/components/command-recovery";
import { ReservationEditBill } from "@/components/reservation-edit-bill";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { DialogFooter } from "@/components/ui/dialog";
import { FieldDescription, FieldError, FieldGroup, FieldSet } from "@/components/ui/field";
import { Spinner } from "@/components/ui/spinner";
import type { ReservationDetail } from "@/lib/api";
import { longDate } from "@/lib/dates";
import { translateError } from "@/lib/errors";
import { unsavedMessage, useReservationCommands } from "@/lib/reservation-commands";
import { billMatchesStayDraft } from "@/lib/reservation-editor";
import { submitForm } from "@/lib/reservation-form";
import { toastError } from "@/lib/toast";
import { useStayDraft } from "@/lib/use-stay-draft";

export type StayEditorProps = {
  detail: ReservationDetail;
  onDirtyChange: (dirty: boolean) => void;
  onCancel: () => void;
  onSaved: () => void;
};

const retryKey = "edit-stay";
const roomConflict = "room is already assigned for those dates";
const roomConflictMessage = "Esta habitación ya está reservada para esas fechas.";

export function StayEditor({ detail, onDirtyChange, onCancel, onSaved }: StayEditorProps) {
  const heading = useRef<HTMLHeadingElement>(null);
  const [step, setStep] = useState<"dates" | "review">("dates");
  const { send, saving, canReplay } = useReservationCommands(detail.id);
  const needsRecovery = canReplay([], retryKey);
  const {
    form,
    stay,
    drafts,
    dirty,
    submitting,
    reservationChanged,
    roomTypes,
    errors,
    minimumCheckOut,
    changeCheckIn,
    summary,
    submission,
  } = useStayDraft({
    detail,
    previewEnabled: !needsRecovery,
    onSubmit: saveChanges,
  });
  const busy = submitting || saving;
  const loading = busy || summary.calculating;
  const draftLocked = needsRecovery || reservationChanged;
  const disabled = busy || draftLocked;
  const bill = summary.billing;
  const billMatchesDraft = bill && billMatchesStayDraft(bill, detail, drafts, stay);
  const canReview = !draftLocked && submission.allowed && billMatchesDraft;

  useEffect(() => onDirtyChange(dirty), [dirty, onDirtyChange]);
  useEffect(() => heading.current?.focus(), [step]);

  async function saveChanges() {
    if (saving || !canReview || step !== "review") return;
    const result = await send(submission.command.actions, retryKey);
    if (result.status === "saved") {
      toast.success("Cambios de estadía guardados");
      onSaved();
    } else {
      toastError(
        "No se pudo guardar la estadía",
        result.status === "failed" && result.code === roomConflict
          ? roomConflictMessage
          : unsavedMessage(result),
      );
      if (!canReplay([], retryKey)) void summary.retry();
    }
  }

  return (
    <form
      noValidate
      className="flex min-h-0 min-w-0 flex-1 flex-col"
      onSubmit={(event) =>
        void submitForm(event, async () => {
          if (!canReview || busy) return;
          if (step === "dates") setStep("review");
          if (step === "review") await form.handleSubmit();
        })
      }
    >
      <header className="flex shrink-0 flex-wrap items-baseline justify-between gap-x-3 gap-y-1 px-4 pt-4 pb-3">
        <h3 ref={heading} tabIndex={-1} className="text-base font-semibold outline-none">
          {step === "dates" ? "Fechas de la estadía" : "Cotización"}
        </h3>
        <p className="text-xs text-muted-foreground">Paso {step === "dates" ? 1 : 2} de 2</p>
      </header>
      <div
        key={step}
        className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto overscroll-contain px-4 pt-1 pb-4"
      >
        <CommandRecovery
          reservationId={detail.id}
          retryKey={retryKey}
          disabled={busy}
          onDone={onSaved}
          successDescription="Revisa las fechas en Estadía."
        />
        {reservationChanged && (
          <FieldError>
            La estadía cambió. Cierra este panel y vuelve a abrirlo para continuar.
          </FieldError>
        )}
        {step === "dates" && (
          <FieldSet disabled={disabled} className="@container/stay-dates min-w-0 gap-3">
            <FieldGroup className="grid gap-3 @xs/stay-dates:grid-cols-2">
              <form.AppField
                name="checkIn"
                listeners={{ onChange: ({ value }) => changeCheckIn(value) }}
              >
                {(field) => <field.Text label="Check-in" type="date" required />}
              </form.AppField>
              <form.AppField name="checkOut">
                {(field) => (
                  <field.Text label="Check-out" type="date" required min={minimumCheckOut} />
                )}
              </form.AppField>
            </FieldGroup>
            <FieldDescription>
              Las fechas se aplican a todas las habitaciones de la reserva.
            </FieldDescription>
          </FieldSet>
        )}
        {step === "review" && !disabled && bill && !billMatchesDraft && (
          <FieldError>
            La reserva cambió. Vuelve a cargar la página para cotizar de nuevo.
          </FieldError>
        )}
        {step === "review" && !reservationChanged && bill && billMatchesDraft && (
          <section aria-label="Cotización" className="flex flex-col gap-3 sm:gap-4">
            <ReservationEditBill bill={bill} previousStay={detail} currency={detail.currency} />
          </section>
        )}
        {!draftLocked && (
          <div className="flex flex-col items-start gap-2 empty:hidden">
            {(roomTypes.error || summary.error) && (
              <>
                <FieldError>{roomTypes.error?.message ?? summary.error?.message}</FieldError>
                <Button
                  type="button"
                  variant="outline"
                  disabled={busy}
                  onClick={() => void (roomTypes.error ? roomTypes.refetch() : summary.retry())}
                >
                  Reintentar
                </Button>
              </>
            )}
            {summary.issues.map(({ roomIndex, code, date }) => {
              const number = detail.rooms[roomIndex]?.roomNumber;
              return (
                <Alert key={`${roomIndex}-${code}`} variant="destructive">
                  <CircleAlertIcon aria-hidden />
                  <AlertTitle className="wrap-anywhere">
                    {number ? `Hab. ${number}` : `Habitación ${roomIndex + 1}`}
                    {date ? ` · Noche del ${longDate(date)}` : ""}
                  </AlertTitle>
                  <AlertDescription>
                    {code === roomConflict ? roomConflictMessage : translateError(code)}
                  </AlertDescription>
                </Alert>
              );
            })}
            {!summary.issues.length && (
              <FieldError
                errors={Object.entries(errors)
                  .filter(([field]) => field !== "checkIn" && field !== "checkOut")
                  .map(([, message]) => ({ message }))}
              />
            )}
          </div>
        )}
      </div>
      <DialogFooter className="shrink-0 border-t px-4 py-3 max-sm:[&>button:not(:last-child)]:flex-none">
        <Button
          type="button"
          variant="ghost"
          size="lg"
          disabled={busy}
          onClick={step === "dates" ? onCancel : () => setStep("dates")}
        >
          {step === "dates" ? "Cancelar" : "Volver"}
        </Button>
        <Button
          type="submit"
          size="lg"
          className="sm:min-w-40"
          aria-busy={loading || undefined}
          disabled={loading || !canReview}
        >
          {loading && <Spinner aria-hidden data-icon="inline-start" />}
          {step === "review" ? "Confirmar cambios" : "Ver cotización"}
        </Button>
      </DialogFooter>
    </form>
  );
}
