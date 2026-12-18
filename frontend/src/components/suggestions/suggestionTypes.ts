import type { SuggestionType } from "@/lib/api";

export const typeLabels: Record<SuggestionType, string> = {
  missing_stop: "A stop is missing",
  missing_route: "A route is missing",
  wrong_stop: "A stop is wrong",
  wrong_route: "A route is wrong",
  other: "Something else",
};

export const isSuggestionType = (value: string | null): value is SuggestionType =>
  value !== null && Object.hasOwn(typeLabels, value);

export const routeText = (route: { routeName: string; directionLabel: string }) =>
  `${route.routeName} (${route.directionLabel})`;
