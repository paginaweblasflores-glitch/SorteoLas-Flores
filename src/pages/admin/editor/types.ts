export type RaffleStatus = 'activo' | 'pendiente' | 'finalizado';

export type QuestionDraft = {
  id: string;
  texto: string;
  tipo: 'texto' | 'seleccion_unica' | 'seleccion_multiple';
  opciones: string[];
  requerida: boolean;
};

export const EMPTY_FORM = {
  nombre: '', descripcion: '', tipo: 'clasica' as string, fechaInicio: '', fechaFin: '',
  premioNombre: '', imagenUrl: '', fondoUrl: '', estado: 'pendiente' as RaffleStatus, soloEnLocal: false,
};

export type RaffleForm = typeof EMPTY_FORM;
