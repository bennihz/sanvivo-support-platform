# Sanvivo — Product Engineer Challenge: Build the Support Platform

**Time budget: 3 hours · Stack: your choice · Product language: German**

---

## The situation

Sanvivo is a German **mail-order pharmacy for medical cannabis**. Patients write to us
every day: where is my order, my prescription, my jar arrived broken, I was charged twice.
Today a three-person support team answers all of it by hand.

We want to change that. **An AI agent should be the first touchpoint for every
inquiry. People only step in where the agent should not or cannot decide.**

There is no tool for this yet. **You build it.**

---

## Your task

Build a support platform where:

1. Customer inquiries arrive and **an AI agent handles them first**.
2. **The support team works in the same platform**, on everything the agent did not or
   should not close on its own.

### The bare minimum

We expect at least this. It is the floor, not the goal.

- **An inquiry list** with, per inquiry: title, category, customer email, current status.
- **Statuses with real rules** — a ticket moves through states (e.g. open → closed), and
  not every jump makes sense.
- **Search** across inquiries.
- **The agent as first touchpoint.** It reads the inquiry, decides the category,
  and drafts a reply.
- **Escalation.** For some inquiries the agent must *not* answer. It hands over to a
  human instead. Medical questions are one example.
- **A human workspace** where the team picks up escalated tickets and answers them.

### Everything else is yours

The list above is deliberately thin. **We are not going to tell you what a good support
platform is — finding that out is the task.**

Think about who sits in front of this tool for six hours a day. Think about what can go
wrong when an AI talks to patients of a pharmacy. Think about what you would want to see
if you were responsible for this team. Then decide what to build, and in what order.

We are looking for the person who comes back with requirements we did not think of.

---

## What we provide

```
data/inquiries.json   21 past inquiries: customer, order history, and the conversation
docs/                 Sanvivo's internal policy documents
```

- The data is realistic, and **it contains traps**. Read it closely.
- The documents are what our team works from. They are not complete.
- **OpenAI API key**: arrives separately by email. It belongs in `.env`, never in the
  repository.
- No starter code. Pick the stack you are fastest and best in. Replacing or ignoring our
  data format is fine if you can say why.

---

## What to hand in

A GitHub repository containing:

1. **The running code.** Your `README.md` explains in five lines or fewer how to start it.
   We will run it and expect it to work on the first try.
2. **`PRODUCT.md`** — two pages maximum:
   - **Requirements:** What did *you* decide this product must do, beyond the minimum —
     and why? Who is it for?
   - **Priorities:** What did you build first, what did you deliberately skip, what
     comes next?
   - **Edge cases & risks:** What did you find in the data or in the problem itself
     that could go wrong? Handled or knowingly deferred are both valid. Saying nothing
     is not.
   - **AI usage:** Which tools did you use and how?
3. **A screenshot or a video of at most 2 min** showing the running app.

---

## How we read your submission

We do not count features. We ask:

- **Product understanding** — did you understand the problem, and the people on both
  sides of it?
- **User experience** — could a support employee work in this for a full shift?
- **Prioritization** — are the right things built, and the right things left out?
- **Depth** — is what you built really finished, or only a demo?
- **Edge cases** — what did you notice that we did not point at?
- **Something we did not expect.**

One thing done exceptionally beats ten things done halfway.

---

## Ground rules

- **AI coding assistants are explicitly allowed** and part of the evaluation. We want to see how
  you work with them. The condition: you understand and stand behind every line you
  submit.
- **No no-code tools** (n8n, Flowise, Bubble). We need to see your code.
- Questions about the task? Write to us. A good question is a good sign.

Good luck.
