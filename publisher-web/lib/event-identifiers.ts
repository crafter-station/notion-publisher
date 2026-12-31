// Local browser settings for non-secret event identifiers. Only these fields are stored.
export const EVENT_IDENTIFIERS_KEY = 'op-event-identifiers';

export const eventIdentifierKeys = [
  'eventbriteOrganizationId',
  'meetupGroupUrlname',
  'meetupVenueId',
  'meetupPhotoId',
] as const;

export type EventIdentifierKey = typeof eventIdentifierKeys[number];
export type EventIdentifiers = Record<EventIdentifierKey, string>;
type StorageLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export const emptyEventIdentifiers = (): EventIdentifiers => ({
  eventbriteOrganizationId: '',
  meetupGroupUrlname: '',
  meetupVenueId: '',
  meetupPhotoId: '',
});

function validIdentifier(value: string) {
  return value !== '.' && value !== '..' && !/[\s/?#<>]/.test(value);
}

export function loadEventIdentifiers(storage: StorageLike): { values: EventIdentifiers; warning: string } {
  const values = emptyEventIdentifiers();
  try {
    const raw = storage.getItem(EVENT_IDENTIFIERS_KEY);
    if (raw === null) return { values, warning: '' };
    const data: unknown = JSON.parse(raw);
    if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('Invalid saved identifiers');
    for (const key of eventIdentifierKeys) {
      const value = (data as Record<string, unknown>)[key];
      if (typeof value === 'string' && validIdentifier(value.trim())) values[key] = value.trim();
    }
    return { values, warning: '' };
  } catch {
    return { values: emptyEventIdentifiers(), warning: 'Saved event identifiers could not be read from this browser.' };
  }
}

export function saveEventIdentifiers(storage: () => StorageLike, input: EventIdentifiers): { ok: boolean; message: string } {
  const values = emptyEventIdentifiers();
  for (const key of eventIdentifierKeys) {
    const value = input[key].trim();
    if (!validIdentifier(value)) return { ok: false, message: 'Enter a single identifier in each field, not a full URL. Nothing was saved.' };
    values[key] = value;
  }
  try {
    if (eventIdentifierKeys.every((key) => !values[key])) storage().removeItem(EVENT_IDENTIFIERS_KEY);
    else storage().setItem(EVENT_IDENTIFIERS_KEY, JSON.stringify(values));
    return { ok: true, message: eventIdentifierKeys.every((key) => !values[key]) ? 'No event identifiers are saved in this browser.' : 'Event identifiers saved in this browser.' };
  } catch {
    return { ok: false, message: 'Could not save event identifiers in this browser. You can still use them for this preview.' };
  }
}

export function clearEventIdentifiers(storage: () => StorageLike): { ok: boolean; message: string } {
  try {
    storage().removeItem(EVENT_IDENTIFIERS_KEY);
    return { ok: true, message: 'Saved event identifiers cleared from this browser.' };
  } catch {
    return { ok: false, message: 'Could not clear saved event identifiers from this browser.' };
  }
}
