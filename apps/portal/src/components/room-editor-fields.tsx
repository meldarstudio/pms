import { useEffect, useId, useRef } from "react";
import { useSelector } from "@tanstack/react-form";
import { GuestCount } from "@/components/guest-count";
import { FieldError, FieldGroup } from "@/components/ui/field";
import { nightsBetween } from "@/lib/dates";
import { useAvailability, useRooms, useRoomTypes } from "@/lib/queries";
import { withReservationForm } from "@/lib/reservation-form";
import { emptyDetails } from "@/lib/reservation-form-schemas";

export function useRoomAssignmentOptions(
  stay: { checkIn: string; checkOut: string },
  reservationId: string,
) {
  const nights = nightsBetween(stay.checkIn, stay.checkOut);
  const enabled = nights >= 1 && nights <= 60;
  const availability = useAvailability(stay.checkIn, stay.checkOut, enabled, {
    excludeReservationId: reservationId,
  });
  const types = availability.data?.roomTypes ?? [];
  return {
    types,
    assignable: new Set(types.flatMap((type) => type.freeRoomIds)),
    ready: enabled && availability.isSuccess,
    error: availability.error?.message,
    retry: availability.refetch,
  };
}

export const RoomEditorFields = withReservationForm({
  defaultValues: emptyDetails,
  props: {
    roomIndex: 0,
    reservationId: "",
    availableTypeIds: new Set<string>(),
    typesReady: false,
    blockedRoomIds: new Set<string>(),
    errors: {} as Record<string, string>,
  },
  render: function RoomEditorFields({
    form,
    roomIndex,
    reservationId,
    availableTypeIds,
    typesReady,
    blockedRoomIds,
    errors,
  }) {
    const types = useRoomTypes();
    const rooms = useRooms();
    const room = useSelector(form.store, (state) => state.values.rooms[roomIndex].room);
    const type = types.data?.find((item) => item.id === room.roomTypeId);
    const stay = useSelector(form.store, (state) => ({
      checkIn: state.values.checkIn,
      checkOut: state.values.checkOut,
    }));
    const availability = useRoomAssignmentOptions(stay, reservationId);
    const roomTypeId = useRef(room.roomTypeId);
    useEffect(() => {
      roomTypeId.current = room.roomTypeId;
    }, [room.roomTypeId]);
    const capacity = errors[`rooms[${roomIndex}].room`];
    const capacityId = useId();
    const assignmentError = errors[`rooms[${roomIndex}].room.roomId`];
    const assignmentErrorId = useId();
    const typeError = room.roomTypeId && errors[`rooms[${roomIndex}].room.roomTypeId`];
    const typeErrorId = useId();

    return (
      <FieldGroup className="gap-3 *:data-[slot=field-group]:gap-3">
        <FieldGroup className="grid @min-[21rem]/field-group:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] [&_[data-slot=select-value]]:min-w-0">
          <form.AppField
            name={`rooms[${roomIndex}].room.roomTypeId`}
            listeners={{
              onChange: ({ value }) => {
                if (value !== roomTypeId.current)
                  form.setFieldValue(`rooms[${roomIndex}].room.roomId`, null);
              },
            }}
          >
            {(field) => (
              <field.Choice
                label="Tipo de habitación"
                placeholder="Selecciona un tipo"
                disabled={!typesReady}
                groupErrorId={typeError ? typeErrorId : undefined}
                options={(types.data ?? [])
                  .filter((type) => type.id === room.roomTypeId || availableTypeIds.has(type.id))
                  .map((type) => ({ value: type.id, label: type.name }))}
              />
            )}
          </form.AppField>
          <form.AppField name={`rooms[${roomIndex}].room.roomId`}>
            {(field) => (
              <field.Choice
                label="Asignación"
                nullable
                disabled={!availability.ready || !room.roomTypeId}
                groupErrorId={assignmentError ? assignmentErrorId : undefined}
                options={[
                  { value: "none", label: "Sin asignar" },
                  ...(rooms.data ?? [])
                    .filter(
                      (r) =>
                        r.id === room.roomId ||
                        (r.roomTypeId === room.roomTypeId &&
                          !blockedRoomIds.has(r.id) &&
                          availability.assignable.has(r.id)),
                    )
                    .map((r) => ({
                      value: r.id,
                      label: r.number,
                      disabled:
                        blockedRoomIds.has(r.id) ||
                        (availability.ready && !availability.assignable.has(r.id)) ||
                        r.roomTypeId !== room.roomTypeId,
                    })),
                ]}
              />
            )}
          </form.AppField>
        </FieldGroup>
        <FieldGroup className="grid grid-cols-2">
          <GuestCount
            label="Adultos"
            value={Number(room.adults)}
            min={1}
            max={Math.min(100, type?.maxAdults ?? 100)}
            errorId={capacity ? capacityId : undefined}
            onChange={(value) =>
              form.setFieldValue(`rooms[${roomIndex}].room.adults`, String(value))
            }
          />
          <GuestCount
            label="Niños"
            value={Number(room.children)}
            min={0}
            max={Math.min(100, type?.maxChildren ?? 100)}
            errorId={capacity ? capacityId : undefined}
            onChange={(value) =>
              form.setFieldValue(`rooms[${roomIndex}].room.children`, String(value))
            }
          />
        </FieldGroup>
        {capacity && <FieldError id={capacityId}>{capacity}</FieldError>}
        {typeError && <FieldError id={typeErrorId}>{typeError}</FieldError>}
        {assignmentError && <FieldError id={assignmentErrorId}>{assignmentError}</FieldError>}
      </FieldGroup>
    );
  },
});
