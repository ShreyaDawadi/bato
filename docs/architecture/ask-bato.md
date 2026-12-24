# Ask Bato

Turns a question such as "kalanki bata ratnapark jane bus" into two stops. The
journeys then come from the normal [journey search](routing.md), so an answer never
contains a bus that is not in the database.

A question about the buses at one stop ("kalanki ma kun bus aaucha", "which buses stop
at Kalanki") becomes that stop, and opens the [route list](../api/endpoints.md) for it.
A question about a route ("where does the Sajha bus from Lagankhel go") opens that route,
or asks which one when several fit.

```mermaid
sequenceDiagram
    participant B as Browser
    participant E as Express
    participant P as PostgreSQL
    participant F as FastAPI
    B->>E: POST /api/v1/ask
    E->>P: names of all active stops and routes
    E->>F: question + names
    F-->>E: start and end: words, similar stops with scores (or ids of routes)
    E->>P: position, bus nearby?, closest other stop
    E-->>B: for each place: one stop, or a few choices
```

## In the AI service (`ai-service/app/nlp`)

`question.py` finds the places. Small words show the direction: before a place in
English ("from", "to"), after it in Nepali ("bata", "samma", "बाट", "सम्म"). Words
such as "which" and "bus" are left out, unless they belong to the name of a stop
("Naya Bus Park"). What remains are places. One without a direction word takes the open
end: in "Kalanki bata Ratnapark" that is the destination.

The question is about one stop when it names a single place, either after "through", "via"
or "pass" (Nepali "hudai", "हुँदै"), or with "at" ("ma", "मा") and a word for a bus. "I am
at Kalanki, which bus…" is still a journey, because the person wants to go somewhere.

`routes.py` finds a route. The question must ask where a bus goes or stops ("where does …
go", "which stops", "kaha kaha", "कुन कुन स्टप"), or name something that is not a stop, such
as "Sajha bus". The name of a route has parts: "Lagankhel – Naya Bus Park (Sajha)". A route
fits when every name in the question is one of its parts, so a question with "Thamel" is
never answered with a route that only has the other name. The direction follows "from",
"bata" and the like, or else the order of the names. When no route is named after the one
stop in the question, the buses at that stop are shown.

`names.py` compares names by sound. Devanagari is written in Latin letters, and
spellings of one sound become equal, so Koteshwor, Koteswar and कोटेश्वर are the same.
RapidFuzz then counts the letters that differ, which allows for typing mistakes.

These are rules, not a trained model. There are no real questions to learn from yet, and
rules can be read, tested and run for free.

## In Express (`askService.ts`)

- A score of 88 or more (of 100), at least 4 ahead of the next stop, counts as certain.
- Stops with the same name within 1 km are one place, such as both sides of a big road.
- Of distant stops with the same name, those without a bus within 500 m are left out.
- Otherwise the person chooses. "near Balkhu" tells apart stops that share a name.

## Limitations

- Only journeys, the buses at one stop, and one route: it cannot answer "when" or "how much".
- It finds a route by its name and ends, not by the stops between them.
- The scores were chosen by trying about 35 questions, not measured with real users.
- It knows the names in the database and their aliases. For "Thamel" or "New Road" it says
  that there is no such stop. An alias, added on the admin page of a stop, fixes that.
