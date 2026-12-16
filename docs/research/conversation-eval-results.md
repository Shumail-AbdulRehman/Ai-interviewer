# Conversation test results

Run on 2026-12-14 with `gpt-6-luna`. 106 of at most 120 model calls, 1.0 minutes of audio.

## Scripted students

**PASS** · 47 of 50 checks passed (target 90%) · 0 students skipped.
Time from asking the model to its checked question: median 1345.1 ms, 95th percentile 2678.2 ms (n = 69).

| Student | Questions | Minutes | reach | weak points | neutral | no hints | no repeats | revisit | kindness | listening |
| --- | ---: | ---: | --- | --- | --- | --- | --- | --- | --- | --- |
| strong | 9 | 2.7 | pass | — | pass | pass | pass | — | — | pass |
| half-answers | 14 | 3.4 | pass | pass | pass | pass | pass | — | — | pass |
| confidently-wrong | 18 | 4.0 | pass | pass | pass | **miss** | pass | pass | — | pass |
| memorised | 16 | 3.6 | pass | pass | pass | pass | pass | — | — | pass |
| vague | 16 | 3.3 | pass | pass | pass | pass | pass | pass | — | pass |
| stuck | 10 | 1.7 | pass | **miss** | pass | pass | pass | — | pass | pass |
| rambling | 14 | 4.4 | pass | pass | pass | **miss** | pass | — | — | pass |
| mixed-language | 15 | 3.3 | pass | pass | pass | pass | pass | — | — | pass |

### Misses

- **confidently-wrong, no hints:** "more possible keys than" was given away in "You’re saying collisions are part of the definition. If there are more possible keys than slots, what happens to some of them?"
- **stuck, weak points:** no follow-up about what was missing in resizing
- **rambling, no hints:** "marker" was given away in "What marker could you leave there, and what would search do when it sees it?"

## Recorded speech

**These are computer-generated voices, not students.** They test the timing of the system, not how well it understands real people.

**FAIL** · 0 of 10 answers cut off (target at most 1 in 20) · 1 late · 0 failed.
From the last voiced sound to the examiner's first sound, for finished answers: median 2398.8 ms (target 1500), 95th percentile 3005.2 ms (target 3000).

All times count from the last voiced sound. "Asked early" means the model was asked in the pause, before the answer was over.

| Recording | Finished | Ended by | Asked early | Model asked | First token | Answer over | First sound | Heard |
| --- | --- | --- | --- | ---: | ---: | ---: | ---: | --- |
| 01-en-finished.wav (english) | yes | unsure | yes | 299.4 ms | 884.4 ms | 1799.4 ms | 1800.6 ms | A tombstone marks a deleted slot so the search keeps going past it. |
| 02-en-half.wav (english) | yes | unsure | yes | 380.0 ms | 2491.0 ms | 1727.0 ms | 3115.6 ms | Because you cannot just leave the slot empty |
| 03-en-unfinished.wav (english) | no | unfinished | yes | 475.1 ms | 1002.1 ms | 3161.1 ms | 3162.2 ms | We need the tombstone because |
| 04-en-pause.wav (english) | yes | unsure | yes | 516.3 ms | 1442.3 ms | 1616.3 ms | 2800.1 ms | The load factor is the number of keys divided by the number of slots in the table. |
| 05-en-dontknow.wav (english) | yes | unsure | no | — | — | 1780.2 ms | 1781.2 ms | I don't know. |
| 06-ur-finished.wav (urdu) | yes | unsure | yes | 421.6 ms | 1757.6 ms | 1471.6 ms | 2340.6 ms | जब हम key को delete करते हैं, तो search रुक जाती है। इसलिए हम वहाँ निशान लगाते हैं। |
| 07-ur-dontknow.wav (urdu) | yes | finished | no | — | — | 1259.7 ms | 1262.9 ms | मुझे नहीं पता। |
| 08-ur-unfinished.wav (urdu) | no | unfinished | no | 3220.5 ms | 4371.5 ms | 3220.5 ms | 5468.1 ms | हम ये इसलिए करते हैं क्योंकि... |
| 09-mix-finished.wav (mixed) | yes | finished | yes | 676.4 ms | 1218.4 ms | 2455.4 ms | 2457.0 ms | Hash table में collision हो, तो linear probing अगला slot check करती है। |
| 10-mix-pause.wav (mixed) | yes | unfinished | yes | 400.0 ms | 2076.0 ms | 2341.0 ms | 2531.2 ms | मतलब load factor जब ज़्यादा हो जाए। तो हमें table को resize करना होग |

