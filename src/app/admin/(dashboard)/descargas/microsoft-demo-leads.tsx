import { revalidatePath } from "next/cache";
import { z } from "zod";

import { DEMO_PC_STATUS_LABELS, MICROSOFT_DEMO_ASSET_KEY } from "@/lib/microsoft-demo";
import { emailIsPlatformAdmin } from "@/lib/platform-admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

async function isPlatformAdmin() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  return Boolean(user?.email && emailIsPlatformAdmin(user.email));
}

async function markDemoContacted(formData: FormData) {
  "use server";

  if (!(await isPlatformAdmin())) throw new Error("Acceso denegado");
  const id = z.string().uuid().parse(formData.get("id"));
  const { error } = await createAdminClient()
    .from("download_events")
    .update({ contacted_at: new Date().toISOString() })
    .eq("id", id)
    .eq("asset_key", MICROSOFT_DEMO_ASSET_KEY)
    .not("contact_consent_at", "is", null)
    .is("contacted_at", null);

  if (error) throw new Error("No se pudo actualizar el seguimiento.");
  revalidatePath("/admin/descargas");
}

export async function MicrosoftDemoLeads() {
  if (!(await isPlatformAdmin())) return null;

  const { data, error } = await createAdminClient()
    .from("download_events")
    .select("id,full_name,phone,locality,pc_status,created_at,contact_consent_at,contacted_at")
    .eq("asset_key", MICROSOFT_DEMO_ASSET_KEY)
    .order("created_at", { ascending: false })
    .limit(100);

  const dateFormat = new Intl.DateTimeFormat("es-AR", {
    dateStyle: "short", timeStyle: "short", timeZone: "America/Argentina/Buenos_Aires",
  });

  return (
    <section className="rounded-2xl border bg-[var(--pos-surface)] p-5 shadow-sm" aria-labelledby="demo-leads-title">
      <h2 id="demo-leads-title" className="text-xl font-bold">Contactos de la demo</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Últimas 100 solicitudes enviadas antes de abrir Microsoft Store. La instalación se realiza en la PC de cada persona.
      </p>
      {error ? (
        <p className="mt-4 text-sm" role="alert">No se pudieron cargar los contactos de la demo.</p>
      ) : data?.length ? (
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead><tr className="border-b">
              {["Fecha", "Nombre", "Teléfono", "Localidad", "PC", "Seguimiento"].map((label) => (
                <th key={label} scope="col" className="px-3 py-2">{label}</th>
              ))}
            </tr></thead>
            <tbody>
              {data.map((lead) => {
                const pcStatus = lead.pc_status as keyof typeof DEMO_PC_STATUS_LABELS;
                return (
                  <tr key={lead.id} className="border-b">
                    <td className="whitespace-nowrap px-3 py-3">{dateFormat.format(new Date(lead.created_at))}</td>
                    <td className="px-3 py-3">{lead.full_name}</td>
                    <td className="px-3 py-3">
                      {lead.contact_consent_at && lead.phone ? (
                        <a className="underline" href={`tel:${lead.phone}`}>{lead.phone}</a>
                      ) : lead.phone}
                    </td>
                    <td className="px-3 py-3">{lead.locality}</td>
                    <td className="px-3 py-3">{DEMO_PC_STATUS_LABELS[pcStatus] ?? "Sin dato"}</td>
                    <td className="px-3 py-3">
                      {!lead.contact_consent_at ? "Sin permiso de contacto" : lead.contacted_at ? (
                        <>Contactado · {dateFormat.format(new Date(lead.contacted_at))}</>
                      ) : (
                        <form action={markDemoContacted}>
                          <input type="hidden" name="id" value={lead.id} />
                          <button className="rounded-lg border px-3 py-2 font-semibold" type="submit">Marcar contactado</button>
                        </form>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="mt-4 text-sm text-muted-foreground">Todavía no hay solicitudes de descarga.</p>
      )}
    </section>
  );
}
