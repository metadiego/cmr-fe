"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { HugeiconsIcon } from "@hugeicons/react";
import { Add01Icon, Delete02Icon } from "@hugeicons/core-free-icons";

import {
  addSwitchboardLine,
  createSwitchboard,
  deleteSwitchboardLine,
  updateSwitchboard,
  updateSwitchboardLine,
  type Switchboard,
  type SwitchboardDriver,
  type SwitchboardLine,
} from "@/lib/api/callcenter-switchboards";
import { getMyCentros, type Centro } from "@/lib/api/centers";
import { formatLineNumber } from "@/lib/comunicaciones/callcenter-dashboard";
import { toastError } from "@/lib/api/errors";
import { missingFields } from "@/lib/forms/missing";
import { useConfirm } from "@/components/kit/confirm-host";
import { useSubmit } from "@/components/kit/use-submit";
import { useResource } from "@/hooks/use-resource";
import { Panel, EmptyState, RecordTable, Th, Td } from "@/components/kit/panel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Field } from "@/components/kit/field";
import { FormSheet } from "@/components/kit/form-sheet";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const NO_HOLIDAY_CENTER = "__none__";

// "Ajustes" tab (handoff §design): the switchboard/line catalogue CRUD, separate from the live PBX
// state the main tab edits. `ringGroups` here is this switchboard's own whitelist of ring-group
// CODES (what the main tab's per-line selector offers) — their name/seconds/destination are the
// PBX's own live introspection (`state.ringGroups`), not something created here.
export function SwitchboardSettingsTab({ boards, onChanged }: { boards: readonly Switchboard[]; onChanged: () => void }) {
  const t = useTranslations("callcenter.switchboard.settings");
  const [editingBoard, setEditingBoard] = React.useState<Switchboard | "new" | null>(null);
  const [newLineFor, setNewLineFor] = React.useState<Switchboard | null>(null);

  return (
    <div className="space-y-6">
      <Panel
        title={t("pbx")}
        actions={
          <Button size="sm" onClick={() => setEditingBoard("new")}>
            <HugeiconsIcon icon={Add01Icon} className="size-4" />
            {t("newSwitchboard")}
          </Button>
        }
      >
        {boards.length === 0 ? (
          <EmptyState>{t("linesEmpty")}</EmptyState>
        ) : (
          <div className="space-y-6">
            {boards.map((b) => (
              <div key={b.pbx} className="space-y-2">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-medium">
                      {b.pbx} <span className="font-normal text-muted-foreground">({t(b.driver === "threecx" ? "driverThreeCx" : "driverAgent")})</span>
                    </p>
                    <p className="text-xs text-muted-foreground">{b.forwardDestination}</p>
                  </div>
                  <div className="flex gap-2">
                    <Button variant="outline" size="sm" onClick={() => setEditingBoard(b)}>
                      {t("editSwitchboard")}
                    </Button>
                    <Button variant="outline" size="sm" onClick={() => setNewLineFor(b)}>
                      <HugeiconsIcon icon={Add01Icon} className="size-4" />
                      {t("newLine")}
                    </Button>
                  </div>
                </div>
                <LinesTable pbx={b.pbx} driver={b.driver} lines={b.lines} onChanged={onChanged} />
              </div>
            ))}
          </div>
        )}
      </Panel>

      {editingBoard && (
        <SwitchboardFormSheet
          board={editingBoard === "new" ? null : editingBoard}
          onClose={() => setEditingBoard(null)}
          onSaved={() => {
            setEditingBoard(null);
            onChanged();
          }}
        />
      )}
      {newLineFor && (
        <LineFormSheet
          pbx={newLineFor.pbx}
          driver={newLineFor.driver}
          line={null}
          onClose={() => setNewLineFor(null)}
          onSaved={() => {
            setNewLineFor(null);
            onChanged();
          }}
        />
      )}
    </div>
  );
}

