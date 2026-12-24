"""Questions in English, Nepali and Nepali in Latin letters."""
import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.nlp.names import similarity
from app.nlp.question import Stop, understand
from app.nlp.routes import Route

NAMES = [
    ("Kalanki", "Kalanki Chowk"), ("Ratna Park",), ("Koteshwar", "कोटेश्वर चोक"), ("Lagankhel", "लगनखेल बस पार्क"),
    ("Chabahil", "चाबाहील"), ("Naya Baneshwor", "नयाँ बानेश्वर"), ("Purano Baneshwar",), ("Boudha",), ("Buddha Chowk",),
    ("Naya Bus Park",), ("Airport",), ("Patan Hospital",), ("Naya Bato",), ("Adhikari Chowk", "Bustop"), ("Balkhu",),
    ("Milan Chowk",), ("Milan Chowk",), ("Demo Stop A",), ("Demo Stop B",),
]
STOPS = [Stop(str(i), names) for i, names in enumerate(NAMES, start=1)]
NAME = {stop.id: stop.names[0] for stop in STOPS}


def best(place):
    return place and (NAME[place.matches[0][0]] if place.matches else f"?{place.text}")


@pytest.mark.parametrize(
    ("question", "start", "end"),
    [
        # English
        ("from Kalanki to Ratna Park", "Kalanki", "Ratna Park"),
        ("Kalanki to Ratna Park", "Kalanki", "Ratna Park"),
        ("How do I get to the airport from Koteshwor?", "Koteshwar", "Airport"),
        ("I'm at Lagankhel and want to go to Baudha", "Lagankhel", "Boudha"),
        ("which bus goes to kalanki", None, "Kalanki"),
        ("how much is the fare to Kalanki", None, "Kalanki"),
        ("from Kalanki", "Kalanki", None),
        # Nepali in Latin letters
        ("kalanki bata ratnapark jane bus", "Kalanki", "Ratna Park"),
        ("ratnapark jana kalanki bata kun bus chadne?", "Kalanki", "Ratna Park"),
        ("ma lagankhel ma chu, chabahil jana paryo", "Lagankhel", "Chabahil"),
        ("kalankibata balkhusamma kasari jane", "Kalanki", "Balkhu"),
        ("chabahil dekhi balkhu", "Chabahil", "Balkhu"),
        ("kalanki ma jane bus", None, "Kalanki"),
        # Nepali
        ("कलंकीबाट रत्नपार्क जाने बस", "Kalanki", "Ratna Park"),
        ("म कोटेश्वरमा छु, लगनखेल कसरी जाने?", "Koteshwar", "Lagankhel"),
        ("चाबहिल देखि बल्खु सम्म", "Chabahil", "Balkhu"),
        # No direction words at all, and a typing mistake
        ("kalanki ratnapark", "Kalanki", "Ratna Park"),
        ("koteswar to kalnki", "Koteshwar", "Kalanki"),
        # Names that contain words which are usually left out
        ("Naya Bus Park to Naya Bato", "Naya Bus Park", "Naya Bato"),
        ("from Demo Stop A to Demo Stop B", "Demo Stop A", "Demo Stop B"),
        # Unknown places are named, not ignored
        ("Thamel to Kalanki", "?Thamel", "Kalanki"),
        ("kalanki bata new road", "Kalanki", "?new road"),
        ("pokhara jane bus", None, "?pokhara"),
        # Nothing to find
        ("which bus?", None, None),
        ("?!", None, None),
    ],
)
def test_start_and_destination(question, start, end):
    found = understand(question, STOPS)
    assert (best(found.start), best(found.end)) == (start, end)


