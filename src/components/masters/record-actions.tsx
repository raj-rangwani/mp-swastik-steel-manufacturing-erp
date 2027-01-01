"use client";

import Link from "next/link";
import { useState } from "react";
import { usePermissions } from "@/auth/use-permissions";
import { CircleCheck, CircleSlash, Copy, Eye, MoreHorizontal, Pencil, Trash2, Wrench } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { recordPath } from "@/masters/config";
import type { ModuleDef } from "@/masters/config/types";
import { findReferences } from "@/masters/relations";
import { changeStatus, remove } from "@/masters/store";
import type { AnyRecord, MasterData } from "@/types/masters";
import { ConfirmDialog, type Confirmation } from "./confirm-dialog";

export function RecordActions({
  module,
  data,
  record,
  onEdit,
  onDuplicate,
  onDeleted,
  showView = true,
}: {
  module: ModuleDef;
  data: MasterData;
  record: AnyRecord;
  onEdit: () => void;
  onDuplicate: () => void;
  onDeleted?: () => void;
  showView?: boolean;
}) {
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const { can } = usePermissions();
  const mayCreate = can(`master.${module.key}`, "create");
  const mayEdit = can(`master.${module.key}`, "edit");
  // Deactivating, reactivating and deleting are the administrator's.
  const mayManage = can(`master.${module.key}`, "manage");
  const used = () => findReferences(data, module.key, record.id).length;
  const usage = (count: number) => (count === 1 ? "1 record refers" : `${count} records refer`);

  const confirmDeactivate = () => {
    const count = used();
    setConfirmation({
      title: `Deactivate ${record.name}?`,
      message:
        count > 0
          ? `${usage(count)} to it. Those links are kept, but it will no longer be offered for new records.`
          : "It will no longer be offered for new records. You can reactivate it at any time.",
      confirmLabel: "Deactivate",
      onConfirm: () => void changeStatus(module.key, record.id, "inactive"),
    });
  };

  const confirmDelete = () => {
    // A referenced record is refused by the service, which explains why.
    if (used() > 0) return void remove(module.key, record.id);
    setConfirmation({
      title: `Delete ${record.name}?`,
      message: "This permanently removes the record and cannot be undone.",
      confirmLabel: "Delete",
      onConfirm: () => void remove(module.key, record.id).then((result) => result.ok && onDeleted?.()),
    });
  };

  if (!showView && !mayEdit && !mayCreate && !mayManage) return null;

  return (
    <>
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" aria-label={`Actions for ${record.name}`} className="size-8">
            <MoreHorizontal />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent>
          {showView && (
            <DropdownMenuItem asChild>
              <Link href={recordPath(module, record.id)}>
                <Eye /> View details
              </Link>
            </DropdownMenuItem>
          )}
          {mayEdit && (
            <DropdownMenuItem onSelect={onEdit}>
              <Pencil /> Edit
            </DropdownMenuItem>
          )}
          {module.duplicable && mayCreate && (
            <DropdownMenuItem onSelect={onDuplicate}>
              <Copy /> Duplicate
            </DropdownMenuItem>
          )}
          {mayManage && record.status !== "active" && (
            <DropdownMenuItem onSelect={() => void changeStatus(module.key, record.id, "active")}>
              <CircleCheck /> {record.status === "maintenance" ? "Return to service" : "Reactivate"}
            </DropdownMenuItem>
          )}
          {mayManage && module.statuses?.includes("maintenance") && record.status === "active" && (
            <DropdownMenuItem onSelect={() => void changeStatus(module.key, record.id, "maintenance")}>
              <Wrench /> Mark under maintenance
            </DropdownMenuItem>
          )}
          {mayManage && record.status !== "inactive" && (
            <DropdownMenuItem onSelect={confirmDeactivate}>
              <CircleSlash /> Deactivate
            </DropdownMenuItem>
          )}
          {mayManage && module.deletable && (
            <DropdownMenuItem onSelect={confirmDelete} className="text-critical-dark">
              <Trash2 /> Delete
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      <ConfirmDialog confirmation={confirmation} onClose={() => setConfirmation(null)} />
    </>
  );
}
