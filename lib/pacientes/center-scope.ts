/** The record's link: the BE finds it by id in every center the person can read. */
export function patientRecordHref(patient: { id: string }): string {
  return `/patients/${patient.id}`;
}

/**
 * The center a patient row belongs to, as shown in the Pacientes «Centro» column and the booking picker:
 * the name the BE put on the row, else the name of its `clinicId` among the person's centers, else "".
 */
export function patientCenterName(
  patient: { clinicId?: string | null; clinicName?: string | null },
  nameOf: (id: string) => string | undefined,
): string {
  return patient.clinicName || (patient.clinicId ? nameOf(patient.clinicId) : undefined) || "";
}