@pytest.mark.parametrize(
    ("question", "stop"),
    [
        ("which buses stop at Kalanki?", "Kalanki"),
        ("buses at naya bus park", "Naya Bus Park"),
        ("What buses go through Koteshwor?", "Koteshwar"),
        ("which routes pass Balkhu", "Balkhu"),
        ("which bus stops at Demo Stop A", "Demo Stop A"),
        ("kalanki ma kun kun bus aaucha?", "Kalanki"),
        ("chabahil ma kun bus rokcha", "Chabahil"),
        ("balkhu hudai jane bus", "Balkhu"),
        ("कलंकीमा कुन बस आउँछ?", "Kalanki"),
        ("कोटेश्वर हुँदै जाने बस", "Koteshwar"),
        ("buses at Thamel", "?Thamel"),
    ],
)
def test_buses_at_one_stop(question, stop):
    found = understand(question, STOPS)
    assert (best(found.about), found.start, found.end) == (stop, None, None)


@pytest.mark.parametrize(
    ("question", "start", "end"),
    [
        ("I'm at Kalanki", "Kalanki", None),
        ("I am at Kalanki, which bus should I take", "Kalanki", None),
        ("ma kalanki ma chu, kun bus chadne", "Kalanki", None),
        ("kun bus kalanki ma jancha", None, "Kalanki"),
        ("Kalanki to Balkhu via Koteshwor", "Kalanki", "Balkhu"),
    ],
)
def test_journeys_are_not_taken_for_questions_about_a_stop(question, start, end):
    found = understand(question, STOPS)
    assert (best(found.start), best(found.end), found.about) == (start, end, None)


ROUTES = [
    Route(f"{name}: {direction}", name, code, direction, "bus")
    for name, code, *directions in [
        ("Lagankhel – Kalanki", None, "Kalanki to Lagankhel", "Lagankhel to Kalanki"),
        ("Lagankhel – Naya Bus Park (Sajha)", None, "Lagankhel to Naya Bus Park", "Naya Bus Park to Lagankhel"),
        ("Lagankhel – Naya Bus Park (Ring Road)", None, "Lagankhel to Naya Bus Park", "Naya Bus Park to Lagankhel"),
        ("Kalanki – Airport (Sajha)", None, "Kalanki to Airport", "Airport to Kalanki"),
        ("Ratna Park – Changu", None, "Bagbazar to Changu", "Changu to Ratna Park"),
        ("Chakrapath circuit", None, "Circular"),
        ("Demo Line 1", "DEMO-1", "A to E", "E to A"),
        ("Demo Line 2", "DEMO-2", "F to G"),
    ]
    for direction in directions
]


@pytest.mark.parametrize(
    ("question", "routes"),
    [
        ("where does the Sajha bus from Lagankhel go?", ["Lagankhel – Naya Bus Park (Sajha): Lagankhel to Naya Bus Park"]),
        ("which stops does the Lagankhel Kalanki bus have", ["Lagankhel – Kalanki: Lagankhel to Kalanki"]),
        ("stops of the bus from Kalanki to Lagankhel", ["Lagankhel – Kalanki: Kalanki to Lagankhel"]),
        ("where does the bus to Changu stop", ["Ratna Park – Changu: Bagbazar to Changu"]),
        ("bagbazar changu bus kaha kaha rokcha?", ["Ratna Park – Changu: Bagbazar to Changu"]),
        ("lagankel kalnki bus kaha kaha rokcha?", ["Lagankhel – Kalanki: Lagankhel to Kalanki"]),
        ("kalanki bata lagankhel jane bus kun kun stop ma rokcha", ["Lagankhel – Kalanki: Kalanki to Lagankhel"]),
        ("लगनखेल कलंकी बस कहाँ कहाँ रोकिन्छ?", ["Lagankhel – Kalanki: Lagankhel to Kalanki"]),
        ("कलंकीबाट लगनखेल जाने बस कहाँसम्म जान्छ?", ["Lagankhel – Kalanki: Kalanki to Lagankhel"]),
        ("where does the Chakrapath circuit go", ["Chakrapath circuit: Circular"]),
        # Several fit
        ("sajha bus", [
            "Lagankhel – Naya Bus Park (Sajha): Lagankhel to Naya Bus Park", "Kalanki – Airport (Sajha): Kalanki to Airport",
        ]),
        ("naya bus park lagankhel bus kaha kaha rokcha", [
            "Lagankhel – Naya Bus Park (Sajha): Naya Bus Park to Lagankhel",
            "Lagankhel – Naya Bus Park (Ring Road): Naya Bus Park to Lagankhel",
        ]),
        # Numbers must be the same, not almost the same
        ("which stops does Demo Line 2 have?", ["Demo Line 2: F to G"]),
        ("where does the demo-1 bus go", ["Demo Line 1: A to E"]),
    ],
)
def test_questions_about_a_route(question, routes):
    found = understand(question, STOPS, ROUTES)
    assert found.routes == routes
    assert (found.start, found.end, found.about) == (None, None, None)


