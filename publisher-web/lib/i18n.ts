'use client';

import { createContext, useContext } from 'react';

export type Locale = 'en' | 'es';
export const LocaleContext = createContext<Locale>('en');

const spanish = {
  Composer: 'Editor',
  Queue: 'Cola',
  Calendar: 'Calendario',
  Media: 'Medios',
  Connectors: 'Conectores',
  Analytics: 'Analítica',
  Sources: 'Fuentes',
  Reviews: 'Revisiones',
  Settings: 'Ajustes',
  'Skip to main content': 'Saltar al contenido principal',
  Language: 'Idioma',
  Sections: 'Secciones',
  'Toggle theme': 'Cambiar tema',
  'Quick Jump': 'Atajos',
  'Dry-Run': 'Simulación',
  'No live publishing': 'Sin envíos reales',
  'Sign in to continue.': 'Inicia sesión para continuar.',
  'Enter local studio': 'Entrar al estudio local',
  'New draft': 'Nuevo borrador',
  'Edit draft': 'Editar borrador',
  'Save draft': 'Guardar borrador',
  Drafts: 'Borradores',
  Draft: 'Borrador',
  Write: 'Escribir',
  Preview: 'Vista previa',
  'Split preview': 'Vista dividida',
  Plan: 'Planificar',
  Analyze: 'Analizar',
  'Simulate orchestration': 'Simular orquestación',
  'Simulate batch': 'Simular lote',
  'Request review': 'Solicitar revisión',
  Schedule: 'Programar',
  'Import batch (JSON/CSV)': 'Importar lote (JSON/CSV)',
  'View calendar': 'Ver calendario',
  'Open in Composer': 'Abrir en el editor',
  'Edit in Composer': 'Editar en el editor',
  'Open Composer': 'Abrir el editor',
  Focus: 'Enfoque',
  'Exit focus': 'Salir del enfoque',
  'Copy thread': 'Copiar hilo',
  Copied: 'Copiado',
  Duplicate: 'Duplicar',
  Refresh: 'Actualizar',
  Reschedule: 'Reprogramar',
  'Create rule': 'Crear regla',
  'Check connections': 'Verificar conexiones',
  'Save order': 'Guardar orden',
  'Back to Composer': 'Volver al editor',
  'Create token': 'Crear token',
  'Copy instructions': 'Copiar instrucciones',
  'Load as local draft (dry-run)': 'Cargar como borrador local (simulación)',
  'Request A3': 'Solicitar A3',
  'Approve once': 'Aprobar una vez',
  Cancel: 'Cancelar',
  'Load demo campaign': 'Cargar campaña de prueba',
  'View safety audit': 'Ver auditoría de seguridad',
  'Clear demo data': 'Borrar datos de prueba',
  'Add destination': 'Agregar destino',
  'Switch format of first destination': 'Cambiar formato del primer destino',
  'Add post to thread': 'Agregar post al hilo',
  'Schedule (dry-run)': 'Programar (dry-run)',
  'Toggle preview': 'Alternar vista previa',
  'AI generate first draft': 'IA: generar primer borrador',
  'AI iterate on draft': 'IA: iterar el borrador',
  'AI expand to channels': 'IA: expandir a canales',
  'Toggle Light / Dark theme': 'Cambiar tema claro / oscuro',
  'Toggle Focus mode': 'Alternar modo enfoque',
  'Dry-Run guide': 'Guía de simulación',
  Import: 'Importar',
  'Adapt copy': 'Adaptar texto',
  Simulate: 'Simular',
  Safety: 'Seguridad',
};

export type Label = keyof typeof spanish;
const english = (label: Label) => label;
const translate = (label: Label) => spanish[label];

export function useTranslations() {
  return useContext(LocaleContext) === 'es' ? translate : english;
}
