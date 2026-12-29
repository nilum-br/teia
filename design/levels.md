# Who arrives at teia, and what they need

This began as a proposal. Its first two levels are now in teia, at their own address: see [the answer
page](../docs/answer.md). So is the shorter map header. It answers one remark: teia opens on a full map, and a CTO or a manager who comes in to
see the flows does not know whether things are fine, what matters, or where to start. The screens are in the
[gallery](README.md), under "Levels".

## In short

One truth at three levels: **an answer in words, one journey, the map**. No role picker and no separate dashboards.
Everybody lands on the answer and goes down as far as the question needs. Each level uses the same numbers and marks.

The mark that ties them together is the **strand**: a journey drawn as one thread, one mark per part, in the order
calls reach it. Solid is seen, hatched is out of sight, dashed is only declared, red or amber is trouble. On the first
page the strand has no names, on the second it opens and gets them, on the third it is the map.

teia also says how far it sees, on every level and on good days too. Honesty about what it does not know is its own
angle.

## What we know, and how well

**Evidence** is a study with people. **Vendor** is a company's advice about its own market. **Ours** is an assumption.
We found **no study of what CTOs or managers want from a map of services**. The nearest evidence is about dashboards
and decisions in general, and none of it tested a screen like these.

| Strength | Source | What it says | What we take from it |
|---|---|---|---|
| Evidence | [Dimara and others, 2021](https://par.nsf.gov/servlets/purl/10350274): survey with 122 decision makers, then 9 interviews from junior managers to a CEO | They work from clear questions tied to concrete actions, and lack tools for deciding rather than analysing. One executive said peers do not always trust another team's summary, but do trust an action explained step by step | Lead with an answer. Show the trail behind it. List what to decide |
| Evidence | [Buse and Zimmermann, 2012](https://www.microsoft.com/en-us/research/publication/information-needs-for-software-development-analytics-2/): survey of 57 managers and 53 developers at Microsoft | Managers need to go from a summary down to the things measured. Managers and developers need different information. The past and present matter more than predictions | Levels, not a separate dashboard. No forecasts |
| Evidence | [Tory and others, 2021](https://www.tableau.com/sites/default/files/2023-01/tory_data_conversation.pdf): interviews with 20 people, 13 of them dashboard users | They make quick visits, then screenshot numbers and write the story around them for somebody else. "They want a narrative about why the numbers happened" | Sentences. "Copy as text" |
| Evidence | [Van der Bles and others, 2020](https://pmc.ncbi.nlm.nih.gov/articles/PMC7149229): five experiments with 5,780 people from the public | Saying a number is uncertain costs little trust, and less when said as a number than in words | Say "11 of 13 parts", not "partial data" |
| Evidence, small | [Davidson, Wall and Mace, 2023](https://doi.org/10.1109/TVCG.2023.3241596): six practitioners at two companies. We read the abstract; the authors' copy was offline | Operators struggle to make use of today's tracing views | The map is not everybody's first page |
| Survey by a vendor | [IcePanel, 2025](https://icepanel.io/blog/state-of-software-architecture-survey-2025): 75 people, over half architects | Keeping diagrams current is the most common problem, and the right level of detail the third. 81% draw C4's context level | One level of detail per page, drawn from live data |
| Vendor | [New Relic](https://newrelic.com/info/blog/implementation-guide/what-platforms-give-non-technical-executives-a-clear-view-of-digital-risk-without-drowning-them-in-e-387472) | Start from three to five journeys. Name the owner, impact, duration and next decision. Two views on one set of data. No study cited | Rows are journeys. Owner and duration where teia has them |
| Vendor | [PagerDuty](https://www.pagerduty.com/blog/incident-management-response/questions-ceos-ask-after-outage/), [incident.io](https://incident.io/blog/finding-the-common-ground-with-executives-in-incidents) | Executives ask what is happening, who owns it, what it costs and when it ends. No study cited | teia can answer the first two, and says it cannot answer the others |
| Vendor | [Honeycomb](https://www.honeycomb.io/blog/interating-toward-service-map) | An early service map was a "tangle of spaghetti"; the median customer has about 30 services | A map of everything is not an arrival page |
| Practice | [C4, context level](https://c4model.com/diagrams/system-context) | Meant for "everybody, both technical and non-technical people" | No technologies on the first two levels |

How others treat these roles, from their own pages: [Datadog](https://docs.datadoghq.com/internal_developer_portal/eng_reports/)
has separate reports for directors, by team; [Port](https://www.port.io/guide/reporting-and-executive-views) has
dashboards on usage, health and business impact; [Dynatrace](https://docs.dynatrace.com/latest/observe/business-flow)
draws a business process step by step, but needs an event with a shared ID from each step. teia needs only a label,
and can say less: which parts, not how many orders. We did not find Backstage or IcePanel material on these roles.

**Ours, untested:** that these three roles share a first page; that a strand is understood without its legend; that
"parts" and "first-hand" are plain enough; that leading with what teia cannot see builds trust in a service map as it
did in the experiments with numbers.

## The questions, by role

| Role | Asks | Where it is answered |
|---|---|---|
| CTO, in under 30 seconds | Are our important journeys working? What is at risk? What do we not know? | Level 1: the headline, the first rows, the line with the hatch |
| Engineering manager | Which journeys and teams need attention? Who owns it? What changed since last week? What should I decide or ask for? | Level 1: by journey or by team, "To decide or ask for", "Since last week". Level 2: "Who to ask" |
| Tech lead | What does my service touch? What breaks if it fails? Where do files and traffic disagree? What do I do next? | Level 2: "Where files and traffic disagree". Level 3: the map, its details and next steps |

## The levels

| | 1. The answer | 2. One journey | 3. The map |
|---|---|---|---|
| Shows | A sentence, a strand per journey, how far teia sees, what to decide, what changed | The strand with names and teams, where the trail ends, what the failing call is for, where files and traffic disagree | Today's map, framed on the journey, with the cause selected |
| Leaves out | Requests per second, percentiles, technologies, sources, names of healthy parts | Other journeys, charts, controls | Nothing |
| Goes down | Click a strand; "Whole map" for those who came for it | "Open the map at" the cause, or any part or call | |
| Goes up | | The path at the top, or Back | The path at the top, or Back |
| Address | `answer.html` | `answer.html?journey=checkout` | `/?journey=checkout&select=orders-db` |

Links to the map that people have shared keep opening the map. In Grafana the
panel stays the map: a dashboard already is somebody's first page.

## Two directions for the first page

1. **Strands (recommended).** The answer on Nilum's navy, then one strand per journey with a sentence beside it.
2. **The briefing.** One column of sentences, as a person would write them, with who and since when in the margin.

The strands win for three reasons. They answer everything the briefing does, because the sentences are the same. They
keep working at 40 journeys, where the briefing becomes a list of names. And they lead into the next level, since the
thread you click is the thing that opens. The briefing reads better on a phone and is cheaper to build. It survives as
"Copy as text".

## A state per journey that does not flatter

teia calls a journey healthy as soon as one part of it is healthy, because unknown ranks below healthy when it looks
for the worst (`internal/journey/journey.go`, `Health.Rank`). In the lab, `partner-feed` reads "healthy" and teia has
never seen its only service first-hand. A first page that repeats this would be wrong in the worst way, so it needs:

| Word | When |
|---|---|
| Failing, Degraded | As today: something inside is past a health rule |
| Cannot tell | A service where calls come in is not seen first-hand, or not measured |
| No problem in sight | The way in is measured and healthy, and another part of ours is not |
| Working | Every part of ours is seen first-hand, measured and healthy. Third parties do not count: teia only ever sees them from outside |

Most installs will rarely see "Working": a database teia cannot look inside is enough to prevent it. That is honest,
and it may also be tiresome. It is one of the things to test.

## What the data holds

| On the screen | Comes from | Limit today |
|---|---|---|
| Journeys | `journey` or a similar label | Common first install: none. The page then shows where calls come in and offers to group by a label that exists |
| Team | The label `team` | A habit, not a rule: teia has no owner field. `spec.owner` in a flows file is the calling service, not a team |
| "The call to … is failing" | `reason` in the flows file | Only for declared calls. It is the only business language teia has |
| Share of calls coming in that fail | The journey's entry calls | Calls between services, not people. A journey can fail inside with none of these failing |
| Since when | Recent changes | The last 300 changes, kept in memory: a restart or a busy day loses them, and then the page says so |
| Since last week | Two stored rounds | History is off unless `history.directory` is set, and keeps 7 days by default, so last week is at its edge |
| What to decide | Findings, causes and missing labels | Written by rule. Nothing knows whether somebody is already on it |

**Needs new data, and is not drawn:** customers affected, revenue, service targets, deploys, who is on call, whether
somebody is working on it, when it will end, and a trend over days.

## A shorter header for the map

The map had four rows of controls before the first card, and more on a phone (261 px of 844). It has two on a
desktop now, 82 px, and 115 px on a phone; the Grafana panel has the same header, at 74 and 104 px. Every control kept its shortcut.

| Control | Now | Why |
|---|---|---|
| Journeys in words | First row, beside the name | The way out for somebody who did not come for a map |
| Four counts (declared and seen, ...), Declared vs seen | First row. Where words do not fit, the marks and numbers stay | teia's own; nobody else has them |
| Live, its age, the time sentence, History, Sources | One button that says "live, 4 s ago" and opens the rest | All answer "when is this from, and from where" |
| Search | First row | The fastest way for a tech lead |
| Filter, journeys, "Calls of" | Second row, as many as fit. The others are counted and are in Filter | Four ways to narrow one map |
| Filters in use | Second row, each with its way out, and Clear all. They take more rows when they need them | A filtered map must never look like the whole one |
| The worst problem in the view, with "go to" | Beside the filters, after "9 of 16 components" | It belongs to what is filtered |
| Investigate, Next steps | Second row | The tech lead's last questions |
| Grouping, Values, Flow | View | Set once, then forgotten |
| Share, pictures, tables | Export | As before |

What the proposal had and the product does not: the path "All journeys / Checkout / Map" (the link already goes back to
the page you would come from), and search behind a button on a phone (there was room for it).

Two type sizes are new, 28 and 20 px for the answer. They are part of the proposal, not of
[design.md](../docs/design.md).

## Going through it as each role

Done by the designers, not by people in these roles. "No" is a finding, not a plan.

| State | CTO | Manager | Tech lead |
|---|---|---|---|
| All well | Yes | Yes | Partly: has to open the map |
| One failing | Yes, except cost and when it ends | Yes, except whether somebody is on it | Yes, through level 2 |
| Mostly out of sight | Yes: that it proves little | Partly: knows what to ask for, not what it costs to get | Yes: next steps on the map |
| No journeys | **No**: only trouble and where calls come in | **No**: no journeys, often no teams | Partly: label to add, then the map |
| 40 journeys | Yes | Yes. Teams with many journeys read better by team | Partly: finds the journeys a part is in, not what breaks if it fails |

Words that still ask for knowledge: "connections in use", "first-hand", "degraded", "flows file". "What breaks if this
fails" is not answered in words on any level; the map answers it by selecting the part.

## Decisions for the owner

1. Is the first page the answer, with the map one click away? **For now the map stays first** and the answer has its own
   address, until people have tried it.
2. What does an old `?journey=` link open: the map, as today, or level 2?
3. Do the five words above replace "healthy" for journeys everywhere, the map and the API included, or only here?
4. Is `team` the official label for who runs a part, or should it be configurable like the journey label?
5. Should history be on by default? Without it there is no "Since last week".

Before any of them, run the [test with one CTO, one manager and one tech lead](../docs/usability-levels.md).