@pytest.mark.parametrize(
    ("question", "start", "end", "about"),
    [
        ("Kalanki to Lagankhel", "Kalanki", "Lagankhel", None),
        ("kalanki bata lagankhel jane bus", "Kalanki", "Lagankhel", None),
        ("kalanki bus", None, "Kalanki", None),
        ("where do I get the bus to Kalanki", None, "Kalanki", None),
        ("which bus stops at Kalanki", None, None, "Kalanki"),
        # No route has both names, so it is not answered with one that has only Kalanki
        ("where does the bus from Thamel to Kalanki go", "?Thamel", "Kalanki", None),
        ("how many stops from Kalanki to Balkhu", "Kalanki", "Balkhu", None),
        # No route is named after Balkhu: the buses there
        ("where does the bus from Balkhu go?", None, None, "Balkhu"),
        ("where does the green bus go", None, "?green", None),
    ],
)
def test_other_questions_do_not_become_routes(question, start, end, about):
    found = understand(question, STOPS, ROUTES)
    assert (best(found.start), best(found.end), best(found.about), found.routes) == (start, end, about, [])


def test_a_part_of_a_name_finds_every_stop_with_it():
    found = understand("baneshwor", STOPS)
    assert {NAME[id] for id, _ in found.end.matches} >= {"Naya Baneshwor", "Purano Baneshwar"}
    assert all(score < 88 for _, score in found.end.matches)


def test_stops_that_share_a_name_are_all_returned():
    found = understand("to Milan Chowk", STOPS)
    assert [score for _, score in found.end.matches] == [100, 100]


@pytest.mark.parametrize(
    ("one", "other"),
    [("Koteshwor", "कोटेश्वर"), ("Chabahil", "चाबहिल"), ("Pulchowk", "पुल्चोक"), ("Jawalakhel", "जावलाखेल"),
     ("Swayambhu", "Swayambu"), ("Gongabu Chok", "Gongabu Chowk"), ("Tripureshwor", "त्रिपुरेश्वर")],
)
def test_spellings_of_the_same_name(one, other):
    assert similarity(one, other) == 100


client = TestClient(app)
KEY = {"X-Internal-Api-Key": "test-internal-key-123456"}
BODY = {"question": "Kalanki to Balkhu", "stops": [{"id": "7", "names": ["Kalanki"]}, {"id": "8", "names": ["Balkhu"]}]}


def test_endpoint():
    answer = client.post("/api/v1/understand", json=BODY, headers=KEY)
    assert answer.json() == {
        "start": {"text": "Kalanki", "matches": [{"id": "7", "score": 100}]},
        "end": {"text": "Balkhu", "matches": [{"id": "8", "score": 100}]},
        "about": None,
        "routes": [],
    }


def test_endpoint_with_routes():
    route = {"id": "3", "name": "Kalanki – Balkhu", "code": None, "direction": "Kalanki to Balkhu", "vehicle": "bus"}
    body = {**BODY, "question": "where does the Kalanki Balkhu bus go?", "routes": [route]}
    answer = client.post("/api/v1/understand", json=body, headers=KEY)
    assert answer.json() == {"start": None, "end": None, "about": None, "routes": ["3"]}


def test_endpoint_needs_the_key_and_a_question():
    assert client.post("/api/v1/understand", json=BODY).status_code == 401
    assert client.post("/api/v1/understand", json={**BODY, "question": ""}, headers=KEY).status_code == 422
