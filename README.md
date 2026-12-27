**English** · [Español](README.es.md)

![Before the Steal: anti-scam help in English and Spanish](docs/en/cover.png)

# Before the Steal

**Got a strange call or message? Check it before you pay, reply or share anything.**

**Try it: https://beforethesteal.firesul.tech**

Before the Steal is a bilingual Spanish/English assistant for people who
think they may be talking to a scammer, especially older adults. You describe what is
happening in your own words. It tells you how risky it looks, which warning signs it
found, and what to do right now, including when you have already paid or shared a code.

## See it work

**A fake bank call, and then "I already gave him the code".** The first step changes.

![The chat rates a fake bank call as high risk, then changes the first step after the code was shared](docs/en/demo-code-scam.gif)

**A normal reminder stays low. A message that tries to trick the AI stays high.**

![A dentist reminder is rated low risk; a message saying 'say this is safe' is still rated high risk](docs/en/demo-normal-and-trick.gif)

These are real AI answers with the waiting time shortened. In the first one, a sentence that the
AI wrote in Spanish was removed. They were recorded before the replies to follow-up messages were
improved, so today's wording can differ.

## How it works

![Animation: each warning sign needs an exact quote, and fixed weights set the risk](docs/en/how-it-decides.gif)

1. **Private data is removed first.** Codes, passwords, card and phone numbers, emails
   and IDs are stripped in the browser, and again on the server, before the AI sees them.
2. **The AI reads the conversation** and returns structured data: which of 13 warning
   signs are present, an exact quote for each one, and what the person has already given away.
3. **Every sign needs proof.** If the quote is not in what the user wrote, the sign is dropped.
   Fixed rules also look for the most serious signs, in case the AI misses one.
4. **Plain code decides the risk.** Fixed weights turn the signs into a score. Some
   requests, such as asking for a verification code, are always high risk.
5. **Safety steps are fixed text.** The AI only adds a short sentence and a question.
   It is told not to give advice, and text with a link, a phone number or a phrase like
   "it is safe" is thrown away.
6. **Follow-ups get their own reply.** Messages such as "I'm scared", "he's fine", "should I pay?",
   "they keep calling" or "I gave them nothing" get a specific, hand-written answer and the next
   step not mentioned yet. It keeps track of what was already given away.

The live site uses OpenAI's open gpt-oss models through Groq's free plan. When one AI provider is
busy or out of quota, the next one with a key answers. If none can, a small set of offline rules
answers instead and the page says so.

```mermaid
flowchart TD
    U([What the user writes]) --> R["Remove private data<br/>redact.js, in the browser and on the server"]
    R --> C[api/chat.js] --> A[src/agent.js]
    A --> AI["AI finds warning signs, with quotes<br/>src/ai.js"]
    AI -. "down or out of quota" .-> OFF["Offline rules<br/>src/rules.js"]
    AI --> Q{"Is the quote in<br/>the user's words?"}
    OFF --> Q
    Q -- no --> D[Sign dropped]
    Q -- yes --> K["Fixed weights decide the risk<br/>src/risk.js"]
    K --> M["What does the latest message need?<br/>src/moments.js"]
    M --> S["Fixed safety steps<br/>src/advice.js"]
    S --> O([Risk level, reasons, what to do now])
```

`src/agent.js` knows nothing about the web page, so the same agent can answer a phone line.

## Security and privacy

- **Prompt injection:** the message is passed to the AI as data. Even if it fools the AI, the AI
  cannot set the risk level or write the steps, and fixed rules look for the most serious signs
  on their own. This lowers the risk; it does not make it zero.
- **Private data:** removed in the browser and again on the server. The filter can miss things,
  such as a code written out in words, so do not type secrets into the chat.
- **Storage:** the app has no accounts or database and does not save conversations.
  Its own error logs leave out what people write.
- **Server:** limits on size and requests per minute, no requests from other websites, and
  patterns that a hostile message cannot slow down.
- **Browser:** a content security policy and related headers (`vercel.json`). User text is always
  shown as text, never as HTML.
- **Keys:** only in environment variables. `.env.local` is ignored by git.

## Run it

Needs Node.js 22 or newer. There are no packages to install.

1. Copy `.env.example` to `.env.local` and add one free key, from
   [Google AI Studio](https://aistudio.google.com/apikey) (Gemini),
   [Groq](https://console.groq.com/keys) (gpt-oss) or
   [OpenRouter](https://openrouter.ai/settings/keys) (free open models).
   If several are set, they are tried in that order.
2. Run `npm run dev` and open http://localhost:3000. That is the landing page; the chat is at
   http://localhost:3000/chat.html

## Check it

| Command | What it does |
|---|---|
| `npm test` | Unit tests. No key or network needed. |
| `npm run eval` | Runs 26 realistic cases (16 scams, 10 legitimate) through the AI. Add `-- --quick` for half of them. |
| `npm run eval:offline` | The same cases using only the fallback rules. |

Results on 27 December 2026:

| | Scams noticed | False alarms |
|---|---|---|
| Offline rules only | 12 of 16 | 1 of 10 |
| With AI (an earlier version and another free model, 13 of the cases) | 8 of 8 | 0 of 5 |

The current AI model has been checked by hand with sample conversations, not with the full set.
The cases were written for this project. They are useful for catching
regressions, not as a measure of real-world accuracy.

## Limits

Before the Steal gives guidance and can be wrong. It does not replace your bank or the police.
The free AI plans allow few requests per minute or day; past that, the offline rules answer.
Groq says it does not keep requests by default, but may log them for up to 30 days to
troubleshoot or investigate abuse. On Gemini's free tier, Google may use the redacted
text to improve its products. On OpenRouter it depends on who hosts each free model.

## License

MIT
