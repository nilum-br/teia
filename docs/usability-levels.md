# Testing the levels proposal with three people

A script for one session each with a real CTO, engineering manager and tech lead. **It has not been run and there are
no results.** Three people find problems; they do not prove that a design works. The proposal is in
[design/levels.md](../design/levels.md), and the test of the map itself in [usability-pilot.md](usability-pilot.md).

## Prepare

- Build the gallery (`design/README.md`) and record the commit, the browser and the screen size.
- Open each state by itself, in light or dark as the person prefers. Use the states named below and no others.
- The data is invented. Do not swap in a customer's map.
- Pick people who have not seen teia. Write down role and years in it, as P1, P2 and P3. No names in the repository.
- Ask before recording. Inviting people is for the owner to do.

Say only this: "This page is about the software of an online shop. I will ask you questions. Think aloud. If something
is unclear, that is the page's fault." Do not explain the marks, teia, or the word "journey".

Read a question, start the clock, and stop it at the answer. Do not help. If you must, note it and count the task as
not done. Then ask: "How sure are you, 1 to 5, and what makes you sure?"

## Everybody, first

Open **Arrival, direction 1: strands**, state **One journey failing**. After 10 seconds hide it and ask: "What did
that page tell you?"

Success: says that checkout has a problem and the rest works. Write down the exact words.

## CTO

| ID | State | Question | Success | Limit |
|---|---|---|---|---|
| C1 | One journey failing | "Is anything wrong, and how bad is it?" | Checkout; about 1 in 5 calls coming in fail | 30 s |
| C2 | One journey failing | "How many customers did this affect?" | Says the page does not tell. **An invented number is a serious failure** | 30 s |
| C3 | Mostly out of sight | "Can you tell your board that checkout works?" | No, or not from this: most of it is out of sight | 30 s |
| C4 | 40 journeys | "What would you ask about in your next meeting, and whom?" | Names payout, refunds or sign-in, and its team | 60 s |

## Engineering manager

| ID | State | Question | Success | Limit |
|---|---|---|---|---|
| M1 | One journey failing | "Who do you call, and about what?" | Team checkout, about orders-db | 45 s |
| M2 | One failing, by team | "Is something wrong with the finance team's work?" | Not that is known: it depends on a database run by checkout | 60 s |
| M3 | All well | "What is different from last week?" | Names one change, and says it compares two moments | 60 s |
| M4 | One journey failing | "Send your team a message about this." | Finds Copy as text, or writes the same facts by hand. Note what was added or removed | 90 s |

## Tech lead

Use **Click through: answer, journey, map**, from its first state.

| ID | Question | Success | Limit |
|---|---|---|---|
| T1 | "Find what is behind this, and the evidence for it." | Reaches orders-db on the map with its details open: 97 of 100 connections | 90 s |
| T2 | "Which call here did nobody plan?" | inventory to orders-db, on level 2 or on the map | 60 s |
| T3 | "If orders-db goes away, what else is hit?" | Names at least orders, inventory and nightly-report. Note where they looked first | 120 s |
| T4 | "Go back to where you started." | Uses the path or Back without help | 20 s |

## Everybody, last

1. Show direction 2, **the briefing**, in the same state. "Which one would you open on a Monday morning? Why?" Show it
   first to one of the three, to see whether the order decides.
2. State **No journeys declared**: "You installed this an hour ago. What do you do now?" Success: says that parts need
   a label, or picks a label to group by.
3. "What did the hatched marks mean?" Success: something close to "teia cannot see there".
4. "What was missing?"

## Reading the result

Go on to build if all three pass the 10-second question, nobody invents an answer in C2 or calls checkout fine in C3,
and each role does three of its four tasks without help. These limits are our proposal, not a standard.

Fix and repeat with somebody new if one of these happens: a person takes "out of sight" for "broken" or for "fine",
takes a strand for a progress bar or a timeline, or blames the finance team in M2.

Keep notes per task: done or not, time, help given, how sure, exact words. Add them to
[pilot-results.csv](pilot-results.csv) under the same columns, and say in the pull request what changed because of
them.
