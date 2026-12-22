import type { Text } from "@/i18n/text";
import type { Place } from "@/lib/api";

/** "Home", "घर", or the name the user chose. */
export const placeName = (text: Text, place: Pick<Place, "kind" | "label">) =>
  place.kind === "other" ? place.label! : text.places.kinds[place.kind];
