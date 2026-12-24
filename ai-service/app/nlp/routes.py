"""Finds the route in a question such as "which stops does the Lagankhel Kalanki
bus have?" or "Sajha bus kaha jancha?".

A route has no name of its own that people know, but its name on the list has
parts: "Lagankhel – Naya Bus Park (Sajha)". A route fits when every name in the
question is one of its parts, so "from Thamel to Kalanki" is not answered with
any route to Kalanki.
"""
import re
from dataclasses import dataclass

from app.nlp.names import clean, similarity, sounds
from app.nlp.vocabulary import AFTER_END, AFTER_START, BEFORE_END, BEFORE_HERE, BEFORE_START, CUES, GO, OTHER

STOP = {"stop", "stops", "स्टप"}
STOPS_IN_NEPALI = {"stopharu", "stopsharu", "स्टपहरू", "स्टपहरु"}
PLURAL = {"haru", "हरू", "हरु"}
WHERE_TO = {clean(word) for word in str.split("kaha kahaa kahan kata कहाँ कहां कता")}
# "The bus goes / stops", said of a bus and not of oneself.
IT_GOES = {clean(word) for word in str.split(
    "jancha janxa janchha jaancha jaanchha pugcha pugchha pugxa chalcha chalchha chalxa "
    "rokcha rokchha rokxa rokincha rokinchha rokinxa जान्छ पुग्छ चल्छ रोक्छ रोकिन्छ"
)}
SMALL = OTHER | CUES | STOP | STOPS_IN_NEPALI | PLURAL | IT_GOES | WHERE_TO | set(str.split("between line lines number no operate operates"))

SAME = 88.0  # as sure as for the name of a stop
CLEAR_LEAD = 4.0
LONGEST_PART = 6  # words
MOST_ROUTES = 20
_BETWEEN_PARTS = re.compile(r"\s[-–—→]\s|[–—→/()]")
_NUMBER = re.compile(r"\d+")


@dataclass(frozen=True)
class Route:
    """One direction of a route."""
    id: str
    name: str
    code: str | None
    direction: str  # "Kalanki to Lagankhel"
    vehicle: str


@dataclass(frozen=True)
class _Mention:
    """The words tokens[first:last] name a part of the route."""
    first: int
    last: int
    text: str
    score: float


def asks_about_route(tokens: list[str], in_name: list[bool]) -> bool:
    """True for "where does the bus go", "which stops does it have", "kun kun stop"."""
    low = ["" if named else token.lower() for token, named in zip(tokens, in_name)]
    said = set(low)
    if "near" in said:
        return False
    if "where" in said and said & {"does", "do"} and said & {"go", "goes", "stop", "stops", "run", "runs"}:
        return not said & {"i", "we"}
    if sum(word in WHERE_TO for word in low) > 1:  # "kaha kaha", "kaha bata kaha samma"
        return True
    for i, word in enumerate(low):
        previous = low[i - 1] if i > 0 else ""
        following = low[i + 1] if i + 1 < len(low) else ""
        if word in STOPS_IN_NEPALI or (word in STOP and (following in PLURAL or previous in ("kun", "कुन"))):
            return True
        if word in STOP and following not in BEFORE_HERE:
            if previous in ("which", "what", "all", "the", "list", "show", "many"):
                return True
            if word == "stops" and following in ("of", "on", "does", "do", "for", "along"):
                return True
        if word == "route" and (following == "of" or (following == "does" and previous in ("which", "what"))):
            return True
        if word in WHERE_TO:
            verb = low[i + 2] if following in AFTER_END and i + 2 < len(low) else following
            if verb in IT_GOES:
                return True
    return False


def without_stop_words(tokens: list[str], in_name: list[bool]) -> list[str]:
    """The question without "stops", which would look like a part of a name."""
    drop = STOP | STOPS_IN_NEPALI | PLURAL
    return [token for token, named in zip(tokens, in_name) if named or token.lower() not in drop]


def _ends(route: Route) -> tuple[str, str]:
    start, _, end = route.direction.partition(" to ")
    return start, end


