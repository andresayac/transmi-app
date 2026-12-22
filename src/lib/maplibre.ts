import './maplibre.css';
import * as maplibregl from 'maplibre-gl';

// Its own file, so the bundler has to be told where it went
maplibregl.setWorkerUrl(new URL('maplibre-gl/dist/maplibre-gl-worker.mjs', import.meta.url).toString());

export default maplibregl;
