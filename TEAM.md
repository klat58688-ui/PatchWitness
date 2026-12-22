# A work sample for a five-person hiring team

[Open PatchWitness](https://klat58688-ui.github.io/PatchWitness/) · [Watch the walkthrough](https://klat58688-ui.github.io/PatchWitness/watch.html) · [Privacy and consent](PRIVACY.md)

Use the interview to understand one technical decision. Start with practice code, agree on the scope and offer a design discussion on equal terms. A recruiter can coordinate this without repository access. One shared screen is enough. No participant needs a PatchWitness account.

## Five people, one handoff

| Role | Responsibility | What they need |
| --- | --- | --- |
| Recruiter | Explain the choices, ask about access needs and arrange a correction channel. | The invitation below. No code. |
| Interviewer | Share a screen, read back inputs, run the examples and give the candidate time to explain. | The app and the selected change. |
| Technical reviewer | Recompute approved examples in a fresh tab. Check assumptions with the interviewer and candidate. | An optional replay file and independently authorized source access. |
| Hiring lead | Evaluate relevant reasoning alongside the rest of the interview. Resolve open questions with the candidate before drawing conclusions. | Only the jointly approved summary, if any. |
| Record owner | Confirm recipients, deletion date and correction route. Delete approved copies and check with recipients. | The agreed scope and date. No need to receive the code. |

## Invitation to copy

> Pick one small change you know well. You may use public JavaScript or TypeScript, a simplified example, or a design sketch. Choose whichever lets you explain your contribution best. Please leave out proprietary code and personal data.
>
> We’ll look at a case you changed and a case you wanted to preserve. You can speak, type, draw or ask us to enter your answers. You can revise them or switch to a discussion at any point. There’s no time score or automated recommendation. Pair programming and tools are welcome topics.
>
> We won’t record audio or video in PatchWitness. We’ll ask before contacting GitHub or saving anything. A signing-key check is optional and you can decline it without penalty. Please tell us what would make the exercise easier to use.

## Run the interview

**Agree first.** State who is present and whether any separate call software is recording. Turn recording off for this exercise. Offer captions, extra time, a different input method, an interpreter or a diagram. Ask the participant which route they prefer. Explain any applicable company record practices before taking notes. If privacy or permission is uncertain, use the fictional example or a discussion.

**Candidate leads.** Ask “What went wrong for a user? Which part was yours? What did collaborators or tools contribute?” Let the candidate choose the change. Public code still needs permission. Check the path, revision, function and visible dependencies together. A DevSpot project link is context and can be omitted.

**Test one thing that changed.** Ask “What input makes the bug visible? What should each version return?” Read back any typed input before running it. Resolve differences in representation, assumptions or units. If a value differs, ask what would explain it. Offer a revision or switch routes.

**Protect one thing.** Ask “What nearby case should keep working?” A patch that deliberately changes every output may have no such input. Invite an explanation of the invariant or design goal instead.

**Ask one follow-up.** Let the candidate challenge an invalid input. If two fixes agree on the first two tests, discuss what would separate them. Ask for the product requirement behind the answer. If there is no usable input, change a requirement verbally. For example, ask how the free shipping rule should handle a coupon.

**Optional signing step.** Only offer this for a suitable public pull request and an existing signing key. Obtain separate permission. Never request a private key, passphrase, account access, new key registration or a signature over an unexplained file. A signature can be relayed. Skip this step for shared work, a missing key, a technical failure or a preference to decline. See [key check](PRIVACY.md#optional-signing-key-check).

**Review together.** Ask “What should we correct before we finish?” Offer to end with nothing saved. If a handoff helps, review the exact preview, agree on the recipients and deletion date and approve only the necessary artifact. Give the candidate the same summary through an agreed channel. Use **End & erase**. Remove downloads and clipboard copies separately.

## Equal discussion route

Use **Talk it through instead** from setup or **Switch to a conversation** during a work sample. The same three topics apply regardless of route.

| Topic | Useful evidence | Follow-up if unclear |
| --- | --- | --- |
| Role in the work | Explains a concrete decision and identifies collaborators. | Which piece did you choose or review yourself? |
| Behavior and boundaries | Describes a change and a preserved property, with assumptions. | What happens on either side of the boundary? |
| Trade-offs | Recognizes a limitation and proposes a way to test it. | Which requirement would change your design? |

No row is a pass/fail gate. Treat response speed, speech, accents, camera use, assistive tools, public profile activity, missing keys, declined prompts and unsupported code as irrelevant to those questions.

## Rehearse before use

1. The interviewer runs the shipping sample and intentionally predicts the wrong value. Practice a respectful correction. Ask the candidate to amend the optional note. Confirm that editing clears export permission.
2. A second reviewer opens [the sample file](https://klat58688-ui.github.io/PatchWitness/replay.json) in a new browser session with **Replay file**. Confirm three recomputed observations. Change one prediction in a disposable copy. The altered value should prompt review.
3. Repeat as a discussion only. Finish with no export. Check that the hiring lead can ask the same questions about both routes.
4. If two reviewers disagree, share the specific example, assumptions and units with the candidate for correction. Keep uncertainty explicit. Close the issue without an adverse inference if the tool or assumptions are at fault.

## Before a real hiring pilot

This prototype has no validated applicant error rate. Start in shadow mode with opt-in volunteers, synthetic or permissioned tasks and no effect on hiring. Set the target role and acceptable evidence before collecting results. Include contributors to individual and paired work, non-native speakers and people who use accommodations. Do not assign fake identity labels to individuals. Use consenting role-play for rehearsed or assisted responses.

Have two people review work independently against an agreed reference without seeing the tool output. Record the unit of analysis and unresolved cases. Compare the share of eligible participants incorrectly asked to defend correct work, the share of scripted incorrect answers accepted, technical failures, decline rates, corrections and disagreements. Report denominators and uncertainty. Examine group differences only with meaningful consent, privacy review and sufficient sample sizes. Distinguish repeat inputs from independent participants.

**Stop the pilot** on unapproved sharing, a penalty for declining, an inaccessible route, reliance on key availability or automatic rejection. Investigate adverse patterns and fix the process before expanding. This guide is a proposed operating procedure. No participant study has been conducted.

