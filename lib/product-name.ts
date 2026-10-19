/** Collapse a title that is the same word repeated, such as "Kettle Kettle Kettle". */
export function tidyProductName(name: string): string {
  const cleaned = name.trim().replace(/\s+/g, " ");
  const parts = cleaned.split(" ");
  if (parts.length > 1 && parts.every((part) => part.toLowerCase() === parts[0].toLowerCase())) {
    return parts[0];
  }
  return cleaned;
}
