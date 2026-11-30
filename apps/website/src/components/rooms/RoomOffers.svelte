<script lang="ts">
  import BookingSteps from "@/components/reservation/BookingSteps.svelte";
  import { occupancySummary } from "@/components/stay-search/stay-search";
  import { getWhatsAppLink } from "@/lib/constants";
  import { fill, formatDate, formatMoney } from "@/lib/reservation/format";
  import {
    firstOpenRequest,
    ratesOpen,
    searchParams,
    type RatePlanCode,
    type StaySearch,
  } from "@/lib/reservation/search";
  import {
    chooseRoom,
    lowestOffer,
    roomChoice,
    stayRates,
    type OffersFor,
  } from "@/lib/reservation/stay-draft";
  import type { RoomId } from "@/lib/rooms";
  import RoomCard from "./RoomCard.svelte";
  import RoomIcon from "./RoomIcon.svelte";
  import RoomRateStep from "./RoomRateStep.svelte";
  import RoomRateLoading from "./RoomRateLoading.svelte";
  import {
    belowHeader,
    primary,
    secondary,
    unavailable,
    type Phase,
    type RoomsBookingProps,
  } from "./room-view";
  import { totalLine } from "./room-rate";

  let {
    lang,
    text,
    searchCopy,
    action,
    reviewHref,
    rooms,
    details,
    phase,
    draft,
    offersFor,
    interactive,
    onChooseDates,
    onOpenRoom,
    onContinue,
    onPrevious,
    onNavigate,
    onPlan,
  }: Pick<
    RoomsBookingProps,
    "lang" | "text" | "searchCopy" | "action" | "reviewHref" | "rooms" | "details"
  > & {
    phase: Phase;
    draft: StaySearch;
    offersFor: OffersFor;
    interactive: boolean;
    onChooseDates: () => void;
    onOpenRoom: (room: RoomId) => void;
    onContinue: () => void;
    onPrevious: () => void;
    onNavigate: (event: MouseEvent, next: StaySearch) => void;
    onPlan: (plan: RatePlanCode) => void;
  } = $props();

  const total = $derived(draft.requests.length);
  const several = $derived(total > 1);
  const open = $derived(ratesOpen(draft));
  const ratesLoading = $derived(phase.kind === "loading" && open);
  const rates = $derived(
    phase.kind === "found" && firstOpenRequest(draft.requests) === total
      ? stayRates(draft, offersFor).sort((a, b) => a.totalCents - b.totalCents)
      : [],
  );
  const selected = $derived(rates.find((offer) => offer.ratePlan === draft.plan) ?? rates[0]);
  const onRates = $derived(phase.kind === "found" && open && selected !== undefined);
  const chosen = $derived(
    draft.requests.flatMap((request) => {
      const room = rooms.find((item) => item.id === request.room);
      return room ? [{ room, request }] : [];
    }),
  );
  const at = $derived(draft.at);
  const current = $derived(draft.requests[at]);
  const last = $derived(at === total - 1);
  const chooseLabel = $derived(last ? text["reservation.rate.see"] : text["reservation.room.choose"]);
  const canContinue = $derived(phase.kind === "found" && Boolean(current?.room && !current.failed));
  const roomDraft = $derived({ ...draft, at: 0 });
  const stepHref = (next: StaySearch) => `${action}?${searchParams(next)}#offer-steps`;
  const fromPrice = (cents: number, currency: string) =>
    fill(text["reservation.rate.from"], { price: formatMoney(cents, currency) });
</script>