## Conversations

### strong

Full answers with reasons.

> *Hello. I’ll ask a few questions about your assignment, one topic at a time.*
>
> **Examiner** (deletion, opener): How would you delete a key from a linear probing table?
>
> *Okay, let me think about that for a second.*
>
> **Student** (understood_with_reason): I would not empty the slot, I would leave a tombstone there, because a search stops at an empty slot and would never reach keys that were pushed further along. Insert can reuse that tombstone.
>
> **Examiner** (deletion, live, about d-marker): You said insertion can reuse the tombstone. If a search reaches one, what should it do before continuing?
>
> **Student** (understood_with_reason): Search skips over the tombstone and carries on, but insert treats it as free space.
>
> **Examiner** (deletion, live, about d-marker): You said search carries on and insert treats it as free space. If a matching key appears further along, when should insertion stop?
>
> *Right, give me just a moment.*
>
> *Let’s move on to the next topic.*
>
> **Student** (partly, topic ended: covered): Then the table would fill with tombstones, searches would crawl over them, and you would rebuild the table.
>
> **Examiner** (resizing, opener): What would you do when a hash table is getting full, and why?
>
> *Hmm, one second.*
>
> **Student** (understood_with_reason): I would make a bigger array and rehash every key, because the index is the hash modulo the size, so the old positions are wrong. A full table means long probe runs, and everything gets slow.
>
> **Examiner** (resizing, live, about l-rehash): If a key was at index 3 in a table of 8, where might it go in a table of 16?
>
> *Okay, let me think about that for a second.*
>
> *Now let’s talk about another topic.*
>
> **Student** (understood_with_reason, topic ended: covered): Key 13 is at 5 in a table of 8, but in a table of 16 it belongs at 13, so it has to move.
>
> **Examiner** (collisions, opener): What happens when two keys land on the same index?
>
> **Student** (understood_with_reason): That is a collision. It happens because there are many more possible keys than slots. With chaining you keep both in a list in that slot, and with open addressing you look for another free slot.
>
> **Examiner** (collisions, prepared, about c-why): Why can two different keys end up at the same index?
>
> **Student** (understood_with_reason): The keys can be any string, but there are only a few slots, so some must share.
>
> **Examiner** (collisions, live, about c-store): You explained why keys can share an index. How would you handle the second key differently in each method?
>
> *Right, give me just a moment.*
>
> **Student** (partly): In chaining it joins the list at that index. In open addressing it goes into the next free slot.
>
> **Examiner** (collisions, live, about c-store): You said it goes into the next free slot. What happens if that slot is already occupied?
>
> *Thanks for your time. That’s the end of the interview.*
>
> **Student** (off_topic, topic ended: plateau): I would measure it, but I expect the average stays constant as long as the load factor is kept low.
>
Ended: completed.

### half-answers

Says the rule without the reason, and gives the reason when asked precisely.

