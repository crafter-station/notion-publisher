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
  Providers: 'Proveedores',
  Agents: 'Agentes',
  'Agents & Integrations': 'Agentes e integraciones',
  'Channels & integrations': 'Canales e integraciones',
  'Connect apps': 'Conectar apps',
  'Channel formats': 'Formatos de canales',
  Events: 'Eventos',
  Onboarding: 'Configuración inicial',
  'Onboarding / Setup': 'Configuración inicial',
  'Game publishing proposals': 'Propuestas de publicación de juegos',
  Analytics: 'Analítica',
  Sources: 'Fuentes',
  Reviews: 'Revisiones',
  Settings: 'Ajustes',
  'Skip to main content': 'Saltar al contenido principal',
  Language: 'Idioma',
  Sections: 'Secciones',
  'Toggle theme': 'Cambiar tema',
  'Quick Jump': 'Atajos',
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
  Publish: 'Publicar',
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
  'Load as local draft': 'Cargar como borrador local',
  'Request A3': 'Solicitar A3',
  'Approve once': 'Aprobar una vez',
  Cancel: 'Cancelar',
  'Load demo campaign': 'Cargar campaña de prueba',
  'View safety audit': 'Ver auditoría de seguridad',
  'Clear demo data': 'Borrar datos de prueba',
  'Add destination': 'Agregar destino',
  'Switch format of first destination': 'Cambiar formato del primer destino',
  'Add post to thread': 'Agregar post al hilo',
  'Toggle preview': 'Alternar vista previa',
  'AI generate first draft': 'IA: generar primer borrador',
  'AI iterate on draft': 'IA: iterar el borrador',
  'AI expand to channels': 'IA: expandir a canales',
  'Suggest channels': 'Sugerir canales',
  'Adapt cascade': 'Adaptar a todos los canales',
  'Open draft chat': 'Abrir chat del borrador',
  'Toggle Light / Dark theme': 'Cambiar tema claro / oscuro',
  'Toggle Focus mode': 'Alternar modo enfoque',
  'Toggle sidebar': 'Alternar barra lateral',
  'Publishing guide': 'Guía de publicación',
  Import: 'Importar',
  'Adapt copy': 'Adaptar texto',
  Safety: 'Seguridad',
  'Detected on this machine': 'Detectado en este equipo',
  'Keys stay where they are until you click Import, which saves an encrypted copy here.':
    'Las claves se quedan donde están hasta que haces clic en Importar, que guarda aquí una copia cifrada.',
  'Content sources on this machine': 'Fuentes de contenido en este equipo',
  'Read-only.': 'Solo lectura.',
  'See all detected connectors': 'Ver todos los conectores detectados',
  'Checking this machine…': 'Revisando este equipo…',
  'Could not check this machine. Reload the page.': 'No se pudo revisar este equipo. Recarga la página.',
  'No connectors found on this machine.': 'No se encontraron conectores en este equipo.',
  'Found, but nothing to import': 'Encontrados, sin nada que importar',
  'The local bridge is not running. Start it with npm run agents:bridge.':
    'El puente local no está en ejecución. Inícialo con npm run agents:bridge.',
  'The local bridge is an older version. Restart it to detect connectors.':
    'El puente local es una versión anterior. Reinícialo para detectar conectores.',
  'Detection only works when Open Publisher runs on this machine.':
    'La detección solo funciona cuando Open Publisher se ejecuta en este equipo.',
  'The local bridge could not check this machine. Restart it and try again.':
    'El puente local no pudo revisar este equipo. Reinícialo e inténtalo de nuevo.',
  'The local bridge uses a different encryption key. Restart it.':
    'El puente local usa otra clave de cifrado. Reinícialo.',
  'The local vault has no encryption key, so nothing was saved.':
    'La bóveda local no tiene clave de cifrado, así que no se guardó nada.',
  'No importable key was found.': 'No se encontró ninguna clave para importar.',
  'This connector is no longer on this machine.': 'Este conector ya no está en este equipo.',
  'Your role does not allow this action.': 'Tu rol no permite esta acción.',
  'Could not finish. Try again.': 'No se pudo completar. Inténtalo de nuevo.',
  'The provider did not accept this key or did not respond.':
    'El proveedor no aceptó esta clave o no respondió.',
  'More account details are needed to read channels.':
    'Faltan datos de la cuenta para leer los canales.',
  'The provider requires an active subscription to read channels.':
    'El proveedor exige una suscripción activa para leer los canales.',
  'This key is already connected as': 'Esta clave ya está conectada como',
  'Key saved in the local vault. It has not been tested.':
    'Clave guardada en la bóveda local. No se ha probado.',
  'Import removed. The original key on this machine was not changed.':
    'Importación eliminada. La clave original de este equipo no cambió.',
  'Channels in this account': 'Canales de esta cuenta',
  'This account has no connected channels.': 'Esta cuenta no tiene canales conectados.',
  'Provides content only. It has no publishing channels.':
    'Solo aporta contenido. No tiene canales de publicación.',
  'Supported by the provider': 'Compatibles con el proveedor',
  'Configured without a readable key, for example through browser sign-in.':
    'Configurado sin una clave legible, por ejemplo con inicio de sesión en el navegador.',
  'Open Publisher has no account type for this provider yet.':
    'Open Publisher aún no tiene un tipo de cuenta para este proveedor.',
  Imported: 'Importado',
  'Still needed:': 'Falta:',
  'Check channels': 'Ver canales',
  'Checking…': 'Revisando…',
  'Remove import': 'Quitar importación',
  'Removing…': 'Quitando…',
  'Importing…': 'Importando…',
};

export type Label = keyof typeof spanish;
const english = (label: Label) => label;
const translate = (label: Label) => spanish[label];

export function useTranslations() {
  return useContext(LocaleContext) === 'es' ? translate : english;
}