function LinesTable({
  pbx,
  driver,
  lines,
  onChanged,
}: {
  pbx: string;
  driver: SwitchboardDriver;
  lines: readonly SwitchboardLine[];
  onChanged: () => void;
}) {
  const t = useTranslations("callcenter.switchboard.settings");
  const tRoot = useTranslations();
  const confirm = useConfirm();
  const [editingLine, setEditingLine] = React.useState<SwitchboardLine | null>(null);
  const [busy, setBusy] = React.useState<string | null>(null);

  async function toggleActive(line: SwitchboardLine, active: boolean) {
    setBusy(line.id);
    try {
      await updateSwitchboardLine(pbx, line.id, { active });
      onChanged();
    } catch (err) {
      toastError(err, tRoot);
    } finally {
      setBusy(null);
    }
  }

  async function remove(line: SwitchboardLine) {
    const ok = await confirm({
      title: t("deleteLineConfirmTitle", { number: formatLineNumber(line.number) }),
      description: t("deleteLineConfirmBody"),
    });
    if (!ok) return;
    setBusy(line.id);
    try {
      await deleteSwitchboardLine(pbx, line.id);
      toast.success(t("lineDeleted"));
      onChanged();
    } catch (err) {
      toastError(err, tRoot);
    } finally {
      setBusy(null);
    }
  }

  if (lines.length === 0) return <EmptyState>{t("linesEmpty")}</EmptyState>;

  return (
    <>
      <RecordTable
        head={
          <>
            <Th>{t("lineNumber")}</Th>
            <Th>{driver === "threecx" ? t("lineQueueId") : t("lineInboundRoute")}</Th>
            <Th>{t("lineActive")}</Th>
            <Th right>{""}</Th>
          </>
        }
      >
        {lines.map((line) => (
          <tr key={line.id}>
            <Td>{formatLineNumber(line.number)}</Td>
            <Td className="text-muted-foreground">{line.inboundRoute}</Td>
            <Td>
              <Switch checked={line.active} disabled={busy === line.id} onCheckedChange={(v) => toggleActive(line, v)} />
            </Td>
            <Td className="text-right">
              <Button variant="ghost" size="sm" onClick={() => setEditingLine(line)}>
                {t("editLine")}
              </Button>
              <Button variant="ghost" size="icon" aria-label={t("deleteLineConfirmTitle", { number: line.number })} disabled={busy === line.id} onClick={() => remove(line)}>
                <HugeiconsIcon icon={Delete02Icon} className="size-4" />
              </Button>
            </Td>
          </tr>
        ))}
      </RecordTable>
      {editingLine && (
        <LineFormSheet
          pbx={pbx}
          driver={driver}
          line={editingLine}
          onClose={() => setEditingLine(null)}
          onSaved={() => {
            setEditingLine(null);
            onChanged();
          }}
        />
      )}
    </>
  );
}