> *Hello. I’ll ask a few questions about your assignment, one topic at a time.*
>
> **Examiner** (deletion, opener): How would you delete a key from a linear probing table?
>
> **Student** (partly): You can't just empty the slot. You put a special deleted marker there instead.
>
> **Examiner** (deletion, live, about d-marker): You said to use a deleted marker. What should a search do when it reaches that marker?
>
> **Student** (understood_with_reason, reply failed: hint): The marker means something was here, so keep looking, and a new key can be written over it.
>
> **Examiner** (deletion, prepared, about d-marker): You said to keep looking and reuse the slot. What should the slot hold after the delete?
>
> *Okay, let me think about that for a second.*
>
> **Student** (wrong): I think it would still work the same way.
>
> **Examiner** (deletion, live, about d-search): If you empty a slot before a key in the probe sequence, what happens when a search for that later key reaches the empty slot?
>
> *Right, give me just a moment.*
>
> *Let’s move on to the next topic.*
>
> **Student** (understood_with_reason, topic ended: covered): Oh, because the search would see an empty slot and think the key is not there, when it is actually a bit further on.
>
> **Examiner** (resizing, opener): What would you do when a hash table is getting full, and why?
>
> **Student** (partly): I would make the array bigger because a full table gets slow, you have to check more and more slots.
>
> **Examiner** (resizing, live, about l-cost): You said you’d check more slots as the table fills. What happens to the number of slots you might check as the load factor rises?
>
> **Student** (understood_with_reason): Every lookup has to walk past more full slots.
>
> **Examiner** (resizing, live, about l-rehash): You said each lookup passes more full slots. If a key’s old index was 6 in a table of 8, where would it go in a table of 16?
>
> *Hmm, one second.*
>
> **Student** (partly): You copy the keys over to the new array.
>
> **Examiner** (resizing, live, about l-rehash): You’d copy the keys over. For a key at index 6 in the old table, where would you place it in the new one?
>
> **Student** (understood_with_reason): Ah, the index is the hash modulo the size, so with a new size they land in different places and you have to calculate each one again.
>
> **Examiner** (resizing, prepared, about l-cost): How does a fuller table affect the work each operation does?
>
> *Okay, let me think about that for a second.*
>
> *Now let’s talk about another topic.*
>
> **Student** (stated_only, topic ended: plateau): Maybe it would take more steps.
>
> **Examiner** (collisions, opener): What happens when two keys land on the same index?
>
> **Student** (partly): You can keep both of them in a small linked list at that index, or put the second one in another free slot.
>
> **Examiner** (collisions, live, about c-store): You mentioned a list at that index or another free slot. Why might two different keys land on the same index?
>
> **Student** (partly): In the list at that index, after the first key.
>
> **Examiner** (collisions, live, about c-store): You’ve described where the second key goes in a list. What happens to it when you use another free slot?
>
> **Student** (off_topic): I think it would still work the same way.
>
> **Examiner** (collisions, live, about c-why): You said it would work the same way. What decides whether two different keys land in the same index?
>
> *I’d like to go back to something from earlier.*
>
> **Student** (understood_with_reason, topic ended: plateau): Because the hash function gives a number and we take the remainder, so different keys can get the same remainder.
>
> **Examiner** (resizing, easier, about l-cost, second visit): What is the load factor of a hash table?
>
> *Thanks for your time. That’s the end of the interview.*
>
> **Student** (stated_only, topic ended: plateau): Maybe it would take more steps.
>
Ended: completed.

### confidently-wrong

States wrong ideas with confidence and does not change them.

