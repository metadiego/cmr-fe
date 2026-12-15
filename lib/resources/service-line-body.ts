// The lines come from GET /resources/services/:id, which returns whole rows (id, clinicId, serviceId,
// createdAt…); the PUT DTO rejects any field it does not declare (cmr-be ValidationPipe
// forbidNonWhitelisted → 400). Send only the line's own fields.
export interface ServiceLineBody {
  resourceId: string;
  minutes: number;
  per?: "session" | "area";
  blocking?: boolean;
  staffFunction?: string | null;
  patientsPerStaff?: number | null;
}

export function toServiceResourceLineBody<T extends ServiceLineBody>(l: T): ServiceLineBody {
  return {
    resourceId: l.resourceId,
    minutes: l.minutes,
    per: l.per,
    blocking: l.blocking,
    staffFunction: l.staffFunction ?? null,
    patientsPerStaff: l.patientsPerStaff ?? null,
  };
}
