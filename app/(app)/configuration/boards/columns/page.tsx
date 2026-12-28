import { ConfigGuard } from "@/components/configuracion/config-guard";
import { TableroEditor } from "@/components/tablero/tablero-editor";

// Generic column builder. ?tablero=<key> (default "citas" = Atención board).
export default async function ColumnasConfigPage({
  searchParams,
}: {
  searchParams: Promise<{ tablero?: string }>;
}) {
  const { tablero } = await searchParams;
  return (
    <ConfigGuard permiso="tablero.config">
      <TableroEditor tablero={tablero || "citas"} />
    </ConfigGuard>
  );
}
