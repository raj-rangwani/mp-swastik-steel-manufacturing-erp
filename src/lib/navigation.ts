import {
  Boxes,
  ClipboardList,
  Database,
  FileText,
  LayoutDashboard,
  Settings,
  ShoppingCart,
  BarChart3,
  ArrowLeftRight,
  PackageCheck,
  ScrollText,
  Undo2,
  type LucideIcon,
} from "lucide-react";
import { masterModules, masterPath } from "@/masters/config";

export interface NavItem {
  label: string;
  href: string;
  icon: LucideIcon;
  /** Additional route prefixes that keep this submenu item highlighted. */
  matchPaths?: string[];
  children?: NavItem[];
}

export interface NavGroup {
  label: string;
  items: NavItem[];
}

export const mainNavigation: NavGroup[] = [
  {
    label: "Overview",
    items: [{ label: "Dashboard", href: "/", icon: LayoutDashboard }],
  },
  {
    label: "Operations",
    items: [
      {
        label: "Purchase",
        href: "/purchase",
        icon: ShoppingCart,
        children: [
          { label: "Overview", href: "/purchase", icon: LayoutDashboard },
          { label: "Purchase Orders", href: "/purchase/orders", icon: ShoppingCart },
          { label: "Goods Receipts", href: "/purchase/receipts", icon: PackageCheck },
          { label: "Supplier Invoices", href: "/purchase/invoices", icon: FileText },
          { label: "Returns", href: "/purchase/returns", icon: Undo2 },
          { label: "Requests", href: "/purchase/requisitions", icon: ClipboardList },
        ],
      },
      {
        label: "Inventory",
        href: "/inventory",
        icon: Boxes,
        children: [
          { label: "Overview", href: "/inventory", icon: LayoutDashboard },
          {
            label: "Stock",
            href: "/inventory/stock",
            icon: Boxes,
            matchPaths: ["/inventory/low-stock", "/inventory/warehouses", "/inventory/batches"],
          },
          {
            label: "Transfers & Adjustments",
            href: "/inventory/transfers",
            icon: ArrowLeftRight,
            matchPaths: ["/inventory/adjustments"],
          },
          {
            label: "Ledger & Valuation",
            href: "/inventory/ledger",
            icon: ScrollText,
            matchPaths: ["/inventory/valuation"],
          },
        ],
      },
      { label: "Reports", href: "/reports", icon: BarChart3 },
    ],
  },
];

export const utilityNavigation: NavItem[] = [
  {
    label: "Masters",
    href: "/masters",
    icon: Database,
    children: [
      { label: "Overview", href: "/masters", icon: LayoutDashboard },
      ...masterModules.map((module) => ({ label: module.title, href: masterPath(module), icon: module.icon })),
    ],
  },
  { label: "Settings", href: "/settings", icon: Settings },
];

/** Every page once: a submenu entry that repeats its parent's address is left out. */
export const allNavItems: NavItem[] = [...mainNavigation.flatMap((group) => group.items), ...utilityNavigation].flatMap((item) => [
  item,
  ...(item.children?.filter((child) => child.href !== item.href) ?? []),
]);

/** Views reached from inside a page rather than the menu, for breadcrumbs. */
export const pageLabels: Record<string, string> = {
  "/inventory/low-stock": "Low Stock",
  "/inventory/warehouses": "Warehouse Stock",
  "/inventory/batches": "Batches",
  "/inventory/adjustments": "Adjustments",
  "/inventory/valuation": "Stock Valuation",
  "/reports/stock": "Stock Report",
  "/reports/history": "Stock History",
};
