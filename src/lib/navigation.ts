import {
  Boxes,
  Building2,
  ClipboardList,
  Database,
  Factory,
  FileText,
  Handshake,
  LayoutDashboard,
  MessageSquare,
  Settings,
  ShoppingCart,
  SlidersHorizontal,
  BarChart3,
  ArrowLeftRight,
  Columns3,
  HandCoins,
  Layers,
  Package,
  PackageCheck,
  ScrollText,
  Undo2,
  UserRound,
  Users,
  Wrench,
  ReceiptText,
  Truck,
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
        label: "Sales & Orders",
        href: "/sales",
        icon: Handshake,
        children: [
          { label: "Overview", href: "/sales", icon: LayoutDashboard },
          { label: "Enquiries", href: "/sales/enquiries", icon: MessageSquare },
          { label: "Quotations", href: "/sales/quotations", icon: FileText },
          { label: "Sales Orders", href: "/sales/orders", icon: ClipboardList },
        ],
      },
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
      {
        label: "Manufacturing",
        href: "/manufacturing",
        icon: Factory,
        children: [
          { label: "Overview", href: "/manufacturing", icon: LayoutDashboard },
          { label: "BOM & Routing", href: "/manufacturing/bom", icon: Layers },
          { label: "Work Orders", href: "/manufacturing/work-orders", icon: ClipboardList },
          { label: "Production Board", href: "/manufacturing/board", icon: Columns3 },
          { label: "Finished Goods", href: "/manufacturing/finished-goods", icon: Package },
          { label: "Production Reports", href: "/manufacturing/reports", icon: BarChart3 },
        ],
      },
      {
        label: "Dispatch",
        href: "/dispatch/records",
        icon: Truck,
        matchPaths: ["/dispatch"],
        children: [
          { label: "Dispatch Records", href: "/dispatch/records", icon: ClipboardList },
          { label: "Ready for Dispatch", href: "/dispatch/ready", icon: PackageCheck },
        ],
      },
      {
        label: "Billing & Accounts",
        href: "/billing/invoices",
        icon: ReceiptText,
        matchPaths: ["/billing"],
        children: [
          { label: "Sales Invoices", href: "/billing/invoices", icon: ScrollText },
          { label: "Payments & Outstanding", href: "/billing/payments", icon: HandCoins },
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
  {
    label: "Settings",
    href: "/settings",
    icon: Settings,
    children: [
      { label: "Company & Bank", href: "/settings?tab=company", icon: Building2 },
      { label: "Users & Access", href: "/settings?tab=users", icon: Users },
      { label: "Rules & Billing", href: "/settings?tab=rules", icon: SlidersHorizontal },
      { label: "Advanced", href: "/settings?tab=advanced", icon: Wrench },
    ],
  },
  { label: "Profile", href: "/profile", icon: UserRound },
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
  "/manufacturing/bom": "BOM & Routing",
  "/manufacturing/work-orders": "Work Orders",
  "/manufacturing/board": "Production Board",
  "/manufacturing/reports": "Manufacturing Reports",
  "/manufacturing/finished-goods": "Finished Goods",
  "/sales/enquiries": "Enquiries",
  "/sales/quotations": "Quotations",
  "/sales/orders": "Sales Orders",
  "/dispatch/records": "Dispatch Records",
  "/dispatch/ready": "Ready for Dispatch",
  "/billing/invoices": "Sales Invoices",
  "/billing/payments": "Payments & Outstanding",
  "/billing/eway": "E-Way Bill",
  "/purchase/requisitions": "Material Requests",
};
