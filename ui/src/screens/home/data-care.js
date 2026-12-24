// En el teléfono los datos viven solo dentro de la app. Si el sistema no prometió conservarlos cuando
// falte espacio y no hay sincronización, conviene decirlo una vez, cuando ya hay algo que perder.

import { isAnnotatedMark } from '../../../../core/worlds/atlas-file.mjs';

/** El usuario ya vio el aviso y lo cerró, o fue a encender la sincronización: no se repite. */
export const DATA_CARE_KEY = 'atlas.data-care-seen';

/** Con menos anotaciones que estas, el aviso solo estorba. */
const ENOUGH_NOTES = 5;

/**
 * ¿Ya vale la pena cuidar lo que hay, y nadie lo cuida? Falta saber qué contestó el sistema
 * (`app.info().dataProtected`): solo se avisa si dijo que no.
 * @param {{ phone: boolean, syncFolder: string|null|undefined, seen: boolean, marks: any[], markers: any[] }} state
 *   phone: esta plataforma no tiene respaldos en una carpeta.
 */
export function needsDataCare({ phone, syncFolder, seen, marks, markers }) {
  return phone && !syncFolder && !seen && markers.length + marks.filter(isAnnotatedMark).length >= ENOUGH_NOTES;
}
