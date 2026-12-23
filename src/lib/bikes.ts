import { haversine, type LatLng } from './geo';

/** A dock of Bogotá's public bikes, as it is right now. */
export interface BikeStation extends LatLng {
    name: string;
    /** Ready to take, without the cargo bikes and handbikes */
    bikes: number;
    electric: number;
    /** Free places to leave one */
    docks: number;
    renting: boolean;
    returning: boolean;
}

/** Part of a walk done by bike: from where to where, and how long it takes door to door. */
export interface BikeOption {
    take: Pick<BikeStation, 'name' | 'lat' | 'lng' | 'bikes' | 'electric'>;
    leave: Pick<BikeStation, 'name' | 'lat' | 'lng' | 'docks'>;
    minutes: number;
}

/** Walks shorter than this aren't worth finding a bike for */
export const BIKE_WALK_MIN = 8;
/** …nor bikes that save less than this */
export const BIKE_SAVES_MIN = 4;

/** Streets aren't straight lines */
const WALK_DETOUR = 1.3, RIDE_DETOUR = 1.35;
const WALK_M_PER_MIN = 75;
/** 12 km/h, with its traffic lights */
const RIDE_M_PER_MIN = 200;
/** Unlocking it and leaving it */
const HANDLING_MIN = 2;
/** Farther than this from either end it's no longer a shortcut */
const NEAR_M = 500;
/** The last one may be gone by the time the rider gets there */
const SPARE = 2;

const minutesBetween = (a: LatLng, b: LatLng, detour: number, speed: number) => (haversine(a, b) * detour) / speed;

/** The quickest way of doing a walk with a bike in the middle, or null if there's none near both ends. */
export function bikeFor(stations: BikeStation[], from: LatLng, to: LatLng): BikeOption | null {
    const near = (place: LatLng, ok: (s: BikeStation) => boolean) => stations.filter((s) => ok(s) && haversine(place, s) <= NEAR_M);
    let best: BikeOption | null = null;
    for (const take of near(from, (s) => s.renting && s.bikes >= SPARE)) {
        for (const leave of near(to, (s) => s.returning && s.docks >= SPARE)) {
            if (take === leave) continue;
            const minutes = Math.ceil(minutesBetween(from, take, WALK_DETOUR, WALK_M_PER_MIN)
                + minutesBetween(take, leave, RIDE_DETOUR, RIDE_M_PER_MIN) + HANDLING_MIN
                + minutesBetween(leave, to, WALK_DETOUR, WALK_M_PER_MIN));
            if (best && best.minutes <= minutes) continue;
            best = {
                take: { name: take.name, lat: take.lat, lng: take.lng, bikes: take.bikes, electric: take.electric },
                leave: { name: leave.name, lat: leave.lat, lng: leave.lng, docks: leave.docks },
                minutes,
            };
        }
    }
    return best;
}
