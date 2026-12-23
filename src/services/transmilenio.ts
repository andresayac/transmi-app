import { api } from '@/lib/api';
import type { RouteSearchResult } from '@/types/route';
import type { Estacion, Troncal, ZonaOperacional } from '@/types/explorar';
import type { CardBalance, PlanPlace } from '@/types/transit';

const MINUTES = 60 * 1000;

const kept = new Map<string, { at: number; answer: Promise<unknown> }>();

/** An answer that barely changes: asked once and shared by every screen while it's recent. Failures aren't kept. */
function remember<T>(url: string, ttl: number): Promise<T> {
    const known = kept.get(url);
    if (known && Date.now() - known.at < ttl) return known.answer as Promise<T>;
    const answer = api<T>(url);
    const entry = { at: Date.now(), answer };
    kept.set(url, entry);
    answer.catch(() => { if (kept.get(url) === entry) kept.delete(url); });
    return answer;
}

const id = encodeURIComponent;

/** Every route with its timetable. The service worker keeps a copy, so searching also works without signal. */
export const getRoutes = async () => (await remember<{ routes: RouteSearchResult[] }>('/api/rutas', 60 * MINUTES)).routes;

export const getTroncales = async () =>
    (await remember<{ lista_troncales: Troncal[] }>('/api/troncales', 60 * MINUTES)).lista_troncales;

export const getTroncalStations = async (troncalId: string) =>
    (await remember<{ lista_estaciones: Estacion[] }>(`/api/troncales/${id(troncalId)}/estaciones`, 60 * MINUTES)).lista_estaciones;

/** Every route that stops at a station or zonal stop. */
export const getStopRoutes = async (stopId: string) =>
    (await remember<{ lista_rutas: RouteSearchResult[] }>(`/api/estaciones/${id(stopId)}/rutas`, 5 * MINUTES)).lista_rutas;

export const getZones = async () =>
    (await remember<{ lista_zonas: ZonaOperacional[] }>('/api/zonas', 60 * MINUTES)).lista_zonas;

export const getZoneRoutes = async (zoneId: string) =>
    (await remember<{ lista_rutas: RouteSearchResult[] }>(`/api/zonas/${id(zoneId)}/rutas`, 5 * MINUTES)).lista_rutas;

/** The stations or stops closest to a place, nearest first: `{ stations }`. */
export const nearbyUrl = (lat: number, lng: number, sistema: 'TransMilenio' | 'TransMiZonal', limit = 4) =>
    `/api/stations/nearby?lat=${lat.toFixed(5)}&lng=${lng.toFixed(5)}&limit=${limit}&sistema=${sistema}`;

/** Balance of a TuLlave card, or null when TransMilenio doesn't know the number. */
export const getCardBalance = async (cardNumber: string) =>
    (await api<{ card: CardBalance | null }>('/api/saldo', { body: { numero_tarjeta: cardNumber } })).card;

/** Fare of a trip, in pesos. */
export const getFare = async () => (await remember<{ fare: number }>('/api/info', 24 * 60 * MINUTES)).fare;

/** The place at some coordinates: an address or a landmark. */
export const placeAt = (lat: number | string, lng: number | string, signal?: AbortSignal) =>
    api<PlanPlace>(`/api/geocode/reverse?lat=${lat}&lng=${lng}`, { signal });
