import { useEffect, useMemo, useState } from "react";
import { useSelector } from "@tanstack/react-form";
import { useQuery } from "@tanstack/react-query";
import {
  previewWorkflow,
  type ReservationDetail,
  type WorkflowAction,
  type WorkflowCommand,
} from "./api.ts";
import { serverFieldErrors } from "./api-error.ts";
import { setServerErrors } from "./form-errors.ts";
import { useRoomTypes } from "./queries.ts";
import { reservationPreviewKey } from "./reservation-commands.ts";
import {
  billingPreviewKey,
  changeCheckIn,
  hasBillingChanges,
  minimumCheckOut,
  previewFieldErrors,
  roomEdits,
  validationPreviewActions,
} from "./reservation-editor.ts";
import { blurThenChange, useReservationForm } from "./reservation-form.tsx";
import {
  detailsDefaults,
  detailsSchema,
  schemaErrors,
  workflowDrafts,
  type DetailsValues,
} from "./reservation-form-schemas.ts";

function useDraftCommand(actionsKey: string) {
  return useMemo<WorkflowCommand>(
    () => ({
      requestId: crypto.randomUUID(),
      actions: JSON.parse(actionsKey) as WorkflowAction[],
    }),
    [actionsKey],
  );
}

export function emptyRoomDraft(): DetailsValues["rooms"][number] {
  return {
    id: crypto.randomUUID(),
    room: { roomTypeId: "", roomId: null, adults: "1", children: "0" },
    removed: false,
  };
}

export function useStayDraft({
  detail,
  onSubmit,
  roomsOnly = false,
  previewEnabled = true,
}: {
  detail: ReservationDetail;
  onSubmit: () => Promise<void>;
  roomsOnly?: boolean;
  previewEnabled?: boolean;
}) {
  const roomTypes = useRoomTypes();
  const [defaults] = useState(() => detailsDefaults(detail));
  const schema = useMemo(
    () => detailsSchema(roomTypes.data ?? [], { saved: detail }),
    [roomTypes.data, detail],
  );
  const form = useReservationForm({
    defaultValues: defaults,
    validationLogic: blurThenChange(),
    validators: {
      onDynamic: ({ value }) => {
        const fields = schemaErrors(schema.safeParse(value));
        return Object.keys(fields).length ? { fields } : undefined;
      },
    },
    onSubmit: async () => onSubmit(),
  });
  const values = useSelector(form.store, (state) => state.values);
  const submitting = useSelector(form.store, (state) => state.isSubmitting);
  const unchanged = useSelector(form.store, (state) => state.isDefaultValue);
  const drafts = workflowDrafts(values);
  const stay = { checkIn: values.checkIn, checkOut: values.checkOut };
  const validation = schema.safeParse(values);
  const localErrors = schemaErrors(validation);
  const countsValid = validation.success && !!roomTypes.data;
  const reservationChanged = JSON.stringify(defaults) !== JSON.stringify(detailsDefaults(detail));
  const changes = roomsOnly ? roomEdits(detail, drafts) : [];
  if (!roomsOnly && (stay.checkIn !== detail.checkIn || stay.checkOut !== detail.checkOut))
    changes.push({ type: "dates", ...stay });
  const dirty = !unchanged;
  const previewActions = validationPreviewActions(changes);
  const validationNeeded = previewActions.length > 0;
  const billingDirty = hasBillingChanges(detail, changes);
  const editCommand = useDraftCommand(JSON.stringify(changes));
  const validationCommand = useDraftCommand(JSON.stringify(previewActions));
  const [previewCommand, setPreviewCommand] = useState(validationCommand);
  const requestPricingKey = billingPreviewKey(detail, previewCommand.actions);
  useEffect(() => {
    const timer = setTimeout(() => setPreviewCommand(validationCommand), 300);
    return () => clearTimeout(timer);
  }, [validationCommand]);
  const editPreview = useQuery({
    queryKey: reservationPreviewKey(detail.id, "edit", previewCommand, requestPricingKey),
    queryFn: () => previewWorkflow(detail.id, previewCommand),
    enabled:
      previewEnabled &&
      !reservationChanged &&
      validationNeeded &&
      previewCommand.actions.length > 0 &&
      previewCommand === validationCommand &&
      countsValid,
    retry: false,
    refetchOnWindowFocus: false,
  });
  const previewCurrent = previewCommand === validationCommand;
  const previewLoaded =
    previewEnabled &&
    !reservationChanged &&
    previewCurrent &&
    editPreview.isSuccess &&
    !editPreview.isFetching;
  const previewReady =
    !validationNeeded || (previewLoaded && editPreview.data.validation.issues.length === 0);
  const previewFields = useMemo(
    () =>
      previewEnabled &&
      !reservationChanged &&
      validationNeeded &&
      previewCurrent &&
      !editPreview.isFetching
        ? editPreview.data && editPreview.isSuccess
          ? previewFieldErrors(editPreview.data.validation.issues, values.rooms)
          : serverFieldErrors(editPreview.error, "details")
        : null,
    [
      editPreview.error,
      editPreview.data,
      editPreview.isSuccess,
      editPreview.isFetching,
      previewEnabled,
      reservationChanged,
      validationNeeded,
      previewCurrent,
      values.rooms,
    ],
  );
  useEffect(() => {
    setServerErrors(form, previewFields ?? {});
  }, [form, previewFields]);
  return {
    form,
    drafts,
    reservationChanged,
    stay,
    roomTypes,
    dirty,
    submitting,
    errors: { ...localErrors, ...previewFields },
    minimumCheckOut: minimumCheckOut(stay.checkIn),
    changeCheckIn: (checkIn: string) => {
      const next = changeCheckIn({ checkIn, checkOut: form.getFieldValue("checkOut") }, checkIn);
      form.setFieldValue("checkOut", next.checkOut);
    },
    submission: {
      command: editCommand,
      valid: countsValid,
      allowed: countsValid && dirty && !reservationChanged && previewReady,
    },
    summary: {
      billing: countsValid && previewLoaded && previewReady ? editPreview.data.billing : undefined,
      billingChanged: billingDirty,
      issues: previewLoaded ? editPreview.data.validation.issues : [],
      calculating:
        previewEnabled &&
        !reservationChanged &&
        validationNeeded &&
        countsValid &&
        (!previewCurrent || editPreview.isPending || editPreview.isFetching),
      error:
        previewEnabled &&
        !reservationChanged &&
        validationNeeded &&
        countsValid &&
        previewCurrent &&
        !editPreview.isFetching &&
        !previewFields
          ? editPreview.error
          : null,
      retry: editPreview.refetch,
    },
  };
}
