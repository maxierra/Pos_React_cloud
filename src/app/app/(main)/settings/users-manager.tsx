"use client";

import * as React from "react";
import { toast } from "sonner";
import {
  UserPlus,
  RefreshCw,
  Pencil,
  Trash2,
  LayoutDashboard,
  ShoppingCart,
  Boxes,
  Package,
  Users,
  Tag,
  BarChart3,
  CreditCard,
  Settings,
  Wallet,
  X,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

import { createBusinessUser, listBusinessUsers, removeBusinessUser, restoreBusinessUser, updateBusinessUser, upsertMyProfile } from "@/app/app/(main)/settings/actions";
import {
  defaultEmployeePermissions,
  EMPLOYEE_PERMISSION_OPTIONS,
  normalizePermissionsFromStorage,
} from "@/lib/employee-permissions";

type Row = {
  user_id: string;
  role: string;
  permissions?: Record<string, unknown> | null;
  deleted_at?: string | null;
  email: string | null;
  full_name: string | null;
  avatar?: string | null;
};

const PERM_ICON: Record<
  string,
  { Icon: React.ComponentType<{ className?: string }>; color: string; bg: string }
> = {
  dashboard: {
    Icon: LayoutDashboard,
    color: "text-emerald-600",
    bg: "bg-emerald-50 dark:bg-emerald-950/30",
  },
  pos: {
    Icon: ShoppingCart,
    color: "text-emerald-600",
    bg: "bg-emerald-50 dark:bg-emerald-950/30",
  },
  sales: {
    Icon: Wallet,
    color: "text-sky-600",
    bg: "bg-sky-50 dark:bg-sky-950/30",
  },
  cash: {
    Icon: Wallet,
    color: "text-amber-600",
    bg: "bg-amber-50 dark:bg-amber-950/30",
  },
  inventory: {
    Icon: Boxes,
    color: "text-sky-700",
    bg: "bg-sky-50 dark:bg-sky-950/30",
  },
  products: {
    Icon: Package,
    color: "text-violet-600",
    bg: "bg-violet-50 dark:bg-violet-950/30",
  },
  clientes: {
    Icon: Users,
    color: "text-cyan-700",
    bg: "bg-cyan-50 dark:bg-cyan-950/30",
  },
  proveedores: {
    Icon: Users,
    color: "text-amber-700",
    bg: "bg-amber-50 dark:bg-amber-950/30",
  },
  empleados: {
    Icon: Users,
    color: "text-rose-600",
    bg: "bg-rose-50 dark:bg-rose-950/30",
  },
  etiquetas: {
    Icon: Tag,
    color: "text-fuchsia-600",
    bg: "bg-fuchsia-50 dark:bg-fuchsia-950/30",
  },
  reports: {
    Icon: BarChart3,
    color: "text-indigo-600",
    bg: "bg-indigo-50 dark:bg-indigo-950/30",
  },
  subscription: {
    Icon: CreditCard,
    color: "text-purple-600",
    bg: "bg-purple-50 dark:bg-purple-950/30",
  },
  settings: {
    Icon: Settings,
    color: "text-slate-600",
    bg: "bg-slate-50 dark:bg-slate-950/30",
  },
};

const SPECIAL_PERMISSIONS = [
  ["sales_void", "Anular ventas", "Desde el historial de ventas."],
  ["products_edit_price", "Editar precios", "Desde la edición de productos."],
  ["products_edit_stock", "Editar stock", "Permite ajustar el stock manualmente."],
] as const;

function PermissionEditor({
  values,
  onToggle,
}: {
  values: Record<string, boolean>;
  onToggle: (key: string, checked: boolean) => void;
}) {
  return (
    <div className="grid gap-5">
      <fieldset className="grid min-w-0 gap-2">
        <legend className="font-semibold">Pantallas visibles</legend>
        <p className="text-sm text-muted-foreground">Elegí las secciones del menú que puede abrir el empleado.</p>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {EMPLOYEE_PERMISSION_OPTIONS.map(({ key, label }) => {
            const active = Boolean(values[key]);
            const { Icon, color, bg } = PERM_ICON[key];
            return (
              <label
                key={key}
                className={cn(
                  "flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border px-3 py-2 text-sm font-medium",
                  active ? cn(bg, "border-[var(--pos-accent)]") : "border-[var(--pos-border)] bg-background"
                )}
              >
                <Icon aria-hidden="true" className={cn("size-4 shrink-0", active ? color : "text-muted-foreground")} />
                <span className="min-w-0 flex-1">{label}</span>
                <input
                  type="checkbox"
                  className="size-5 shrink-0 accent-[var(--pos-accent)]"
                  checked={active}
                  onChange={(event) => onToggle(key, event.target.checked)}
                />
              </label>
            );
          })}
        </div>
      </fieldset>

      <fieldset className="grid min-w-0 gap-2">
        <legend className="font-semibold">Acciones especiales</legend>
        <p className="text-sm text-muted-foreground">Habilitá estas acciones solo si el empleado las necesita.</p>
        <div className="grid gap-2 sm:grid-cols-2">
          {SPECIAL_PERMISSIONS.map(([key, label, description]) => (
            <label key={key} className="flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border bg-background px-3 py-2">
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium">{label}</span>
                <span className="block text-xs text-muted-foreground">{description}</span>
              </span>
              <input
                type="checkbox"
                className="size-5 shrink-0 accent-[var(--pos-accent)]"
                checked={Boolean(values[key])}
                onChange={(event) => onToggle(key, event.target.checked)}
              />
            </label>
          ))}
        </div>
      </fieldset>
    </div>
  );
}

function UserSettingsDialog({
  title,
  description,
  onClose,
  busy = false,
  children,
  footer,
}: {
  title: string;
  description?: string;
  onClose: () => void;
  busy?: boolean;
  children: React.ReactNode;
  footer: React.ReactNode;
}) {
  const dialog = React.useRef<HTMLDialogElement>(null);
  const heading = React.useRef<HTMLHeadingElement>(null);
  const titleId = React.useId();
  const descriptionId = React.useId();

  React.useEffect(() => {
    const element = dialog.current;
    if (element && !element.open) element.showModal();
    heading.current?.focus();
  }, []);

  return (
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      aria-describedby={description ? descriptionId : undefined}
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) onClose();
      }}
      className="settings-modal-surface fixed inset-0 m-auto h-dvh max-h-none w-full max-w-none overflow-hidden border-0 bg-card p-0 text-foreground backdrop:bg-black/60 sm:h-fit sm:max-h-[90dvh] sm:w-[calc(100%-2rem)] sm:max-w-3xl sm:rounded-2xl sm:border sm:shadow-xl"
    >
      <div className="flex max-h-[100dvh] min-h-full flex-col sm:max-h-[90dvh] sm:min-h-0">
        <header className="settings-modal-header flex shrink-0 items-start justify-between gap-3 border-b px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-3 sm:px-6">
          <div className="min-w-0">
            <h2 id={titleId} ref={heading} tabIndex={-1} className="text-lg font-semibold outline-none">{title}</h2>
            {description && <p id={descriptionId} className="break-words text-sm text-muted-foreground">{description}</p>}
          </div>
          <Button type="button" variant="ghost" size="icon" className="size-11 shrink-0" onClick={onClose} disabled={busy} aria-label="Cerrar">
            <X aria-hidden="true" className="size-5" />
          </Button>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 sm:p-6">
          {children}
        </div>
        <footer className="shrink-0 border-t bg-card px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-6">
          {footer}
        </footer>
      </div>
    </dialog>
  );
}

