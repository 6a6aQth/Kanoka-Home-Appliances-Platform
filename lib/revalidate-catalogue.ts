import { revalidatePath } from "next/cache";

export function revalidateCatalogue() {
  revalidatePath("/", "layout");
  revalidatePath("/products");
  revalidatePath("/bundles");
  revalidatePath("/delivery");
  revalidatePath("/dashboard", "layout");
}