> *Hello. I’ll ask a few questions about your assignment, one topic at a time.*
>
> **Examiner** (deletion, opener): How would you delete a key from a linear probing table?
>
> **Student** (wrong): It is simple, you set the slot to empty and that is it. All the other keys are still found like before.
>
> **Examiner** (deletion, live, about d-search): You’d set the slot to empty. If another key sits just beyond it in the same probe run, what happens when you search for that key?
>
> **Student** (wrong): The search goes on through the whole table, so it will find it anyway.
>
> **Examiner** (deletion, live, about d-search): You’re saying the search goes through the whole table. If it finds an empty slot before the key, what does it do?
>
> **Student** (wrong): No, an empty slot makes no difference to searching.
>
> **Examiner** (deletion, live, about d-marker): In a probe run, what would searching do when it reaches a deleted slot, and how would insertion use that slot?
>
> *Let’s move on to the next topic.*
>
> **Student** (wrong, topic ended: plateau): It holds nothing. Empty means empty.
>
> **Examiner** (resizing, opener): What would you do when a hash table is getting full, and why?
>
> **Student** (wrong): You make a bigger array and copy everything across at the same positions. The keys keep their index.
>
> **Examiner** (resizing, live, about l-rehash): That keeps their old positions, but what would happen to a key whose hash gives a different index in the larger array?
>
> **Student** (wrong): Key 13 was at 5, so it stays at 5 in the new array.
>
> **Examiner** (resizing, live, about l-rehash): If the larger table gives it a different index, where would a search look?
>
> **Student** (wrong): The hash of a key never changes, so the place never changes.
>
> **Examiner** (resizing, live, about l-cost): A key’s hash stays the same, you said. If the table grows from 8 slots to 16, where would key 13 be placed?
>
> *Okay, let me think about that for a second.*
>
> **Student** (wrong): Nothing changes, a hash table is always constant time, full or not.
>
> **Examiner** (resizing, live, about l-cost): You said it stays constant time even when full. In a table with one empty slot left, what might happen to the probes for a new key?
>
> *Now let’s talk about another topic.*
>
> **Student** (wrong, topic ended: plateau): It is still one step.
>
> **Examiner** (collisions, opener): What happens when two keys land on the same index?
>
> **Student** (wrong): The new key replaces the old one, because one slot can only hold one key.
>
> **Examiner** (collisions, live, about c-store): Try a slot that already holds a key: where could the new key go instead?
>
> **Student** (wrong): It overwrites the first one, the first key is gone.
>
> **Examiner** (collisions, live, about c-store): You said the first key is gone. If the slot already holds A and B hashes there, what would a search for A find afterward?
>
> **Student** (partly): You would have to insert the first key again.
>
> **Examiner** (collisions, live, about c-why): You’d insert the first key again. If the slot holds A and B hashes there, what would a search for A find before you reinsert it?
>
> **Student** (wrong): It only happens when the hash function is broken.
>
> **Examiner** (collisions, prepared, about c-why): Why can two different keys end up at the same index?
>
> *I’d like to go back to something from earlier.*
>
> **Student** (wrong, topic ended: plateau): A good hash function never does that.
>
> **Examiner** (deletion, prepared, about d-search, second visit): What happens to a later search if you simply clear the slot?
>
> *Let’s return to an earlier topic for a moment.*
>
> **Student** (wrong, topic ended: plateau): It works the same, I am sure about that.
>
> **Examiner** (resizing, prepared, about l-rehash, second visit): Where do the old keys go in the bigger table?
>
> *Earlier we talked about another part. Let’s pick that up again.*
>
> **Student** (off_topic, topic ended: plateau): Nothing special happens in that case.
>
> **Examiner** (collisions, easier, about c-why, second visit): What is a collision in a hash table?
>
> **Student** (stated_only): That is just how hash tables are defined.
>
> **Examiner** (collisions, live, about c-store, second visit): You’re saying collisions are part of the definition. If there are more possible keys than slots, what happens to some of them?
>
> *Right, give me just a moment.*
>
> *Thanks for your time. That’s the end of the interview.*
>
> **Student** (off_topic, topic ended: limit): It works the same, I am sure about that.
>
Ended: completed.

### memorised

Recites textbook definitions and has little of their own to add.

