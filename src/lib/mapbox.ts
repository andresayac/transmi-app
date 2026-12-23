'use client';

// mapbox-gl.css is imported from globals.css inside a cascade layer (see there)
import { useSyncExternalStore } from 'react';
import type { GeoJSONSource, Map as MapboxMap, MapOptions } from 'mapbox-gl';
import { dayPeriod } from '@/lib/schedule';
import { MAPBOX_TOKEN, BOGOTA_CENTER } from '@/utils/constants';
import { isDataSaver } from '@/lib/dataSaver';
import { isDesktop } from '@/lib/layout';

export type MapboxGL = typeof import('mapbox-gl').default;
export type LightPreset = 'dawn' | 'day' | 'dusk' | 'night';
export type MapLightPref = 'auto' | 'day' | 'night';

/**
 * Who draws the map. "mapbox" is mapbox-gl with the Standard style (monochrome,
 * 3D, light presets). "openfreemap" needs no key: OpenStreetMap tiles drawn by
 * MapLibre, for when there's no Mapbox token or Mapbox refuses it. mapbox-gl
 * can't draw them itself: without a valid token it shows nothing at all.
 */
export type MapProvider = 'mapbox' | 'openfreemap';

const PROVIDER_KEY = 'transmi-map-provider';
let provider: MapProvider | null = null;
const listeners = new Set<() => void>();

/** Env override, else what this session learned, else Mapbox when there's a token. */
export function mapProvider(): MapProvider {
    if (provider) return provider;
    const forced = process.env.NEXT_PUBLIC_MAP_PROVIDER;
    if (forced === 'mapbox' || forced === 'openfreemap') return (provider = forced);
    let refused = false;
    try { refused = sessionStorage.getItem(PROVIDER_KEY) === 'openfreemap'; } catch { /* storage unavailable */ }
    return (provider = MAPBOX_TOKEN && !refused ? 'mapbox' : 'openfreemap');
}

/** Mapbox refused the token: from now on, every map of this session is the other one. */
function leaveMapbox() {
    provider = 'openfreemap';
    try { sessionStorage.setItem(PROVIDER_KEY, provider); } catch { /* storage unavailable */ }
    console.warn('[mapa] Mapbox rechazó el token: revísalo, o la cuenta. Usando OpenFreeMap como mapa base.');
    listeners.forEach((notify) => notify());
}

function onProviderChange(notify: () => void) {
    listeners.add(notify);
    return () => { listeners.delete(notify); };
}

/** Changes when the map has to be made again: another provider, or the fallback's other style (day and night are different ones). */
export function useBasemap(light: MapLightPref): string {
    const current = useSyncExternalStore(onProviderChange, mapProvider, () => 'mapbox' as const);
    return current === 'mapbox' ? current : openFreeMapStyle(lightPresetFor(light));
}

const libraries: Partial<Record<MapProvider, Promise<MapboxGL>>> = {};

/** The library that draws the map, loaded once and only by pages that show one. MapLibre started as mapbox-gl and is used here the same way. */
export function loadMapLibrary(): Promise<MapboxGL> {
    const current = mapProvider();
    return (libraries[current] ??= current === 'mapbox'
        ? import('mapbox-gl').then((m) => {
            m.default.accessToken = MAPBOX_TOKEN;
            return m.default;
        })
        : import('./maplibre').then((m) => m.default as unknown as MapboxGL));
}

/** Font stack for symbol layers, valid for the active basemap's glyph server. */
export function mapFont(weight: 'regular' | 'bold' = 'bold'): string[] {
    if (mapProvider() === 'openfreemap') return [weight === 'bold' ? 'Noto Sans Bold' : 'Noto Sans Regular'];
    return [weight === 'bold' ? 'DIN Pro Medium' : 'DIN Pro Regular', 'Arial Unicode MS Regular'];
}

/** Map light follows the real sky over Bogotá unless the user pinned day or night. */
export function lightPresetFor(pref: MapLightPref = 'auto'): LightPreset {
    if (pref === 'day') return 'day';
    if (pref === 'night') return 'night';
    return dayPeriod();
}

/** Night presets render dark: use light strokes/labels on top of them. */
export function isDarkPreset(preset: LightPreset) {
    return preset === 'night' || preset === 'dusk';
}

export interface CreateMapOptions {
    container: HTMLElement;
    center?: [number, number];
    zoom?: number;
    pitch?: number;
    bearing?: number;
    light?: MapLightPref;
    /** A panel covers part of it: the sheet on phones, the side panel on computers */
    underPanel?: boolean;
}

/**
 * Mapbox Standard in its monochrome theme — the city in black and white, so the
 * only color on the map is the transit data drawn on top of it — or a monochrome
 * OpenStreetMap basemap when Mapbox isn't available.
 */
