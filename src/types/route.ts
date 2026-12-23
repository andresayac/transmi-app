export interface RouteSearchResult {
    id: string;
    codigo: string;
    nombre: string;
    tipoServicio: string;
    color: string;
    horarios?: {
        data: RouteSchedule[];
    };
}

export interface RouteSchedule {
    convencion: string;
    hora_inicio: string;
    hora_fin: string;
}

