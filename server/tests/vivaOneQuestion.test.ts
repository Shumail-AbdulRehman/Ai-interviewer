import assert from "node:assert/strict";
import { test } from "node:test";
import { asksToReword, firstQuestion, isDouble, splitStatement, startsLikeBefore, wordCount } from "../src/viva/live/oneQuestion.js";

test("a line that asks two things is cut to its first question", () => {
  for (const [line, first] of [
    ["Why do plants need light, and how do they store it?", "Why do plants need light?"],
    ["What is a pulley and why does it make lifting easier?", "What is a pulley?"],
    ["How does a battery work? What happens when it is empty?", "How does a battery work?"],
    ["Why does ice float, or does it only look that way?", "Why does ice float?"],
    ["Where does the water go; why does it go there?", "Where does the water go?"],
    ["What makes the engine turn in winter, and then what stops it again after a long while?", "What makes the engine turn in winter?"],
    ["How would you water the garden in summer, and which plants would get the most?", "How would you water the garden in summer?"],
    ["What are roots and stems, and how can a plant live without them?", "What are roots and stems?"],
    ["Paani kahan jata hai aur kyun jata hai?", "Paani kahan jata hai?"],
    ["Battery kaise chalti hai, aur khatam hone par kya hota hai?", "Battery kaise chalti hai?"],
    ["پانی کہاں جاتا ہے اور کیوں جاتا ہے؟", "پانی کہاں جاتا ہے؟"],
  ]) {
    assert.equal(isDouble(line), true, line);
    assert.equal(firstQuestion(line), first, line);
  }
});

test("one question stays whole, also with two things in it", () => {
  for (const line of [
    "Why does one boat float and the other sink?",
    "What happens when you mix oil and water?",
    "How would you choose between a bus and a train?",
    "What is the difference between rain and snow?",
    "If the battery is empty and the car is cold, what would you check first?",
    "Which one is faster, the bus or the train?",
    "What do you put in and what you get out of the oven?",
    "Why would a farmer plant trees and when it rains leave them alone?",
    "Garmi aur sardi mein kya farq hai?",
    "گرمی اور سردی میں کیا فرق ہے؟",
    "How many wheels does it have?",
    "Does the key stay there, or does it move?",
    "You said the boat floats, but why does the stone sink?",
    "Sometimes the wind changes, and what does the boat do then?",
  ]) {
    assert.equal(isDouble(line), false, line);
    assert.equal(firstQuestion(line), line);
  }
});

test("two tiny facts may share a question, but a why or how always stands alone", () => {
  assert.equal(isDouble("What goes in, and what comes out?"), false);
  assert.equal(isDouble("Who wrote it and when did it come out?"), false);
  assert.equal(isDouble("What goes in, and how does it come out?"), true);
  assert.equal(isDouble("What goes in, and why does it matter?"), true);
  assert.equal(isDouble("What goes in at the very start of the long process, and what comes out at the end?"), true);
});

test("a double question without a usable first part cannot be cut", () => {
  assert.equal(firstQuestion("Why? And how does it help you?"), undefined);
});

test("asking the student to do the rewording is noticed, and real questions are not", () => {
  for (const line of [
    "Can you say it in easy words?", "Can you say that in simpler words?", "Could you please explain it in other words?",
    "What would you like me to repeat?", "Can you rephrase the question?", "You want me to make it easier?", "You're asking for a simpler question?",
    "Aasaan alfaaz mein bata sakte hain?",
  ]) assert.equal(asksToReword(line), true, line);
  for (const line of [
    "Can you give me an example from your kitchen?", "Why do people use simple words on signs?", "What would you do first?",
    "When you say heavy, what do you mean by that?", "How would you explain rain to a child?",
  ]) assert.equal(asksToReword(line), false, line);
});

test("an opening that was used just now is recognised", () => {
  const recent = ["You said the water moves. Where does it go?", "Okay, so the boat floats. Why?"];
  assert.equal(startsLikeBefore("You said it is heavy.", recent), true);
  assert.equal(startsLikeBefore("okay so it sinks.", recent), true);
  assert.equal(startsLikeBefore("Hmm, the water is cold.", recent), false);
  assert.equal(startsLikeBefore("You said it is heavy.", []), false);
  assert.equal(wordCount("Okay, so — what's next?"), 4);
});

test("a statement before a semicolon becomes a sentence of its own", () => {
  assert.deepEqual(splitStatement("You said the boat floats; what happens to a stone?"), { lead: "You said the boat floats.", question: "What happens to a stone?" });
  for (const line of ["What happens to a stone?", "Where does it go; why does it go there?"]) assert.deepEqual(splitStatement(line), { question: line });
});