<section class="bg-stone-100">
  <div class="mx-auto flex max-w-7xl flex-col gap-10 px-4 py-8 md:px-8 md:py-12">
    {#if ratesLoading}
      <div>
        <BookingSteps {text} current="rate" />
        <div class="mt-10" aria-busy="true"><RoomRateLoading {text} /></div>
      </div>
    {/if}
    <div hidden={ratesLoading} class="flex flex-col gap-10">
      <BookingSteps
        id="offer-steps"
        class={belowHeader}
        {text}
        current={onRates ? "rate" : "room"}
        hrefs={{ room: stepHref(roomDraft) }}
        onChangeRoom={interactive ? (event) => onNavigate(event, roomDraft) : undefined}
      />
      {#if onRates && phase.kind === "found" && selected}
        <RoomRateStep
          {lang}
          {text}
          {searchCopy}
          {reviewHref}
          {chosen}
          {draft}
          {phase}
          {rates}
          {selected}
          {interactive}
          {onPlan}
        />
      {:else}
        {#if phase.kind === "found"}
          <div>
            <h2 class="text-xl font-semibold text-stone-900">{text["rooms.liveOffers"]}</h2>
            <p class="mt-1 text-stone-700">
              <time datetime={draft.checkIn}>{formatDate(draft.checkIn, lang, { includeWeekday: false })}</time>
              –
              <time datetime={draft.checkOut}>{formatDate(draft.checkOut, lang, { includeWeekday: false })}</time>
              {#if !several && current}· {occupancySummary(searchCopy, current)}{/if}
            </p>
            {#if !several}
              <p class="mt-1 text-sm text-stone-600">
                {fill(text["reservation.offer.taxes"], { currency: phase.result.currency })}
              </p>
            {/if}
            {#if several && rates[0]}
              <p class="mt-3 font-semibold text-stone-900">
                {text["reservation.offer.total"]} · {fromPrice(
                  rates[0].totalCents,
                  phase.result.currency,
                )}
              </p>
            {/if}
          </div>
        {/if}
        {#if several && current}
          <div class="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2
                id="room-step-title"
                tabindex="-1"
                class="text-2xl font-semibold text-pretty text-stone-900 md:text-3xl"
              >
                {fill(text["reservation.room.sequence"], { n: at + 1, total })}
              </h2>
              <p class="mt-1 text-stone-700">{occupancySummary(searchCopy, current)}</p>
            </div>
            <div class="flex flex-wrap gap-3">
              {#if at > 0}
                <button type="button" disabled={!interactive} class={secondary} onclick={onPrevious}>
                  {fill(text["reservation.room.previous"], { n: at })}
                </button>
              {/if}
              {#if canContinue}
                <button type="button" disabled={!interactive} class={primary} onclick={onContinue}>
                  {last ? text["reservation.rate.see"] : text["reservation.room.next"]}
                </button>
              {/if}
            </div>
          </div>
        {/if}
        <ul class="grid gap-6 md:grid-cols-2 lg:grid-cols-3" aria-busy={phase.kind === "loading"}>
          {#each rooms as item (item.id)}
            {@const offers = offersFor(item.id)}
            {@const choice = roomChoice(draft, at, item.id, offersFor)}
            {@const lowest =
              phase.kind === "found" && offers ? lowestOffer(offers.offers) : undefined}
            {@const marked = several && current?.room === item.id}
            <li>
              <RoomCard
                room={item}
                {text}
                {details}
                {offers}
                {marked}
              >
                <div class="text-right">
                  {#if phase.kind === "idle"}
                    <button
                      type="button"
                      disabled={!interactive}
                      class={`w-full ${secondary}`}
                      onclick={onChooseDates}
                    >
                      <RoomIcon name="calendar" class="size-5 shrink-0" />
                      {text["reservation.room.chooseDates"]}
                    </button>
                  {:else if phase.kind === "loading"}
                    <div
                      aria-hidden="true"
                      class="ml-auto h-8 w-36 bg-stone-100 motion-safe:animate-pulse"
                    ></div>
                    <p class="mt-1 text-sm text-stone-600">{totalLine(phase, text)}</p>
                    <button type="button" disabled class={`mt-4 w-full ${primary} disabled:opacity-50`}>
                      {chooseLabel}
                    </button>
                  {:else if phase.kind === "found"}
                    {#if choice === "sold_out"}
                      <button type="button" disabled class={unavailable}>
                        {text["reservation.room.soldOut"]}
                      </button>
                    {:else if choice === "too_many_guests"}
                      <button type="button" disabled class={unavailable}>
                        {text["reservation.room.tooManyGuests"]}
                      </button>
                    {:else if choice === "choosable" && lowest}
                      <p class="text-2xl leading-8 font-semibold text-stone-900 tabular-nums">
                        {fromPrice(lowest.totalCents, phase.result.currency)}
                      </p>
                      <p class="mt-1 text-sm text-stone-600">{totalLine(phase, text)}</p>
                      {#if several}
                        <button
                          id={`room-rates-${item.id}`}
                          type="button"
                          disabled={!interactive}
                          class={`mt-4 w-full ${primary}`}
                          aria-pressed={marked}
                          onclick={() => onOpenRoom(item.id)}
                        >
                          {marked ? text["reservation.room.chosen"] : chooseLabel}
                        </button>
                      {:else}
                        {@const next = chooseRoom(draft, item.id, offersFor)}
                        <a
                          id={`room-rates-${item.id}`}
                          class={`mt-4 w-full ${primary}`}
                          href={stepHref(next)}
                          data-astro-prefetch="false"
                          aria-label={fill(text["reservation.rate.seeLabel"], { room: item.name })}
                          onclick={(event) => onNavigate(event, next)}
                        >
                          {chooseLabel}
                        </a>
                      {/if}
                    {:else}
                      {@const [before, after] =
                        text["reservation.room.offline"].split("{whatsapp}")}
                      <p class="text-left font-semibold text-stone-900">
                        {before}<a
                          href={getWhatsAppLink(text["whatsapp.prefill"])}
                          target="_blank"
                          rel="noopener noreferrer"
                          class="underline decoration-accent-500 decoration-2 underline-offset-4 hover:text-accent-800"
                        >
                          WhatsApp
                        </a>{after}
                      </p>
                    {/if}
                  {/if}
                </div>
              </RoomCard>
            </li>
          {/each}
        </ul>
        {#if phase.kind === "found"}
          {#each draft.requests as request, index (index)}
            {#if index !== at && (!request.room || request.failed)}
              <section class="border-t border-stone-300 pt-4">
                <h3 class="font-semibold">{fill(text["reservation.room.sequence"], { n: index + 1, total })}</h3>
                <p class="mt-1 text-sm text-stone-700">{occupancySummary(searchCopy, request)}</p>
                <ul class="mt-3 grid gap-3 md:grid-cols-2 lg:grid-cols-3">
                  {#each rooms as item (item.id)}
                    {@const choice = roomChoice(draft, index, item.id, offersFor)}
                    {@const offers = offersFor(item.id)}
                    {@const lowest = offers && lowestOffer(offers.offers)}
                    {#if choice === "choosable" && lowest}
                      <li class="border border-stone-200 bg-white p-3">
                        <p class="mb-1 font-semibold">{item.name}</p>
                        <p class="text-sm text-stone-700">
                          {fromPrice(lowest.totalCents, phase.result.currency)}
                        </p>
                      </li>
                    {:else if choice === "sold_out"}
                      <li class="border border-stone-200 bg-white p-3">
                        <p class="font-semibold">{item.name}</p>
                        <p class="text-sm text-stone-700">{text["reservation.room.soldOut"]}</p>
                      </li>
                    {/if}
                  {/each}
                </ul>
              </section>
            {/if}
          {/each}
        {/if}
      {/if}
    </div>
  </div>
</section>
