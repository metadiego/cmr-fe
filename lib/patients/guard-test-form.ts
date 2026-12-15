import type { FormState } from "../../components/clientes/paciente-form-model.ts"
import { rowsFromPhones, type PhoneRow } from "./phone-list.ts"

/** Phone rows holding these numbers as typed, the first one primary (none = one blank row). */
export function phones(...numbers: string[]): PhoneRow[] {
  if (!numbers.length) return rowsFromPhones(undefined)
  return rowsFromPhones(numbers.map((number, i) => ({ number, label: null, whatsapp: false, primary: i === 0 })))
}

/**
 * An empty patient form, shared by the duplicate guard tests. Written out here because the form model
 * module imports through the "@/" alias at runtime, which node --test cannot resolve.
 */
export const EMPTY: FormState = {
  nombres: "",
  apellidos: "",
  idType: "",
  docId: "",
  sexo: "",
  fechaNacimiento: "",
  nacionalidad: "",
  phones: phones(),
  email: "",
  direccion: "",
  zipcode: "",
  record: "",
  aseguradora: "",
  medicoId: "",
}
