import type { FormState } from "../../components/clientes/paciente-form-model.ts"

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
  telefono: "",
  whatsapp: "",
  email: "",
  direccion: "",
  zipcode: "",
  record: "",
  aseguradora: "",
  medicoId: "",
}