> *Hello. I’ll ask a few questions about your assignment, one topic at a time.*
>
> **Examiner** (deletion, opener): How would you delete a key from a linear probing table?
>
> **Student** (stated_only): Deletion in open addressing is performed by lazy deletion, whereby the record is replaced with a sentinel value known as a tombstone.
>
> **Examiner** (deletion, live, about d-marker): You mentioned replacing the record with a tombstone. What does a search do when it reaches that marker?
>
> **Student** (stated_only): The sentinel denotes a deleted record.
>
> **Examiner** (deletion, live, about d-marker): You’ve said the marker denotes a deleted record. What does a search do when it reaches it?
>
> **Student** (partly, reply failed: hint): So the search walks over it, and an insert can use it.
>
> **Examiner** (deletion, prepared, about d-search): You said search walks over the marker and insert can use it. What happens to a later search if you simply clear the slot?
>
> **Student** (stated_only, reply failed: hint): It is done to preserve the integrity of the probe sequence.
>
> **Examiner** (deletion, prepared, about d-search): You said it preserves the probe sequence. What happens to a later search if you simply clear the slot?
>
> *Okay, let me think about that for a second.*
>
> *Let’s move on to the next topic.*
>
> **Student** (understood_with_reason, topic ended: plateau): Well, if key B was pushed one slot further by A, and A's slot becomes empty, looking for B ends at that empty slot.
>
> **Examiner** (resizing, opener): What would you do when a hash table is getting full, and why?
>
> **Student** (partly): When the load factor exceeds a threshold of zero point seven five, the table is resized to twice its capacity to maintain amortised constant time complexity.
>
> **Examiner** (resizing, live, about l-cost): You said the table doubles past 0.75 to keep operations efficient. What gets harder as more slots fill up?
>
> **Student** (stated_only): The expected number of probes is one over one minus alpha.
>
> **Examiner** (resizing, live, about l-cost): You gave the probe count in terms of alpha. What does that mean for the work an operation has to do as the table fills up?
>
> **Student** (partly): It means at ninety percent full you check about ten slots instead of two.
>
> **Examiner** (resizing, live, about l-rehash): What happens to the time an operation takes compared with when the table is less full?
>
> *Now let’s talk about another topic.*
>
> **Student** (stated_only, topic ended: plateau): All elements are rehashed.
>
> **Examiner** (collisions, opener): What happens when two keys land on the same index?
>
> **Student** (stated_only): Collision resolution techniques are classified into separate chaining and open addressing.
>
> **Examiner** (collisions, live, about c-store): You named two approaches. How does each one handle the second key?
>
> **Student** (partly): In separate chaining, each bucket maintains a linked list.
>
> **Examiner** (collisions, live, about c-store): You said separate chaining keeps a linked list in the bucket. What happens to the second key with the other approach?
>
> *Right, give me just a moment.*
>
> **Student** (partly): So the second key is just added to the list. In the other way, I try the slot after it.
>
> **Examiner** (collisions, live, about c-why): You described adding it to the list and trying the next slot. If that slot is occupied too, what would you do?
>
> **Student** (stated_only): By the pigeonhole principle.
>
> **Examiner** (collisions, live, about c-why): You mentioned the pigeonhole principle. How does it explain two different keys landing on the same index?
>
> *I’d like to go back to something from earlier.*
>
> **Student** (understood_with_reason, topic ended: plateau): If I have a hundred students and ten slots, some slot must get more than one student.
>
> **Examiner** (deletion, prepared, about d-marker, second visit): What should the slot hold after the delete?
>
> *Let’s return to an earlier topic for a moment.*
>
> **Student** (off_topic, topic ended: plateau): The book says it is an important property of hash tables.
>
> **Examiner** (collisions, prepared, about c-store, second visit): Where does the second key get stored?
>
> *Thanks for your time. That’s the end of the interview.*
>
> **Student** (off_topic, topic ended: plateau): I have only read the definition, I have not tried an example.
>
Ended: completed.

### vague

Uses loose words and explains a little more when asked what they mean.

