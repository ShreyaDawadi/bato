import { en } from "@/i18n/en";
import type { SuggestionType } from "@/lib/api";

export const isSuggestionType = (value: string | null): value is SuggestionType =>
  value !== null && Object.hasOwn(en.suggestions.types, value);

export const routeText = (route: { routeName: string; directionLabel: string }) =>
  `${route.routeName} (${route.directionLabel})`;
