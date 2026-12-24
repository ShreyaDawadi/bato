"""Finds the start and the destination in a question about a journey, or the
stop in a question about its buses ("Kalanki ma kun bus aaucha?"), or the routes
in a question about one route ("where does the Sajha bus go?", see routes.py).

Works for English ("from Kalanki to Ratna Park"), Nepali ("कलंकीबाट रत्नपार्क
जाने बस") and Nepali in Latin letters ("kalanki bata ratnapark jane bus").

These are rules, not a trained model: there are no real questions to learn from
yet, and rules can be read and tested. How it works:
  1. split the question into words,
  2. mark small words that give a direction: before a place in English ("from"),
     after it in Nepali ("bata"),
  3. leave out words that are not part of a name ("which", "bus"),
  4. what is left between them are places; compare them with the known stops.
"""
from dataclasses import dataclass, field

from app.nlp.names import MIN_SCORE, is_only_kind, similarity, sounds, words
from app.nlp.routes import Route, asks_about_route, find_routes, without_stop_words
from app.nlp.vocabulary import (
    AFTER_ABOUT, AFTER_END, AFTER_HERE, AFTER_START, BEFORE_ABOUT, BEFORE_END, BEFORE_HERE, BEFORE_START,
    BUS, CUES, ENDINGS, GO, OTHER, TRAVEL,
)

LONGEST_NAME = 6  # words
# From this score on a name is taken as understood, and below the lower one the
# program looks for a known name inside the words.
SURE = 88.0
UNLIKELY = 85.0


@dataclass(frozen=True)
class Stop:
    id: str
    names: tuple[str, ...]


@dataclass
class Place:
    text: str
    #: Best first: (id of the stop, score from 0 to 100).
    matches: list[tuple[str, float]] = field(default_factory=list)
    role: str | None = None  # "start", "end", "here" or "about"

    @property
    def score(self) -> float:
        return self.matches[0][1] if self.matches else 0.0


@dataclass
class Understood:
    start: Place | None = None
    end: Place | None = None
    #: Set alone, for a question about the buses at one stop.
    about: Place | None = None
    #: Set alone, for a question about a route: ids, one trip of each route that fits.
    routes: list[str] = field(default_factory=list)


def match(text: str, stops: list[Stop], limit: int) -> list[tuple[str, float]]:
    scored = [
        (stop.id, max((similarity(text, name) for name in stop.names if not is_only_kind(name)), default=0.0))
        for stop in stops
    ]
    good = [(id, round(score, 1)) for id, score in scored if score >= MIN_SCORE]
    return sorted(good, key=lambda found: -found[1])[:limit]


def _split_endings(tokens: list[str], known: set[str]) -> list[str]:
    out: list[str] = []
    for token in tokens:
        low = token.lower()
        ending = next((e for e in ENDINGS if low.endswith(e) and len(token) - len(e) >= 3), None)
        if ending is None or low in OTHER or "".join(sounds(token)) in known:
            out.append(token)
        else:
            out += [token[: -len(ending)], token[-len(ending) :]]
    return out


def _in_names(tokens: list[str], known: set[str]) -> list[bool]:
    """Marks words that together are the name of a stop, such as "bus" in "Naya Bus Park"."""
    marked = [False] * len(tokens)
    i = 0
    while i < len(tokens):
        for end in range(min(len(tokens), i + LONGEST_NAME), i, -1):
            part = tokens[i:end]
            if end - i == 1 and part[0].lower() in OTHER | CUES:
                continue
            # "from", "to" and the like can only belong to a name that has them itself.
            if "".join(sounds(" ".join(part))) in known and part[0].lower() not in CUES:
                marked[i:end] = [True] * (end - i)
                i = end
                break
        else:
            i += 1
    return marked