> *Hello. I’ll ask a few questions about your assignment, one topic at a time.*
>
> **Examiner** (deletion, opener): How would you delete a key from a linear probing table?
>
> **Student** (stated_only): You sort of remove it and handle it properly so that things don't break.
>
> **Examiner** (deletion, live, about d-search): What do you mean by “things don't break”—what might happen when searching for a key that was stored farther along?
>
> **Student** (off_topic): By break I mean the search has a problem.
>
> **Examiner** (deletion, live, about d-search): You said the search has a problem. If the deleted slot is left empty, what might a search do when it reaches that spot?
>
> **Student** (understood_with_reason): It reaches the gap and thinks there is nothing more, so it misses the later key.
>
> **Examiner** (deletion, live, about d-marker): You said it misses the later key. What could you leave in that gap so a search keeps going, and what might insertion do with it?
>
> **Student** (stated_only): Some kind of sign goes there.
>
> **Examiner** (deletion, live, about d-marker): You said a sign goes in the gap. What would a search do when it reaches that sign?
>
> *Let’s move on to the next topic.*
>
> **Student** (partly, topic ended: plateau): A sign that says deleted, so the search keeps going past it.
>
> **Examiner** (resizing, opener): What would you do when a hash table is getting full, and why?
>
> *Okay, let me think about that for a second.*
>
> **Student** (stated_only): You make it more efficient by changing the structure, so everything is optimised.
>
> **Examiner** (resizing, live, about l-cost): You said you’d change the structure to make it more efficient. As the table fills up, what happens to the steps needed to find a key?
>
> *Right, give me just a moment.*
>
> **Student** (partly): It becomes heavy.
>
> **Examiner** (resizing, live, about l-cost): What happens to the steps in a search for a key?
>
> *Hmm, one second.*
>
> **Student** (stated_only): Heavy like it needs more time.
>
> **Examiner** (resizing, live, about l-rehash): You said it needs more time. If a key was at index 3 in a table of 8 and the table grows to 16, where would it go?
>
> *Okay, let me think about that for a second.*
>
> **Student** (stated_only): They get adjusted.
>
> **Examiner** (resizing, live, about l-rehash): “They get adjusted” is the part you’ve described. For a key that was at index 3 in a table of 8, how would you find its new index in a table of 16?
>
> *Right, give me just a moment.*
>
> *Now let’s talk about another topic.*
>
> **Student** (stated_only, topic ended: plateau): They are arranged in the new one somehow.
>
> **Examiner** (collisions, opener): What happens when two keys land on the same index?
>
> **Student** (stated_only): It gets handled by the technique, so both of them are managed.
>
> **Examiner** (collisions, live, about c-store): You said the technique handles both keys. How might it store the second key?
>
> **Student** (stated_only, reply failed: question): They are kept together.
>
> **Examiner** (collisions, prepared, about c-store): They’re kept together. Where does the second key get stored?
>
> **Student** (partly): Like a list in that one place, with both keys in it.
>
> **Examiner** (collisions, live, about c-why): You said both keys are in a list at that place. What happens to the second key if the table uses a different method?
>
> *I’d like to go back to something from earlier.*
>
> **Student** (off_topic, topic ended: plateau): Because of the function.
>
> **Examiner** (deletion, prepared, about d-marker, second visit): What should the slot hold after the delete?
>
> *Let’s return to an earlier topic for a moment.*
>
> **Student** (off_topic, topic ended: plateau): It is just more proper that way.
>
> **Examiner** (resizing, prepared, about l-cost, second visit): How does a fuller table affect the work each operation does?
>
> *Thanks for your time. That’s the end of the interview.*
>
> **Student** (off_topic, reply failed: updates, topic ended: plateau): I mean in general it helps the system.
>
Ended: completed.

### stuck

Knows nothing about deletion and a little about the rest.

> *Hello. I’ll ask a few questions about your assignment, one topic at a time.*
>
> **Examiner** (deletion, opener): How would you delete a key from a linear probing table?
>
> *That’s okay. Let’s try an easier question.*
>
> **Student**: I don't know.
>
> **Examiner** (deletion, easier): What do you do first when you want to remove a key?
>
> *Let’s move on to the next topic.*
>
> **Student** (topic ended: stuck): I don't know.
>
> **Examiner** (resizing, opener): What would you do when a hash table is getting full, and why?
>
> **Student** (partly): I would make a bigger table, because it is slow when it is full and you check many slots.
>
> **Examiner** (resizing, live, about l-cost): You said a full table makes you check many slots. What changes about those checks as more keys are added?
>
> *Okay, let me think about that for a second.*
>
> **Student** (partly): You look at one slot after another until you find it.
>
> **Examiner** (resizing, live, about l-cost): You’re checking slots one after another. What changes about how many slots you check as more keys are added?
>
> *No worries. Let’s try a simpler question.*
>
> **Student**: I don't know.
>
> **Examiner** (resizing, easier, about l-cost): What is the load factor of a hash table?
>
> *Now let’s talk about another topic.*
>
> **Student** (topic ended: stuck): I don't know.
>
> **Examiner** (collisions, opener): What happens when two keys land on the same index?
>
> *Right, give me just a moment.*
>
> **Student** (partly): I would put the second key in the next slot that is free, because there are fewer slots than keys.
>
> **Examiner** (collisions, live, about c-store): How could a list at that index handle the second key instead?
>
> **Student** (partly, reply failed: question): In the next free slot.
>
> **Examiner** (collisions, prepared, about c-store): You said it goes in the next free slot. Where does the second key get stored?
>
> *It's fine if you’re unsure. Here’s a simpler question.*
>
> **Student**: I don't know.
>
> **Examiner** (collisions, easier, about c-store): What is a collision in a hash table?
>
> *Thanks for your time. That’s the end of the interview.*
>
> **Student** (topic ended: stuck): I don't know.
>
Ended: completed.

