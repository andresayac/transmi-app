import type { LngLat } from '@/lib/geo';

// ─── Trip planner ────────────────────────────────────────

export interface PlanPlace {
    name: string;
    lat: number;
    lng: number;
    /** Secondary line (address, locality) */
    detail?: string;
    kind?: 'gps' | 'home' | 'work' | 'saved' | 'station' | 'place' | 'map';
}

export interface PlanStop {
    id: string;
    /** Where a ride starts, TransMi's code of that station or stop ("TM0002", "151A01"), as in /estacion/… */
    code: string;
    name: string;
    lat: number;
    lng: number;
}

export interface PlanLine {
    id: string;
    code: string;
    name: string;
    longName: string;
    color: string;
    agency: string;
    /** "troncal" | "zonal" | "alimentador" | "cable" */
    kind: 'troncal' | 'zonal' | 'alimentador' | 'cable';
}

export interface PlanLeg {
    mode: 'WALK' | 'TRANSIT';
    durationMin: number;
    distanceM: number;
    distanceText: string;
    from: PlanStop;
    to: PlanStop;
    geometry: LngLat[];
    line?: PlanLine;
    /** Intermediate stops, excluding from/to */
    stops?: PlanStop[];
    suspendedStops?: number;
    /** Planned clock times (epoch ms). Trips saved by earlier versions don't have them */
    startsAt?: number;
    endsAt?: number;
    /** Rides: minutes at the stop before the bus leaves */
    waitMin?: number;
    /** Rides: after this one there may not be another today */
    lastBus?: boolean;
    /** Rides: its buses leave their usual way between these two stops */
    detour?: {
        from: string;
        to: string;
        /** The stop where the rider gets on (or off) is one they may skip */
        boarding: boolean;
        alighting: boolean;
    };
}

export interface Itinerary {
    id: string;
    /** From leaving the origin to arriving, waits included */
    durationMin: number;
    /** When to leave and when you arrive (epoch ms). Trips saved by earlier versions don't have them */
    departsAt?: number;
    arrivesAt?: number;
    walkMeters: number;
    walkMin: number;
    transfers: number;
    /** Pesos for the whole trip, transfers included */
    fare?: number;
    legs: PlanLeg[];
    bounds: [LngLat, LngLat] | null;
    tags: ItineraryTag[];
}

/**
 * 'fastest' is the one that arrives first, which isn't always the shortest: that one may leave later.
 * 'latest' is the one that leaves last, among those that get there by the time that was asked for.
 */
export type ItineraryTag = 'fastest' | 'latest' | 'fewest-transfers' | 'least-walking';

export interface PlanResponse {
    itineraries: Itinerary[];
    from: PlanPlace;
    to: PlanPlace;
    requestedAt: string;
}

// ─── Live arrivals ───────────────────────────────────────

export interface Arrival {
    routeId: number;
    code: string;
    destination: string;
    /** "6 min" / "Llegando" */
    label: string;
    /** With the traffic there is, rounded down. 0 = arriving, null = unknown */
    minutes: number | null;
    /** Minutes to the bus of the same route after this one, when it's already on its way */
    following?: number;
    /** How full they come, when the buses say it */
    occupancy?: Occupancy;
    followingOccupancy?: Occupancy;
    distanceLabel: string;
    color: string;
    textColor: string;
}

export interface ArrivalsResponse {
    stop: string;
    arrivals: Arrival[];
    updatedAt: string;
}

// ─── Live buses ──────────────────────────────────────────

export type Occupancy = 'VACIO' | 'MEDIO' | 'LLENO' | 'DESCONOCIDO';

export interface LiveBus {
    id: string;
    label: string;
    lat: number;
    lng: number;
    bearing: number;
    destination: string;
    occupancy: Occupancy;
    accessibility: string;
    status: string;
    lastSeen: string;
    /** Meters along the route as reported by the API (0 when unknown) */
    position: number;
}

export interface StopEta {
    vehicleId: number;
    label: string;
    /** With the traffic there is, rounded down */
    minutes: number;
    distanceM: number;
    occupancy: Occupancy;
    accessibility: string;
    destination: string;
    lat: number;
    lng: number;
}

// ─── Detours ─────────────────────────────────────────────

/** The buses of a route are taking another way between two of its stops. */
export interface Detour {
    id: string;
    /** When TransMilenio reported it (epoch ms) */
    since: number;
    /** The stops where they leave their way and come back to it */
    from: string;
    to: string;
    codes: string[];
    /** TransMi's routes that go through it, with the ids of the stops of that stretch, both ends included */
    routes: { id: string; code: string; name: string; stops: string[] }[];
}

// ─── Route detail ────────────────────────────────────────

export interface RouteStopDetail {
    id: string;
    code: string;
    name: string;
    address: string;
    lat: number;
    lng: number;
    /** Meters along the route */
    position: number;
    platform?: string;
    active: boolean;
    isPortal: boolean;
}

export interface RouteDetailNormalized {
    id: string;
    code: string;
    name: string;
    color: string;
    system: string;
    serviceType: string;
    schedules: { convencion: string; hora_inicio: string; hora_fin: string }[];
    stops: RouteStopDetail[];
    geometry: LngLat[];
}

// ─── Points of interest ──────────────────────────────────

export interface ServicePoint {
    name: string;
    address: string;
    lat: number;
    lng: number;
    locality: string;
    /** Opening hours: weekdays / saturdays / sundays-holidays */
    hours: { wk: string; sat: string; hol: string };
    distanceM?: number;
}

// ─── Weather ─────────────────────────────────────────────

/** A TuLlave card */
export interface CardBalance {
    /** Pesos */
    value: number;
    kind: string;
    /** As TransMilenio writes it ("2026-07-01 12:00:00 UTC"), or empty */
    lastTransaction: string;
}

export interface WeatherNow {
    temperature: number;
    code: number;
    isDay: boolean;
    precipitation: number;
    /** Minutes until rain starts in the next 2h, 0 = raining now, null = no rain expected */
    rainInMin: number | null;
    rainProbability: number;
    summary: string;
}
