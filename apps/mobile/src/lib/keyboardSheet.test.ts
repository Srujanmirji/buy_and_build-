import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isDragToClose, isFirstInLine, joinLine, leaveLine, lookAtField, scrollTarget, scrollToShow } from './keyboardSheet.ts';

test('a long drag or a quick flick down closes a sheet', () => {
  assert.equal(isDragToClose(121, 0), true);
  assert.equal(isDragToClose(40, 1.2), true);
});

test('a small, slow or upward drag leaves the sheet where it is', () => {
  assert.equal(isDragToClose(60, 0.2), false);
  assert.equal(isDragToClose(-200, -2), false);
  // A twitch is fast but goes nowhere.
  assert.equal(isDragToClose(8, 1.5), false);
});

test('the second sheet waits until the first has left the line', () => {
  const first = {};
  const second = {};
  joinLine(first);
  joinLine(second);
  assert.equal(isFirstInLine(first), true);
  assert.equal(isFirstInLine(second), false);
  leaveLine(first);
  assert.equal(isFirstInLine(second), true);
  leaveLine(second);
  assert.equal(isFirstInLine(second), false);
});

test('a sheet reopened before it had left keeps its turn', () => {
  const sheet = {};
  joinLine(sheet);
  joinLine(sheet);
  leaveLine(sheet);
  assert.equal(isFirstInLine(sheet), true);
  leaveLine(sheet);
  assert.equal(isFirstInLine(sheet), false);
});

test('a field the keyboard has covered is scrolled up into the sheet', () => {
  assert.equal(scrollToShow({ top: 400, height: 56 }, { top: 100, height: 200 }), 172);
});

test('a field already in view does not move the sheet', () => {
  assert.equal(scrollToShow({ top: 150, height: 56 }, { top: 100, height: 200 }), 0);
});

test('a field above the view is brought back down, and one taller than it shows from its top', () => {
  assert.equal(scrollToShow({ top: 90, height: 56 }, { top: 100, height: 200 }), -26);
  assert.equal(scrollToShow({ top: 150, height: 400 }, { top: 100, height: 200 }), 34);
});

test('a page under the clock keeps its resting offset and moves past where the cover shows', () => {
  // At rest on iPhone the offset is minus the top inset: a small move must not end over the clock.
  assert.equal(scrollTarget(-47, 20, 47), 9);
  assert.equal(scrollTarget(0, 200, 47), 200);
  assert.equal(scrollTarget(30, -100, 47), 9);
});

test('a sheet, with nothing above it, scrolls as far as asked and never past its top', () => {
  assert.equal(scrollTarget(0, 20, 0), 20);
  assert.equal(scrollTarget(5, -26, 0), 0);
});

test('a field that has grown past the view shows its end, where the words are', () => {
  // Opened, not grown: an empty tall box has its caret at the top.
  assert.equal(scrollToShow({ top: 150, height: 400 }, { top: 100, height: 200 }, false), 34);
  assert.equal(scrollToShow({ top: 150, height: 400 }, { top: 100, height: 200 }, true), 266);
  assert.equal(scrollToShow({ top: -300, height: 400 }, { top: 100, height: 200 }, true), -184);
  // One that fits is placed as any other.
  assert.equal(scrollToShow({ top: 400, height: 56 }, { top: 100, height: 200 }, true), 172);
});

test('a field counts as grown from its first new line until another is typed in', () => {
  const note = {};
  const opened = lookAtField(null, note, 88);
  assert.equal(opened.hasGrown, false);
  const grown = lookAtField(opened, note, 120);
  assert.equal(grown.hasGrown, true);
  // The keyboard changed, not the note.
  assert.equal(lookAtField(grown, note, 120).hasGrown, true);
  assert.equal(lookAtField(grown, {}, 300).hasGrown, false);
});