def _parts(route: Route) -> list[str]:
    found = [*_BETWEEN_PARTS.split(route.name), route.code or "", *_ends(route)]
    by_sound = {sounds(part): part.strip() for part in reversed(found) if len(part.strip()) >= 3}
    # The longest first, so that "Naya Bus Park" is not taken for something shorter.
    return sorted(by_sound.values(), key=len, reverse=True)


def _same(text: str, name: str) -> float:
    """How sure it is that both are one name; 0 when it is not. Line 1 is not line 2."""
    score = similarity(text, name)
    return score if score >= SAME and _NUMBER.findall(text) == _NUMBER.findall(name) else 0.0


def _windows(tokens: list[str]) -> list[tuple[int, int, str]]:
    """Every group of words that may be a name, the longest first."""
    return [
        (i, i + size, " ".join(tokens[i : i + size]))
        for size in range(min(LONGEST_PART, len(tokens)), 0, -1)
        for i in range(len(tokens) - size + 1)
        if not all(token.lower() in SMALL for token in tokens[i : i + size])
    ]


def _mentions(tokens: list[str], windows: list[tuple[int, int, str]], parts: list[str]) -> list[_Mention]:
    """The parts of a route that the question names, or [] when it also names something else."""
    found: list[_Mention] = []
    for part in parts:
        for first, last, text in windows:
            score = _same(text, part)
            # "to Kalanki" sounds almost like "Kalanki", but the "to" is not part of it.
            loose = score < 100 and (tokens[first].lower() in SMALL or tokens[last - 1].lower() in SMALL)
            if score and not loose and all(last <= m.first or first >= m.last for m in found):
                found.append(_Mention(first, last, text, score))
                break
    named = {i for mention in found for i in range(mention.first, mention.last)}
    if any(i not in named and token.lower() not in SMALL for i, token in enumerate(tokens)):
        return []
    return sorted(found, key=lambda mention: mention.first)


def _role(tokens: list[str], mention: _Mention) -> str | None:
    before = [token.lower() for token in tokens[: mention.first] if token.lower() not in ("the", "a")][-1:]
    after = tokens[mention.last].lower() if mention.last < len(tokens) else ""
    if after in AFTER_START or (before and before[0] in BEFORE_START):
        return "start"
    if after in AFTER_END | GO or (before and before[0] in BEFORE_END):
        return "end"
    return None


def _agrees(route: Route, tokens: list[str], mentions: list[_Mention]) -> int:
    """Higher for the trip in the direction of the question."""
    start, end = _ends(route)
    points = 0
    for i, mention in enumerate(mentions):
        role = _role(tokens, mention)
        # Without such a word, the order counts: "Kalanki Lagankhel bus".
        weight = 2 if role else 1
        role = role or ("start" if i == 0 else "end")
        toward = bool(_same(mention.text, start)) - bool(_same(mention.text, end))
        points += weight * toward * (1 if role == "start" else -1)
    return points


def find_routes(tokens: list[str], routes: list[Route], stop_names: set[str] | None = None) -> list[str]:
    """Ids of the routes the question names, one trip of each. With `stop_names`
    (by sound), only when it names something that is not a stop, such as "Sajha"."""
    windows = _windows(tokens)
    lines: dict[tuple[str, str | None, str], list[Route]] = {}
    for route in routes:
        lines.setdefault((route.name, route.code, route.vehicle), []).append(route)

    fitting: list[tuple[float, str]] = []
    for trips in lines.values():
        # Each trip on its own, because the two can have different ends (Ratna Park, Bagbazar).
        options = [(trip, _mentions(tokens, windows, _parts(trip))) for trip in trips]
        options = [(trip, mentions) for trip, mentions in options if mentions]
        if stop_names is not None:
            options = [
                (trip, mentions) for trip, mentions in options
                if any("".join(sounds(mention.text)) not in stop_names for mention in mentions)
            ]
        if options:
            trip, mentions = max(options, key=lambda option: _agrees(option[0], tokens, option[1]))
            fitting.append((sum(mention.score for mention in mentions) / len(mentions), trip.id))
    best = max((score for score, _ in fitting), default=0.0)
    return [id for score, id in fitting if score > best - CLEAR_LEAD][:MOST_ROUTES]
