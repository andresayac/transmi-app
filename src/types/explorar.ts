export interface Troncal {
    id: string;
    letra: string;
    nombre: string;
    color: string;
    ruta_esquema_pdf: string | null;
}

export interface Estacion {
    id: string;
    codigo: string;
    nombre: string;
    direccion: string;
    coordenada?: string;
    sistema?: string | null;
    /** No bus stops here for now */
    closed?: boolean;
}

export interface ZonaOperacional {
    id: string;
    nombre: string;
    /** How many routes it has ("cantiad": the feed's own typo) */
    cantiad: string;
}

export interface Parada {
    id: string;
    codigo: string;
    nombre: string;
    nombreSinTilde: string;
    direccion: string;
    coordenada: string;
    sistema: string;
}

