import { cn } from "cn";
import { SummaryRow, accountStatus, accountStatusTextTone } from "@/components/balance-status";
import { Separator } from "@/components/ui/separator";
import type { ReservationDetail, WorkflowBilling } from "@/lib/api";
import { stayRange } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { occupantsLabel } from "@/lib/reservation-list";

type ReservedRoom = ReservationDetail["rooms"][number];

export function roomLabel(room: ReservedRoom) {
  const name = room.roomTypeName ?? "Habitación";
  return room.roomNumber ? `${name} · Hab. ${room.roomNumber}` : name;
}

export function ReservationEditQuote({
  bill,
  removedRooms = [],
  previousStay,
  currency,
}: {
  bill: WorkflowBilling;
  removedRooms?: ReservedRoom[];
  previousStay?: Pick<ReservationDetail, "checkIn" | "checkOut" | "totalCents">;
  currency: string;
}) {
  const status = accountStatus(bill);
  const money = (cents: number) => formatMoney(cents, currency);
  return (
    <>
      {previousStay && (
        <>
          <dl className="@container flex flex-col gap-2 [&>div]:@max-xs:flex-col [&_dd]:@max-xs:ml-0">
            <SummaryRow
              label="Fechas anteriores"
              value={stayRange(previousStay.checkIn, previousStay.checkOut)}
              className="text-muted-foreground"
            />
            <SummaryRow
              label="Nuevas fechas"
              value={stayRange(bill.checkIn, bill.checkOut)}
              className="[&>dd]:font-semibold"
            />
          </dl>
          <Separator />
        </>
      )}
      <dl className={cn("flex flex-col gap-2", !previousStay && "border-b pb-3")}>
        {previousStay && (
          <SummaryRow
            label="Total anterior"
            value={money(previousStay.totalCents)}
            className="text-muted-foreground"
          />
        )}
        <SummaryRow
          label="Nuevo total de la reserva"
          value={money(bill.totalCents)}
          className={cn(
            "items-baseline text-sm font-medium",
            previousStay && "[&>dd]:font-semibold",
          )}
        />
        <SummaryRow
          label={
            <span
              className={cn(
                "inline-flex items-center gap-1.5 font-medium",
                accountStatusTextTone[status.state],
              )}
            >
              <status.Icon aria-hidden className="size-3.5 shrink-0" />
              {status.label}
            </span>
          }
          value={money(status.cents)}
          className={cn(
            "items-baseline [&>dd]:text-sm [&>dd]:font-semibold",
            previousStay && "mt-2 [&>dd]:text-base",
          )}
        />
      </dl>
      {!previousStay && (
        <div className="flex flex-col gap-1">
          <h4 className="font-medium">Cargos por habitación</h4>
          <ol aria-label="Cargos de las habitaciones" className="divide-y">
            {bill.rooms.map((room) => (
              <li key={room.id} className="flex min-w-0 items-start justify-between gap-3 py-2">
                <div className="min-w-0">
                  <p className="wrap-anywhere">{room.roomTypeName ?? "Habitación"}</p>
                  <p className="wrap-anywhere text-muted-foreground">
                    {occupantsLabel([room])} ·{" "}
                    {room.roomNumber ? `Hab. ${room.roomNumber}` : "Sin asignar"}
                  </p>
                </div>
                <span className="shrink-0 tabular-nums">{money(room.totalCents)}</span>
              </li>
            ))}
          </ol>
        </div>
      )}
      {removedRooms.length > 0 && (
        <div className="flex flex-col gap-1 border-t pt-3">
          <h4 className="font-medium">Habitaciones que se quitarán</h4>
          <ul className="wrap-anywhere text-muted-foreground">
            {removedRooms.map((room) => (
              <li key={room.id}>{roomLabel(room)}</li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}
