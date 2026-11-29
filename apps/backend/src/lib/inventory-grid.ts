import type { ReservationStatus } from "../db/schema";
import { adjustedPriceCents } from "./pricing";
import { ratePlans, type RatePlanCode } from "./rate-plans";
import { holdsInventory } from "./statuses";

export type GridStay = {
  roomTypeId: string;
  status: ReservationStatus;
  checkIn: string;
  checkOut: string;
};

export type GridClosure = {
  roomId: string;
  roomTypeId: string;
  starts: string;
  ends: string;
};

export type GridRate = {
  roomTypeId: string;
  date: string;
  priceCents: number;
};

export type GridRoomType = {
  id: string;
  name: string;
  maxAdults: number;
  maxChildren: number;
  baseRateCents: number;
};

function occupies(start: string, end: string, date: string) {
  return start <= date && end > date;
}

function nightLoad(date: string, stays: GridStay[], closures: GridClosure[]) {
  const booked = stays.filter((stay) => occupies(stay.checkIn, stay.checkOut, date)).length;
  const closed = new Set(
    closures
      .filter((closure) => occupies(closure.starts, closure.ends, date))
      .map((closure) => closure.roomId),
  ).size;
  return { booked, closed };
}

function planPrices(ordinaryCents: number): Record<RatePlanCode, number> {
  return {
    flexible: adjustedPriceCents(ordinaryCents, ratePlans.flexible.priceAdjustmentPercent),
    non_refundable: adjustedPriceCents(
      ordinaryCents,
      ratePlans.non_refundable.priceAdjustmentPercent,
    ),
  };
}

export function peakOccupied(dates: string[], stays: GridStay[], closures: GridClosure[]) {
  return new Map(
    Array.from(peakOccupancy(dates, stays, closures), ([typeId, peak]) => [typeId, peak.count]),
  );
}

export function peakOccupancy(dates: string[], stays: GridStay[], closures: GridClosure[]) {
  const active = stays.filter((stay) => holdsInventory(stay.status));
  const peaks = new Map<string, { count: number; date: string }>();
  const typeIds = new Set([
    ...active.map((stay) => stay.roomTypeId),
    ...closures.map((closure) => closure.roomTypeId),
  ]);
  for (const typeId of typeIds) {
    const typeStays = active.filter((stay) => stay.roomTypeId === typeId);
    const typeClosures = closures.filter((closure) => closure.roomTypeId === typeId);
    let peak = { count: 0, date: dates[0] };
    for (const date of dates) {
      const { booked, closed } = nightLoad(date, typeStays, typeClosures);
      if (booked + closed > peak.count) peak = { count: booked + closed, date };
    }
    peaks.set(typeId, peak);
  }
  return peaks;
}

export function inventoryGrid(
  dates: string[],
  types: GridRoomType[],
  capacity: ReadonlyMap<string, number>,
  stays: GridStay[],
  closures: GridClosure[],
  rates: GridRate[],
) {
  const active = stays.filter((stay) => holdsInventory(stay.status));
  const priceByType = new Map<string, Map<string, number>>();
  for (const rate of rates) {
    const byDate = priceByType.get(rate.roomTypeId) ?? new Map<string, number>();
    byDate.set(rate.date, rate.priceCents);
    priceByType.set(rate.roomTypeId, byDate);
  }

  return types
    .slice()
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((type) => {
      const rooms = capacity.get(type.id) ?? 0;
      const typeStays = active.filter((stay) => stay.roomTypeId === type.id);
      const typeClosures = closures.filter((closure) => closure.roomTypeId === type.id);
      const overrides = priceByType.get(type.id);
      return {
        id: type.id,
        name: type.name,
        maxAdults: type.maxAdults,
        maxChildren: type.maxChildren,
        baseRateCents: type.baseRateCents,
        capacity: rooms,
        nights: dates.map((date) => {
          const { booked, closed } = nightLoad(date, typeStays, typeClosures);
          const override = overrides?.get(date);
          const priceCents = override ?? type.baseRateCents;
          return {
            date,
            booked,
            closed,
            free: Math.max(0, rooms - booked - closed),
            priceCents,
            override: override !== undefined,
            planPrices: planPrices(priceCents),
          };
        }),
      };
    });
}