function SwitchboardFormSheet({ board, onClose, onSaved }: { board: Switchboard | null; onClose: () => void; onSaved: () => void }) {
  const t = useTranslations("callcenter.switchboard.settings");
  const tSwitchboard = useTranslations("callcenter.switchboard");
  const [pbx, setPbx] = React.useState(board?.pbx ?? "");
  const [driver, setDriver] = React.useState<SwitchboardDriver>(board?.driver ?? "agent");
  const [forwardDestination, setForwardDestination] = React.useState(board?.forwardDestination ?? "");
  const [forwardOffDestination, setForwardOffDestination] = React.useState(board?.forwardOffDestination ?? "");
  const [ringGroups, setRingGroups] = React.useState((board?.ringGroups ?? []).map((g) => g.ringGroup).join(","));
  const [holidayCenterId, setHolidayCenterId] = React.useState(board?.holidayCenterId ?? NO_HOLIDAY_CENTER);

  const centrosRes = useResource<Centro[]>(() => getMyCentros());
  const centros = centrosRes.state.kind === "ok" ? centrosRes.state.data : [];

  const missing = missingFields([
    [t("pbx"), !!pbx.trim() || !!board],
    [t("forwardDestination"), !!forwardDestination.trim()],
  ]);

  const { submitting, submit } = useSubmit(
    async () => {
      const groups = ringGroups
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean)
        .map((ringGroup) => ({ ringGroup }));
      const holidayCenter = holidayCenterId === NO_HOLIDAY_CENTER ? null : holidayCenterId;
      if (board) {
        await updateSwitchboard(board.pbx, {
          forwardDestination: forwardDestination.trim(),
          forwardOffDestination: forwardOffDestination.trim(),
          ringGroups: groups,
          holidayCenterId: holidayCenter,
        });
      } else {
        await createSwitchboard({
          pbx: pbx.trim(),
          driver,
          forwardDestination: forwardDestination.trim(),
          forwardOffDestination: forwardOffDestination.trim(),
          ringGroups: groups,
        });
      }
    },
    { successMessage: board ? t("switchboardUpdated") : t("switchboardCreated"), onSuccess: onSaved },
  );

  return (
    <FormSheet
      open
      onOpenChange={(v) => !v && onClose()}
      size="sm"
      title={board ? t("editSwitchboard") : t("newSwitchboard")}
      missing={missing}
      submitting={submitting}
      onSubmit={() => submit()}
    >
      {!board && (
        <Field label={t("pbx")} htmlFor="sw-cfg-pbx" required>
          <Input id="sw-cfg-pbx" value={pbx} onChange={(e) => setPbx(e.target.value)} />
        </Field>
      )}
      {/* `driver` is create-only (cmr-be PR #1005): the BE rejects a later change, so once a board
          exists this app never offers a control for it — shown as plain text instead. */}
      {!board ? (
        <Field label={t("driver")} htmlFor="sw-cfg-driver" required>
          <Select value={driver} onValueChange={(v) => setDriver(v as SwitchboardDriver)}>
            <SelectTrigger id="sw-cfg-driver" className="w-full"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="agent">{t("driverAgent")}</SelectItem>
              <SelectItem value="threecx">{t("driverThreeCx")}</SelectItem>
            </SelectContent>
          </Select>
        </Field>
      ) : (
        <Field label={t("driver")}>
          <p className="text-sm text-muted-foreground">{board.driver === "threecx" ? t("driverThreeCx") : t("driverAgent")}</p>
        </Field>
      )}
      <Field label={t("forwardDestination")} htmlFor="sw-cfg-dest" required>
        <Input id="sw-cfg-dest" value={forwardDestination} onChange={(e) => setForwardDestination(e.target.value)} />
      </Field>
      <Field label={t("forwardOffDestination")} htmlFor="sw-cfg-off-dest" hint={t("forwardOffDestinationHint")}>
        <Input id="sw-cfg-off-dest" value={forwardOffDestination} onChange={(e) => setForwardOffDestination(e.target.value)} />
      </Field>
      <Field label="Ring groups" htmlFor="sw-cfg-groups" hint={t("ringGroupsHint")}>
        <Input id="sw-cfg-groups" value={ringGroups} onChange={(e) => setRingGroups(e.target.value)} />
      </Field>
      {board && board.driver === "agent" && (
        <Field label={tSwitchboard("holidayCenter")} htmlFor="sw-cfg-holiday-center" hint={tSwitchboard("holidaySyncDaily")}>
          <Select value={holidayCenterId} onValueChange={setHolidayCenterId}>
            <SelectTrigger id="sw-cfg-holiday-center"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value={NO_HOLIDAY_CENTER}>{tSwitchboard("holidaySyncNone")}</SelectItem>
              {centros.map((c) => (
                <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
      )}
    </FormSheet>
  );
}

function LineFormSheet({
  pbx,
  driver,
  line,
  onClose,
  onSaved,
}: {
  pbx: string;
  driver: SwitchboardDriver;
  line: SwitchboardLine | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const t = useTranslations("callcenter.switchboard.settings");
  const [number, setNumber] = React.useState(line?.number ?? "");
  const [inboundRoute, setInboundRoute] = React.useState(line?.inboundRoute ?? "");
  // On a 3CX central `inboundRoute` is the queue id (cmr-be PR #1005) — same field, different label.
  const routeLabel = driver === "threecx" ? t("lineQueueId") : t("lineInboundRoute");

  const missing = missingFields([
    [t("lineNumber"), !!number.trim()],
    [routeLabel, !!inboundRoute.trim()],
  ]);

  const { submitting, submit } = useSubmit(
    async () => {
      const payload = { number: number.trim(), inboundRoute: inboundRoute.trim() };
      if (line) {
        await updateSwitchboardLine(pbx, line.id, payload);
      } else {
        await addSwitchboardLine(pbx, payload);
      }
    },
    { successMessage: line ? t("lineUpdated") : t("lineCreated"), onSuccess: onSaved },
  );

  return (
    <FormSheet
      open
      onOpenChange={(v) => !v && onClose()}
      size="sm"
      title={line ? t("editLine") : t("newLine")}
      missing={missing}
      submitting={submitting}
      onSubmit={() => submit()}
    >
      <Field label={t("lineNumber")} htmlFor="sw-line-number" required>
        <Input id="sw-line-number" value={number} onChange={(e) => setNumber(e.target.value)} />
      </Field>
      <Field label={routeLabel} htmlFor="sw-line-route" required>
        <Input id="sw-line-route" value={inboundRoute} onChange={(e) => setInboundRoute(e.target.value)} />
      </Field>
    </FormSheet>
  );
}
