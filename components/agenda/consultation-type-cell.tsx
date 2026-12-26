import { Badge } from "@/components/ui/badge";
import { withoutColumnName } from "@/lib/tablero/without-column-name";

// Tipo de consulta como badge coloreado (render.kind="tipoConsulta"). Acepta objeto
// {clave,nombre,color} (ideal BE) o string (mínimo). Reusable en cualquier tablero.
/** `columnName`: under a «Consulta» header, «Consulta seguimiento» reads «seguimiento» (full name on hover). */
export function TipoConsultaCell({ value, columnName }: { value: unknown; columnName?: string }) {
  const o = value && typeof value === "object" ? (value as { nombre?: unknown; color?: unknown }) : null;
  const nombre = o?.nombre != null ? String(o.nombre) : value != null && value !== "" ? String(value) : "";
  if (!nombre) return <span className="text-muted-foreground">—</span>;
  const color = o?.color ? String(o.color) : null;
  const style = color ? { color, borderColor: color, backgroundColor: `color-mix(in srgb, ${color} 14%, transparent)` } : undefined;
  return <Badge variant="secondary" style={style} title={nombre}>{columnName ? withoutColumnName(nombre, columnName) : nombre}</Badge>;
}
