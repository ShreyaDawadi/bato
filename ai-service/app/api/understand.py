"""POST /api/v1/understand -> start and destination of a question, or the stop or
routes it is about.

Express sends the stops and routes along, because this service has no database access.
Nothing is stored or logged.
"""
from typing import Annotated

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field

from app.core.security import require_internal_key
from app.nlp.question import Place, Stop, understand
from app.nlp.routes import Route

router = APIRouter()


class StopNames(BaseModel):
    id: Annotated[str, Field(max_length=20)]
    names: Annotated[list[Annotated[str, Field(max_length=120)]], Field(max_length=50)]


class RouteName(BaseModel):
    """One direction of a route."""
    id: Annotated[str, Field(max_length=20)]
    name: Annotated[str, Field(max_length=200)]
    code: Annotated[str, Field(max_length=100)] | None = None
    direction: Annotated[str, Field(max_length=200)]
    vehicle: Annotated[str, Field(max_length=50)]


class Question(BaseModel):
    question: Annotated[str, Field(min_length=1, max_length=200)]
    stops: Annotated[list[StopNames], Field(max_length=10_000)]
    routes: Annotated[list[RouteName], Field(max_length=10_000)] = []


class Match(BaseModel):
    id: str
    score: float


class FoundPlace(BaseModel):
    #: The words of the question that name the place.
    text: str
    matches: list[Match]


class Answer(BaseModel):
    start: FoundPlace | None
    end: FoundPlace | None
    #: Set alone, for a question about the buses at one stop.
    about: FoundPlace | None
    #: Set alone, for a question about a route: ids, best first.
    routes: list[str]


def _describe(place: Place | None) -> FoundPlace | None:
    if place is None:
        return None
    return FoundPlace(text=place.text, matches=[Match(id=id, score=score) for id, score in place.matches])


# Not "async": the work keeps the processor busy, so FastAPI runs it in a thread.
@router.post("/api/v1/understand", dependencies=[Depends(require_internal_key)])
def understand_question(body: Question) -> Answer:
    found = understand(
        body.question,
        [Stop(s.id, tuple(s.names)) for s in body.stops],
        [Route(r.id, r.name, r.code, r.direction, r.vehicle) for r in body.routes],
    )
    return Answer(
        start=_describe(found.start), end=_describe(found.end), about=_describe(found.about), routes=found.routes
    )