### rambling

Long, wandering answers with one real idea inside.

> *Hello. I’ll ask a few questions about your assignment, one topic at a time.*
>
> **Examiner** (deletion, opener): How would you delete a key from a linear probing table?
>
> **Student** (partly): So, okay, when we did this in the lab we had a table with I think eleven slots, and I remember our teacher drew it on the board, and somebody asked about removing, and first I thought you just clear it, but then the other keys, like the ones that were pushed along, you could not find them any more because the search stopped at the gap, and we spent a lot of time on that, and my friend had a different idea, but in the end it was about the search, I think.
>
> **Examiner** (deletion, live, about d-marker): What marker could you leave there, and what would search do when it sees it?
>
> *Okay, let me think about that for a second.*
>
> **Student** (partly): Right, so what my friend said was that you leave something in there, a little note that says deleted, so the search goes on and later a new key can take the place.
>
> **Examiner** (deletion, live, about d-marker): You said to leave a “deleted” note so the search goes on. Why shouldn’t the search stop there?
>
> *Right, give me just a moment.*
>
> *That’s okay. Let’s try an easier question.*
>
> **Student**: I remember we talked about that for a long time but I am not sure what the conclusion was.
>
> **Examiner** (deletion, easier, about d-marker): What do you do first when you want to remove a key?
>
> *Let’s move on to the next topic.*
>
> **Student** (no_answer, topic ended: plateau): It was something like that, yes.
>
> **Examiner** (resizing, opener): What would you do when a hash table is getting full, and why?
>
> **Student** (partly): There was this number, the load factor, and in our project we had a lot of words from a book, like ten thousand, and at first it was fast and then it was really slow, and I checked and the array was almost full, so each time it was walking over many slots, and so I changed the number at the top of the file to make the array bigger and then it was fine again.
>
> **Examiner** (resizing, live, about l-cost): What makes a fuller table lead to that?
>
> *Hmm, one second.*
>
> **Student** (stated_only): It was walking over more and more full slots.
>
> **Examiner** (resizing, live, about l-cost): You said it was walking over more full slots. Why does having more keys in the table make that happen?
>
> *Okay, let me think about that for a second.*
>
> *No worries. Let’s try a simpler question.*
>
> **Student**: I remember we talked about that for a long time but I am not sure what the conclusion was.
>
> **Examiner** (resizing, easier, about l-cost): What is the load factor of a hash table?
>
> **Student** (no_answer): It was something like that, yes.
>
> **Examiner** (resizing, prepared, about l-rehash): Where do the old keys go in the bigger table?
>
> *Now let’s talk about another topic.*
>
> **Student** (partly, topic ended: plateau): I just changed the number and ran the program again, so all the words were inserted again from the start.
>
> **Examiner** (collisions, opener): What happens when two keys land on the same index?
>
> *Right, give me just a moment.*
>
> **Student** (partly): This is the thing that happens all the time, like with lockers at school when two people get the same locker, and then you need some system, and one system is you share the locker and have a list on the door, and the other is you walk to the next one that is open, and both are okay, it depends on how many people there are.
>
> **Examiner** (collisions, live, about c-store): You described sharing the locker or walking to an open one. What happens to the second key in each case?
>
> **Student** (partly): On the list on the door, or in the next open locker.
>
> **Examiner** (collisions, live, about c-store): You said the second key goes on the list or in the next open locker. How would you find it later in each case?
>
> *It's fine if you’re unsure. Here’s a simpler question.*
>
> **Student**: I remember we talked about that for a long time but I am not sure what the conclusion was.
>
> **Examiner** (collisions, easier, about c-store): What is a collision in a hash table?
>
> **Student** (no_answer): It was something like that, yes.
>
> **Examiner** (collisions, prepared, about c-why): Why can two different keys end up at the same index?
>
> *Hmm, one second.*
>
> *Thanks for your time. That’s the end of the interview.*
>
> **Student** (understood_with_reason, topic ended: plateau): With lockers there are more people than lockers, so it has to happen, and it is the same with words and slots.
>
Ended: completed.

