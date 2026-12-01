import { StockWithTabs } from "@/components/inventario/stock-with-tabs";

// Existencias with its tabs (components/inventario/stock-with-tabs.tsx). Each tab is its own path
// (/inventory/stock/vials, …); the layout stays mounted while the user switches tabs.
export default function StockLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <StockWithTabs />
      {children}
    </>
  );
}
