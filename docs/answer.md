# Journeys in words

teia's page has a second address, `answer.html`, for people who want to know whether things work before they want a
map: a CTO, a manager, or a tech lead starting the day. It says it in words, from the same snapshot, and every line
leads to the map.

```
http://localhost:8480/answer.html
```

The map stays teia's first page and links here with **Journeys in words**. It is a page of teia's own UI, not of the
Grafana panel. The design and the research behind it are in [design/levels.md](../design/levels.md). It has not been
tested with people in those roles yet; [the script](usability-levels.md) is ready.

## What it shows

- **The answer**: one sentence, such as "Checkout is failing. 18% of the calls coming in fail."
- **How far teia sees**: how many parts it sees first-hand, which it cannot, and which sources did not answer. It is
  there on good days too.
- **One strand per journey**: a mark for each part, in the order calls reach it. Solid is seen first-hand, hatched is
  out of sight, dashed is only declared. Taller marks with a sign are in trouble; color only repeats it. **By team**
  draws what each team runs and depends on.
- **To decide or ask for**: who to ask about what, blind spots, calls nobody declared, parts without a team.
- **What changed** since the oldest stored round, up to a week back. It needs [history](configuration.md), and says so
  when history is off.
- **What teia has no data for**: customers, revenue, service targets and deploys.

**Copy as text** gives the same answer for a message.

## One journey

A journey opens its own page, `answer.html?journey=checkout`:

- **The verdict**, and how far teia sees in this journey. The numbers add up to the parts drawn: seen first-hand, out of
  sight, only declared, third parties.
- **What a call goes through**: every part with its state, its team and who calls it, step by step. On a wide screen a
  line joins each caller to what it calls in the next step. Calls within a step or back to an earlier one are only in
  the words. A long step shows its first eight parts and always those on the way to the trouble.
- **Where the trail ends**: the calls from the start to the trouble. That is where teia finds no deeper reason, not
  proof that it started there.
- **Who to ask**, and since when.
- **Where files and traffic disagree**: calls nobody declared, and declared calls not seen. A declared call whose
  caller teia cannot see inside is counted as not checked, never as missing.

**Open the map at ...** opens the map filtered to the journey with that part selected. Every part and every call that
disagrees opens the map at itself. From a map filtered to one journey, **This journey in words** leads back.

A name no part carries is said to be missing, with the journeys teia does see. A journey that disappears while the page
is open is said to be gone, and since when.

## What the words mean

| Word | When |
|---|---|
| **Failing**, **Degraded** | A part or a call inside is past a health rule, the same as on the map |
| **Cannot tell** | A service where the journey starts is not seen first-hand, or its failures are not measured. Services that only call each other all count as starts |
| **No problem in sight** | The start is measured and healthy, but teia cannot see or judge another part, or the journey goes on past what teia followed |
| **Working** | Every part of yours is seen first-hand, measured and healthy. Third parties do not count: teia only sees them from outside |

Many installs will rarely see "Working": one database teia cannot look inside is enough.

## Labels it reads

Journeys come from the [label the map uses](journeys.md#telling-teia-which-journeys-a-service-takes-part-in). Teams come
from the label `team`. Without a journey label, the page shows where calls come in and offers to group by a label you
already have. What a call is for comes from `reason` in a [flows file](flows-spec.md).

## Address and access

The page is one more file beside the map's, so it works under any path prefix the map works under, needs no new Ingress
rule, and has the same [token](configuration.md): open `/?token=...` once, then `answer.html`. It reads the API the map
reads and adds nothing to it.

`?journey=` opens one journey, and `?from=web` what comes in through one part. A `?journey=` link to the map still opens
the map. `?cluster=`, `?journeyKey=` and `?theme=` work as on the map; `?by=team` opens it by team. `team` and `namespace` as the
journey key count as a grouping, not as journeys.