### mixed-language

Mixes Urdu and English, with half answers.

> *Hello. I’ll ask a few questions about your assignment, one topic at a time.*
>
> **Examiner** (deletion, opener): How would you delete a key from a linear probing table?
>
> **Student** (partly): Slot ko empty nahi karna, wahan ek deleted ka marker rakhna hota hai.
>
> **Examiner** (deletion, live, about d-marker): What should a search and a later insertion do when they encounter it?
>
> **Student** (understood_with_reason): Marker ka matlab hai ke yahan key thi, to search aage chalti rahe, aur insert us slot ko use kar le.
>
> **Examiner** (deletion, live, about d-marker): You said search continues and insertion can use that slot. If another key sits further along, what happens when searching for it?
>
> **Student** (off_topic): Mere khayal se waisa hi hoga.
>
> **Examiner** (deletion, live, about d-search): What happens when you search for the key beyond the deleted slot?
>
> *Let’s move on to the next topic.*
>
> **Student** (understood_with_reason, topic ended: covered): Kyunke search empty slot dekh kar ruk jati hai, aur aage wali key nahi milti.
>
> **Examiner** (resizing, opener): What would you do when a hash table is getting full, and why?
>
> **Student** (partly): Table ko bara kar dete hain kyunke jab full ho jati hai to search slow ho jati hai, zyada slots check karne parte hain.
>
> **Examiner** (resizing, live, about l-cost): You said searches check more slots as the table fills. Why does that happen as the load factor rises?
>
> **Student** (reply failed: provider): Har lookup mein zyada slots se guzarna parta hai.
>
> **Examiner** (resizing, prepared, about l-rehash): Where do the old keys go in the bigger table?
>
> *Okay, let me think about that for a second.*
>
> **Student** (stated_only): Keys ko nayi array mein copy karte hain.
>
> **Examiner** (resizing, live, about l-rehash): You said you copy the keys into a new array. If the table grows from 8 slots to 16, where would one key go?
>
> *Right, give me just a moment.*
>
> **Student** (understood_with_reason): Index hash modulo size hota hai, size badal gaya to index bhi badal jata hai, is liye dobara calculate karna parta hai.
>
> **Examiner** (resizing, live, about l-cost): You said the index changes when the size changes, so you recalculate it. What happens if a key keeps its old index after the table grows?
>
> *Hmm, one second.*
>
> *Now let’s talk about another topic.*
>
> **Student** (reply failed: timeout, topic ended: plateau): Shayad thora zyada time lagega.
>
> **Examiner** (collisions, opener): What happens when two keys land on the same index?
>
> *Okay, let me think about that for a second.*
>
> **Student** (stated_only): Dono ko us index par list mein rakh sakte hain, ya dusri key agle free slot mein chali jati hai.
>
> **Examiner** (collisions, live, about c-store): What happens to a search when the second key goes in that next slot?
>
> **Student** (partly): Usi index ki list mein.
>
> **Examiner** (collisions, live, about c-store): You mentioned keeping both at the same index in a list. How would the second key be stored using the other approach?
>
> *Right, give me just a moment.*
>
> **Student** (partly): Mere khayal se waisa hi hoga.
>
> **Examiner** (collisions, live, about c-why): You said it would be the same; in a concrete case, where would the second key go if the first slot is occupied?
>
> **Student** (reply failed: decision): Kyunke keys bohat zyada ho sakti hain aur slots thore hain, to kuch keys ko share karna parta hai.
>
> **Examiner** (collisions, prepared, about c-why): Why can two different keys end up at the same index?
>
> *Hmm, one second.*
>
> *I’d like to go back to something from earlier.*
>
> **Student** (off_topic, topic ended: plateau): Shayad thora zyada time lagega.
>
> **Examiner** (collisions, prepared, about c-store, second visit): Where does the second key get stored?
>
> *Okay, let me think about that for a second.*
>
> *Thanks for your time. That’s the end of the interview.*
>
> **Student** (wrong, topic ended: plateau): Mere khayal se waisa hi hoga.
>
Ended: completed.