export async function createMap({ container, center = BOGOTA_CENTER, zoom = 12, pitch = 45, bearing = -12, light = 'auto', underPanel = false }: CreateMapOptions): Promise<MapboxMap> {
    const library = await loadMapLibrary();
    const preset = lightPresetFor(light);
    // Data saver: flat map (tilting loads tiles up to the horizon) and no 3D models
    const flat = isDataSaver();
    const onMapbox = mapProvider() === 'mapbox';

    const map = new library.Map({
        container,
        center,
        zoom,
        pitch: flat ? 0 : pitch,
        bearing,
        attributionControl: false,
        ...(flat && { maxPitch: 0 }),
        ...(onMapbox
            ? {
                style: 'mapbox://styles/mapbox/standard',
                antialias: !flat,
                config: {
                    basemap: {
                        theme: 'monochrome',
                        lightPreset: preset,
                        showPointOfInterestLabels: false,
                        showTransitLabels: false,
                        show3dObjects: !flat,
                    },
                },
            }
            : { style: openFreeMapStyle(preset), canvasContextAttributes: { antialias: !flat } }),
    } as MapOptions);
    // The license wants the credits in sight: in a corner that no panel covers
    map.addControl(new library.AttributionControl({ compact: true }), !underPanel ? 'bottom-left' : isDesktop() ? 'bottom-right' : 'top-left');

    if (onMapbox) {
        watchDenials(map);
    } else {
        const addLayer = map.addLayer.bind(map);
        map.addLayer = (layer, beforeId) => addLayer(forMapLibre(layer), beforeId);
        if (!flat) map.once('style.load', () => addBuildings(map, isDarkPreset(preset)));
    }
    return map;
}

/** Mapbox refuses the token (401, 403: wrong, restricted to another site, account without billing): change provider. */
function watchDenials(map: MapboxMap) {
    let styled = false;
    let denied = 0;
    const onStyle = () => { styled = true; };
    const onError = (e: { error: Error }) => {
        // Failed requests carry the HTTP status on the error object
        const status = (e?.error as Error & { status?: number })?.status;
        if (status !== 401 && status !== 403) return;
        // Without its style there's no map at all; a tile or two can fail on their own
        if (styled && ++denied < 3) return;
        stop();
        leaveMapbox();
    };
    const timer = setTimeout(stop, 20000);
    function stop() {
        clearTimeout(timer);
        map.off('error', onError);
        map.off('style.load', onStyle);
    }
    map.on('style.load', onStyle);
    map.on('error', onError);
    map.once('remove', stop);
}

const openFreeMapStyle = (preset: LightPreset) => `https://tiles.openfreemap.org/styles/${isDarkPreset(preset) ? 'dark' : 'positron'}`;

type AnyLayer = Parameters<MapboxMap['addLayer']>[0];

/** Our layers name the slots and the light of Mapbox's Standard style, and MapLibre rejects a layer with words it doesn't know. */
export function forMapLibre(layer: AnyLayer): AnyLayer {
    const plain = { ...layer } as Record<string, unknown>;
    delete plain.slot;
    if (plain.paint) plain.paint = Object.fromEntries(Object.entries(plain.paint).filter(([name]) => !name.endsWith('-emissive-strength')));
    return plain as unknown as AnyLayer;
}

/** Fallback basemap: extrude OpenStreetMap buildings so the city still reads in 3D. */
function addBuildings(map: MapboxMap, dark: boolean) {
    if (!map.getSource('openmaptiles')) return;
    map.addLayer({
        id: 'ofm-3d-buildings',
        type: 'fill-extrusion',
        source: 'openmaptiles',
        'source-layer': 'building',
        minzoom: 14,
        paint: {
            'fill-extrusion-color': dark ? '#1c1c1c' : '#e4e4e4',
            'fill-extrusion-height': ['coalesce', ['get', 'render_height'], 8],
            'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0],
            'fill-extrusion-opacity': 0.85,
        },
    });
}

/** Change the light of a map already on screen. Only Mapbox can: the fallback is made again (see useBasemap). */
export function setMapLight(map: MapboxMap, pref: MapLightPref) {
    if (mapProvider() !== 'mapbox') return;
    try {
        map.setConfigProperty('basemap', 'lightPreset', lightPresetFor(pref));
    } catch { /* style not ready yet */ }
}

/** The zoom at which a cluster opens. mapbox-gl answers through a callback, MapLibre with a promise. */
export function clusterZoom(map: MapboxMap, sourceId: string, clusterId: number): Promise<number> {
    return new Promise((resolve, reject) => {
        const source = map.getSource(sourceId) as GeoJSONSource;
        const answer = source.getClusterExpansionZoom(clusterId, (err, zoom) => {
            if (err || zoom == null) reject(err ?? new Error('no zoom'));
            else resolve(zoom);
        }) as unknown;
        if (answer instanceof Promise) answer.then(resolve, reject);
    });
}

/** Remove layers and their source if present (safe to call repeatedly). */
export function removeLayers(map: MapboxMap, layerIds: string[], sourceIds: string[] = []) {
    for (const id of layerIds) {
        try { if (map.getLayer(id)) map.removeLayer(id); } catch { /* ignore */ }
    }
    for (const id of sourceIds) {
        try { if (map.getSource(id)) map.removeSource(id); } catch { /* ignore */ }
    }
}