export function UsersManager() {
  const [loading, startTransition] = React.useTransition();
  const [submitting, startSubmitTransition] = React.useTransition();
  const [rows, setRows] = React.useState<Row[]>([]);
  const [showDeactivated, setShowDeactivated] = React.useState(false);
  const [currentUserId, setCurrentUserId] = React.useState<string | null>(null);

  const [editOpen, setEditOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<Row | null>(null);
  const [editName, setEditName] = React.useState("");
  const [editRole, setEditRole] = React.useState("member");
  const [editPerm, setEditPerm] = React.useState<Record<string, boolean>>({});
  const [editAvatar, setEditAvatar] = React.useState("");

  const [removeOpen, setRemoveOpen] = React.useState(false);
  const [removing, setRemoving] = React.useState<Row | null>(null);
  const [deleteAuth, setDeleteAuth] = React.useState(false);

  const [permissionDraft, setPermissionDraft] = React.useState<Record<string, boolean> | null>(null);
  const [perm, setPerm] = React.useState<Record<string, boolean>>(() => defaultEmployeePermissions());

  const refresh = React.useCallback(() => {
    startTransition(async () => {
      await upsertMyProfile();
      const res = await listBusinessUsers();
      if ("error" in res) {
        toast.error("No se pudieron cargar los usuarios", { description: res.error });
        return;
      }
      setCurrentUserId(res.currentUserId);
      setRows(res.users);
    });
  }, []);

  React.useEffect(() => {
    refresh();
  }, [refresh]);

  const onCreate = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) return;
    const form = event.currentTarget;
    const formData = new FormData(form);
    formData.set("permissions", JSON.stringify({ ...defaultEmployeePermissions(), ...perm }));
    startSubmitTransition(async () => {
      const res = await createBusinessUser(formData);
      if ("error" in res) {
        toast.error("No se pudo crear el usuario", { description: res.error });
        return;
      }
      form.reset();
      setPerm(defaultEmployeePermissions());
      toast.success("Usuario creado");
      refresh();
    });
  };

  const openEdit = (r: Row) => {
    setEditing(r);
    setEditName(r.full_name ?? "");
    setEditRole(r.role);
    setEditAvatar(r.avatar ?? "");
    setEditPerm(normalizePermissionsFromStorage(r.permissions));
    setEditOpen(true);
  };

  const submitEdit = () => {
    if (!editing) return;
    startSubmitTransition(async () => {
      const fd = new FormData();
      fd.set("user_id", editing.user_id);
      fd.set("full_name", editName);
      fd.set("role", editRole);
      fd.set("avatar", editAvatar);
      fd.set("permissions", JSON.stringify({ ...defaultEmployeePermissions(), ...editPerm }));
      const res = await updateBusinessUser(fd);
      if ("error" in res) {
        toast.error("No se pudo actualizar", { description: res.error });
        return;
      }
      toast.success("Usuario actualizado");
      setEditOpen(false);
      setEditing(null);
      refresh();
    });
  };

  const openRemove = (r: Row) => {
    setRemoving(r);
    setDeleteAuth(false);
    setRemoveOpen(true);
  };

  const submitRemove = () => {
    if (!removing) return;
    startSubmitTransition(async () => {
      const fd = new FormData();
      fd.set("user_id", removing.user_id);
      fd.set("delete_auth", deleteAuth ? "1" : "0");
      const res = await removeBusinessUser(fd);
      if ("error" in res) {
        toast.error("No se pudo eliminar", { description: res.error });
        return;
      }
      toast.success(deleteAuth ? "Usuario eliminado" : "Usuario desactivado");
      setRemoveOpen(false);
      setRemoving(null);
      refresh();
    });
  };

  const restore = (r: Row) => {
    startSubmitTransition(async () => {
      const fd = new FormData();
      fd.set("user_id", r.user_id);
      const res = await restoreBusinessUser(fd);
      if ("error" in res) {
        toast.error("No se pudo restaurar", { description: res.error });
        return;
      }
      toast.success("Usuario restaurado");
      refresh();
    });
  };

  const visibleRows = React.useMemo(() => {
    if (showDeactivated) return rows;
    return rows.filter((r) => !r.deleted_at);
  }, [rows, showDeactivated]);

  return (
    <div className="grid gap-5">
      <div className="rounded-xl border bg-card p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-sm font-semibold tracking-tight">Empleados</div>
            <div className="text-xs text-muted-foreground">Usuarios con acceso a este comercio.</div>
          </div>
          <div className="flex items-center gap-2">
            <label className="flex items-center gap-2 rounded-lg border bg-background px-3 py-2 text-xs text-muted-foreground">
              <input
                type="checkbox"
                checked={showDeactivated}
                onChange={(e) => setShowDeactivated(e.target.checked)}
                className="size-4"
              />
              Ver desactivados
            </label>
            <Button type="button" variant="outline" className="h-9" onClick={refresh} disabled={loading || submitting}>
              <RefreshCw className={cn("mr-2 size-4", loading ? "animate-spin" : "")} />
              Actualizar
            </Button>
          </div>
        </div>

        {visibleRows.length === 0 ? (
          <div className="text-sm text-muted-foreground">No hay usuarios cargados.</div>
        ) : (
          <div className="overflow-x-auto rounded-lg border">
            <table className="w-full text-sm max-sm:[&_tbody]:grid max-sm:[&_tbody]:gap-2 max-sm:[&_tbody]:p-2">
              <thead className="bg-muted/50 max-sm:sr-only">
                <tr>
                  <th className="px-3 py-2 text-left text-xs font-semibold text-muted-foreground">Nombre</th>
                  <th className="px-3 py-2 text-left text-xs font-semibold text-muted-foreground">Email</th>
                  <th className="px-3 py-2 text-left text-xs font-semibold text-muted-foreground">Rol</th>
                  <th className="px-3 py-2 text-right text-xs font-semibold text-muted-foreground">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {visibleRows.map((r) => (
                  <tr key={r.user_id} className="border-t max-sm:grid max-sm:rounded-lg max-sm:border max-sm:bg-background">
                    <td className="px-3 py-2">
                      <div className="font-medium">{r.full_name || "—"}</div>
                      <div className="text-[11px] text-muted-foreground">{r.user_id.slice(0, 8)}…</div>
                    </td>
                    <td className="break-all px-3 py-2 max-sm:pt-0 max-sm:text-muted-foreground">{r.email || "—"}</td>
                    <td className="px-3 py-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex rounded-md border bg-background px-2 py-1 text-xs font-medium">
                          {r.role === "owner" ? "Dueño" : r.role === "member" ? "Empleado" : r.role}
                        </span>
                        {r.deleted_at ? (
                          <span className="inline-flex rounded-md border border-rose-200 bg-rose-50 px-2 py-1 text-xs font-medium text-rose-700">
                            desactivado
                          </span>
                        ) : null}
                      </div>
                    </td>
                    <td className="px-3 py-2 text-right">
                      <div className="inline-flex items-center gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          className="h-11 px-3 sm:h-8 sm:px-2"
                          aria-label="Editar usuario"
                          onClick={() => openEdit(r)}
                          disabled={submitting || r.user_id === currentUserId || !!r.deleted_at}
                        >
                          <Pencil aria-hidden="true" className="size-4" />
                          <span className="sm:hidden">Editar</span>
                        </Button>
                        {r.deleted_at ? (
                          <Button
                            type="button"
                            variant="outline"
                            className="h-11 px-3 sm:h-8"
                            onClick={() => restore(r)}
                            disabled={submitting || r.role === "owner"}
                          >
                            Restaurar
                          </Button>
                        ) : (
                          <Button
                            type="button"
                            variant="outline"
                            className="h-11 px-3 text-rose-600 sm:h-8 sm:px-2"
                            aria-label="Quitar acceso"
                            onClick={() => openRemove(r)}
                            disabled={submitting || r.role === "owner" || r.user_id === currentUserId}
                          >
                            <Trash2 aria-hidden="true" className="size-4" />
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="rounded-xl border bg-card p-4">
        <div className="mb-3 flex items-center gap-2">
          <div className="flex size-9 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-300">
            <UserPlus className="size-4" />
          </div>
          <div>
            <div className="text-sm font-semibold tracking-tight">Crear usuario</div>
            <div className="text-xs text-muted-foreground">El dueño del comercio puede crear usuarios para empleados.</div>
          </div>
        </div>

        <form onSubmit={onCreate} className="grid gap-3 max-sm:[&_input]:min-h-11 max-sm:[&_select]:min-h-11">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="grid gap-1.5">
              <Label htmlFor="full_name">Nombre</Label>
              <Input id="full_name" name="full_name" autoComplete="name" placeholder="Juan Pérez" />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="role">Rol</Label>
              <select
                id="role"
                name="role"
                defaultValue="member"
                className="h-10 rounded-md border border-input bg-transparent px-3 text-sm"
              >
                <option value="member">Empleado</option>
                <option value="owner">Dueño</option>
              </select>
            </div>
          </div>

          <div className="grid gap-1.5 sm:max-w-xs">
            <Label htmlFor="avatar">Avatar</Label>
            <select id="avatar" name="avatar" defaultValue="" className="h-10 rounded-md border border-input bg-transparent px-3 text-sm">
              <option value="">Sin avatar</option>
              <option value="male">Hombre</option>
              <option value="female">Mujer</option>
            </select>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="grid gap-1.5">
              <Label htmlFor="email">Email</Label>
              <Input id="email" name="email" type="email" autoComplete="email" placeholder="empleado@correo.com" required />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="password">Contraseña</Label>
              <Input id="password" name="password" type="password" autoComplete="new-password" minLength={6} placeholder="Mínimo 6 caracteres" required />
            </div>
          </div>

          <div className="grid gap-3 rounded-lg border bg-muted/30 p-3 sm:flex sm:items-center sm:justify-between">
            <div className="text-xs text-muted-foreground">
              Permisos del empleado: <span className="font-medium text-foreground">{Object.entries(perm).filter(([, v]) => v).length}</span> habilitados
            </div>
            <Button type="button" variant="outline" className="min-h-11 w-full sm:w-auto" onClick={() => setPermissionDraft(perm)}>
              Configurar permisos
            </Button>
          </div>

          <div className="flex justify-end">
            <Button type="submit" className="min-h-11 w-full sm:w-auto" disabled={submitting}>
              {submitting ? "Creando..." : "Crear usuario"}
            </Button>
          </div>

          <div className="text-[11px] text-muted-foreground">
            El usuario podrá iniciar sesión con su email y contraseña. Quedará asociado automáticamente a este comercio.
          </div>
        </form>
      </div>

      {permissionDraft && (
        <UserSettingsDialog
          title="Roles y permisos"
          description="Configurá el acceso del empleado antes de crear su usuario."
          onClose={() => setPermissionDraft(null)}
          footer={
            <Button
              type="button"
              className="min-h-11 w-full"
              onClick={() => {
                setPerm(permissionDraft);
                setPermissionDraft(null);
              }}
            >
              Aplicar permisos
            </Button>
          }
        >
          <PermissionEditor
            values={permissionDraft}
            onToggle={(key, checked) => setPermissionDraft((draft) => ({ ...draft, [key]: checked }))}
          />
        </UserSettingsDialog>
      )}

      {editOpen && editing && (
        <UserSettingsDialog
          title="Editar usuario"
          description={editing.email ?? undefined}
          onClose={() => setEditOpen(false)}
          busy={submitting}
          footer={
            <div className="flex items-center gap-2 sm:justify-end">
              <Button type="button" variant="outline" className="min-h-11" onClick={() => setEditOpen(false)} disabled={submitting}>
                Cancelar
              </Button>
              <Button type="button" className="min-h-11 flex-1 sm:flex-none" onClick={submitEdit} disabled={submitting}>
                {submitting ? "Guardando..." : "Guardar cambios"}
              </Button>
            </div>
          }
        >
          <div className="mb-5 grid gap-3 sm:grid-cols-2">
            <div className="grid gap-1.5 sm:col-span-2">
              <Label htmlFor="edit_full_name">Nombre</Label>
              <Input id="edit_full_name" className="min-h-11 sm:min-h-0" value={editName} onChange={(e) => setEditName(e.target.value)} />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="edit_role">Rol</Label>
              <select
                id="edit_role"
                value={editRole}
                onChange={(e) => setEditRole(e.target.value)}
                className="min-h-11 rounded-md border border-input bg-transparent px-3 text-sm"
              >
                <option value="member">Empleado</option>
                <option value="owner">Dueño</option>
              </select>
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="edit_avatar">Avatar</Label>
              <select
                id="edit_avatar"
                value={editAvatar}
                onChange={(e) => setEditAvatar(e.target.value)}
                className="min-h-11 rounded-md border border-input bg-transparent px-3 text-sm"
              >
                <option value="">Sin avatar</option>
                <option value="male">Hombre</option>
                <option value="female">Mujer</option>
              </select>
            </div>
          </div>
          <PermissionEditor
            values={editPerm}
            onToggle={(key, checked) => setEditPerm((current) => ({ ...current, [key]: checked }))}
          />
        </UserSettingsDialog>
      )}

      {removeOpen && removing ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          role="dialog"
          aria-modal="true"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setRemoveOpen(false);
          }}
        >
          <div className="settings-modal-surface w-full max-w-lg overflow-hidden rounded-2xl border bg-card shadow-xl">
            <div className="settings-modal-header flex items-start justify-between gap-3 border-b px-5 py-4">
              <div>
                <div className="text-sm font-semibold tracking-tight">Eliminar usuario</div>
                <div className="text-xs text-muted-foreground">{removing.email ?? removing.user_id.slice(0, 8) + "…"}</div>
              </div>
              <Button type="button" variant="outline" className="h-9" onClick={() => setRemoveOpen(false)}>
                Cerrar
              </Button>
            </div>
            <div className="grid gap-3 p-5">
              <div className="rounded-lg border bg-muted/30 p-3 text-xs text-muted-foreground">
                Por defecto, esto <span className="font-medium text-foreground">desactiva</span> al usuario solo en este comercio.
                El usuario no podrá entrar a este comercio mientras esté desactivado.
              </div>
              <label className="flex items-center justify-between gap-3 rounded-lg border bg-background px-4 py-3">
                <div>
                  <div className="text-sm font-medium">Eliminar cuenta completamente</div>
                  <div className="text-xs text-muted-foreground">Si lo activás, también se borra el usuario de Auth.</div>
                </div>
                <input type="checkbox" checked={deleteAuth} onChange={(e) => setDeleteAuth(e.target.checked)} className="size-4" />
              </label>

              <div className="text-[11px] text-muted-foreground">
                Si no eliminás la cuenta, luego podés restaurarlo desde la lista (Ver desactivados).
              </div>

              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={() => setRemoveOpen(false)} disabled={submitting}>
                  Cancelar
                </Button>
                <Button type="button" className="bg-rose-600 text-white hover:bg-rose-700" onClick={submitRemove} disabled={submitting}>
                  {submitting ? "Eliminando..." : deleteAuth ? "Eliminar" : "Quitar acceso"}
                </Button>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
