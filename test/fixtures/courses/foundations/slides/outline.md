# Fixture outline

Intro text that is not a card.

## 1. Cover

- **Section**: Introduction
- **Type**: Cover
- **Title**: The course
- **Narrative**:
  - Welcome everybody.

---

## 2. Who am I

- **Section**: Introduction
- **Title**: A trainer
- **Narrative**:
  - I am the trainer and here is my story.

---

## 3. What an LLM is

- **Section**: The LLM
- **Title**: An LLM predicts the next token
- **Narrative**:
  - The model reads all the tokens and returns a probability for every next token.
  - `[added]` The harness picks one and runs the model again.
- **Visual**: A diagram with bars. This must not appear.
- **Linked content**:
  - [A link that must not appear](https://example.com)
- **TODO**: `[verify]` this number. Must not appear.

---

## 4. Timeline one

- **Section**: Timeline
- **Title**: Deep Blue
- **Narrative**:
  - Deep Blue beat the world chess champion in 1997.

---

## 5. Secret slide

- **Section**: The LLM
- **Hidden**: yes (`hide: true` in `slides.md`)
- **Title**: Hidden
- **Narrative**:
  - This slide is hidden.

---

## 6. The agent loop

- **Section**: From LLM to agent
- **Title**: The agent loop
- **Narrative**:
  - The loop repeats until the model answers in text.

---

## 7. An extra

- **Section**: Extras
- **Title**: More
- **Narrative**:
  - An extra that is excluded.