def _find_places(tokens: list[str], in_name: list[bool]) -> list[Place]:
    places: list[Place] = []
    run: list[str] = []
    before: str | None = None  # the direction word waiting for its place

    def finish(after: str | None = None) -> None:
        nonlocal before
        if run:
            places.append(Place(" ".join(run), role=after or before))
            run.clear()
            before = None

    for i, token in enumerate(tokens):
        low = token.lower()
        following = tokens[i + 1].lower() if i + 1 < len(tokens) else ""
        if low in ("stop", "stops") and not in_name[i] and following in BEFORE_HERE:
            finish()  # "which buses stop at Kalanki"
        elif in_name[i] or (low not in OTHER and low not in CUES):
            run.append(token)
        elif low in AFTER_START:
            finish("start")
        elif low in AFTER_END:
            finish("end")
        elif low in AFTER_HERE:
            # "Kalanki ma chu" = I am in Kalanki; "Kalanki ma jane" = going to Kalanki.
            finish("end" if following in GO else "here")
        elif low in AFTER_ABOUT:
            finish("about")
        else:
            finish()
            if low in BEFORE_START:
                before = "start"
            elif low in BEFORE_END:
                before = "end"
            elif low in BEFORE_HERE:
                before = "here"
            elif low in BEFORE_ABOUT:
                before = "about"
    finish()
    return places


def _windows(tokens: list[str]) -> list[str]:
    size = len(tokens)
    return [" ".join(tokens[i : i + n]) for n in range(size - 1, 0, -1) for i in range(size - n + 1)]


def understand(question: str, stops: list[Stop], routes: list[Route] | None = None, limit: int = 12) -> Understood:
    known = {"".join(sounds(name)) for stop in stops for name in stop.names if not is_only_kind(name)}
    known.discard("")
    tokens = _split_endings(words(question), known)
    in_name = _in_names(tokens, known)
    about_route = asks_about_route(tokens, in_name)
    said = {token.lower() for token in tokens}
    if about_route or (said & BUS and not said & TRAVEL):
        # Without words such as "where does it go", only a name that is not a stop
        # tells that a route is meant: "Sajha bus", but not "Kalanki bus".
        found = find_routes(tokens, routes or [], None if about_route else known)
        if found:
            return Understood(routes=found)
    if about_route:
        tokens = without_stop_words(tokens, in_name)
        in_name = _in_names(tokens, known)
    places = _find_places(tokens, in_name)
    for place in places:
        place.matches = match(place.text, stops, limit)

    # "Kalanki Ratnapark": two names with nothing between them.
    if len(places) == 1 and places[0].score < SURE:
        parts = places[0].text.split()
        pairs = [
            [Place(text, match(text, stops, limit)) for text in (" ".join(parts[:i]), " ".join(parts[i:]))]
            for i in range(1, len(parts))
        ]
        best = max(pairs, key=lambda pair: min(p.score for p in pair), default=None)
        if best and min(p.score for p in best) >= SURE:
            places = best

    # "my hostel Kalanki": a known name among words we do not know.
    for place in places:
        if place.score < UNLIKELY:
            for text in _windows(place.text.split()):
                if len(text) >= 4 and "".join(sounds(text)) in known:
                    place.text, place.matches = text, match(text, stops, limit)
                    break

    # "Where does the bus from Balkhu go?", when no route is named after Balkhu.
    if len(places) == 1 and (_is_about(places[0], tokens) or (about_route and places[0].score >= SURE)):
        return Understood(about=places[0])
    return _give_roles(places)


def _is_about(place: Place, tokens: list[str]) -> bool:
    """True for "which buses stop at Kalanki?", False for "I am at Kalanki"."""
    if place.role == "about":
        return True
    said = {token.lower() for token in tokens}
    return place.role == "here" and bool(said & BUS) and not said & TRAVEL


def _give_roles(places: list[Place]) -> Understood:
    result = Understood()
    # Known places first, then the order in the question (sorting keeps it).
    ranked = sorted(places, key=lambda place: not place.matches)
    result.start = next((p for p in ranked if p.role == "start"), None)
    result.end = next((p for p in ranked if p.role == "end"), None)
    if result.start is None:
        result.start = next((p for p in ranked if p.role == "here"), None)

    # Places without a direction word fill what is still open: "Kalanki to
    # Ratnapark", "Kalanki bata Ratnapark". One place alone is a destination.
    free = [p for p in places if p.role is None and p.matches]
    if result.start is None and free and (result.end is not None or len(free) > 1):
        result.start = free.pop(0)
    if result.end is None and free:
        result.end = free.pop(0)

    # Say which place is not known, instead of ignoring it: "Thamel to Kalanki".
    unknown = [p for p in places if p.role is None and not p.matches]
    if result.end is None and unknown:
        result.end = unknown.pop()
    if result.start is None and unknown and result.end is not None:
        if places.index(unknown[0]) < places.index(result.end):
            result.start = unknown[0]
    return result
