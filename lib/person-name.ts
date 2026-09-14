/** Split a signed-in display name for Paychangu first_name / last_name. */
export function splitPersonName(
  fullName: string | null | undefined,
  email?: string | null
): { first_name: string; last_name: string } {
  const parts = (fullName ?? "").trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return { first_name: parts[0], last_name: parts.slice(1).join(" ") };
  }

  const local = email?.split("@")[0]?.trim() || "";
  if (parts.length === 1) {
    const first_name = parts[0];
    const last_name = local && local.toLowerCase() !== first_name.toLowerCase() ? local : "Customer";
    return { first_name, last_name };
  }

  if (local) {
    return { first_name: local, last_name: "Customer" };
  }
  return { first_name: "Customer", last_name: "Kanoka" };
}
