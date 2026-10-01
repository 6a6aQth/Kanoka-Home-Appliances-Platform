import { revalidatePath, revalidateTag } from "next/cache";

export function revalidateCatalogue() {
  revalidateTag("catalogue");
  revalidatePath("/", "layout");
  revalidatePath("/products");
  revalidatePath("/bundles");
  revalidatePath("/delivery");
  revalidatePath("/dashboard", "layout");
}
